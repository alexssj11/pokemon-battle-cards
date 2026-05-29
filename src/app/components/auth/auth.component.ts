import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { GameStateService } from '../../services/game-state.service';

@Component({
  selector: 'app-auth',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './auth.component.html',
  styleUrl: './auth.component.css'
})
export class AuthComponent implements OnInit, OnDestroy {
  isRegisterMode = false;
  
  // Campos de formulario de autenticación
  username = '';
  email = '';
  password = '';
  
  // Mensajes de error y éxito
  errorMessage = '';
  successMessage = '';
  
  // Configuración de Supabase
  showSupabaseConfig = false;
  sbUrl = '';
  sbKey = '';
  sbMessage = '';
  sbSuccess = false;
  showSqlSchema = false;

  // Estado del Lobby / Matchmaking
  isSearchingMatch = false;
  matchmakingProgress = 0;
  foundOpponent: string | null = null;
  private matchmakingInterval: any;
  private roomGuestInterval: any;
  private roomsSubscription: any;
  
  // Lista de salas combinadas (Supabase o Mocks)
  rooms: any[] = [];

  // Salas de prueba (Local Mock)
  mockRooms = [
    { id: 'room-1', host: 'AshKetchum', status: 'Esperando...' },
    { id: 'room-2', host: 'Kaiba99', status: 'Esperando...' },
    { id: 'room-3', host: 'MistyCascade', status: 'En Combate' }
  ];

  // Esquema SQL Cyberpunk para Supabase
  sqlSchemaText = `-- COPIA Y PEGA ESTO EN EL SQL EDITOR DE TU PROYECTO DE SUPABASE

-- Habilitar extensión UUID
create extension if not exists "uuid-ossp";

-- 1. Tabla de Perfiles de Jugador (vinculada a auth.users de Supabase)
create table public.profiles (
  id uuid references auth.users on delete cascade primary key,
  username text unique not null,
  email text unique not null,
  wins integer default 0 not null,
  losses integer default 0 not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Habilitar Row Level Security (RLS)
alter table public.profiles enable row level security;

-- Políticas de RLS
create policy "Cualquiera puede ver perfiles" on public.profiles for select using (true);
create policy "Los usuarios pueden actualizar su propio perfil" on public.profiles for update using (auth.uid() = id);

-- 2. Tabla de Salas de Combate Online (para Matchmaking)
create table public.online_rooms (
  id uuid default gen_random_uuid() primary key,
  host_id uuid references public.profiles(id) on delete cascade not null,
  host_username text not null,
  guest_id uuid references public.profiles(id) on delete cascade,
  guest_username text,
  status text not null default 'waiting' check (status in ('waiting', 'playing', 'finished')),
  difficulty text not null default 'Medio',
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.online_rooms enable row level security;

create policy "Cualquiera puede ver salas online" on public.online_rooms for select using (true);
create policy "Cualquier usuario autenticado puede crear salas" on public.online_rooms for insert with check (auth.role() = 'authenticated');
create policy "El creador o invitado pueden actualizar la sala" on public.online_rooms for update using (
  auth.uid() = host_id or auth.uid() = guest_id or (status = 'waiting' and guest_id is null)
);
create policy "El creador puede borrar la sala" on public.online_rooms for delete using (auth.uid() = host_id);

-- 3. Tabla de Historial de Combates
create table public.match_history (
  id uuid default gen_random_uuid() primary key,
  player_id uuid references public.profiles(id) on delete cascade not null,
  player_username text not null,
  opponent_username text not null,
  winner_username text not null,
  difficulty text not null,
  played_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.match_history enable row level security;

create policy "Los usuarios pueden ver su propio historial" on public.match_history for select using (auth.uid() = player_id or exists (
  select 1 from public.profiles where username = opponent_username and id = auth.uid()
));
create policy "Los usuarios pueden insertar registros" on public.match_history for insert with check (auth.role() = 'authenticated');

-- 4. Trigger automático para crear perfil cuando se registra un usuario en Supabase Auth
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, username, email, wins, losses)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)),
    new.email,
    0,
    0
  );
  return new;
end;
$$ language plpgsql security definer;

create or replace trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
`;

  constructor(public state: GameStateService) {}

  ngOnInit() {
    this.state.checkActiveSession();
    this.sbUrl = this.state.supabaseService.supabaseUrlSetting();
    this.sbKey = this.state.supabaseService.supabaseKeySetting();
    this.loadRooms();
    this.setupRoomsSubscription();
  }

  ngOnDestroy() {
    if (this.roomsSubscription) {
      this.state.supabaseService.unsubscribe(this.roomsSubscription);
    }
    if (this.matchmakingInterval) clearInterval(this.matchmakingInterval);
    if (this.roomGuestInterval) clearInterval(this.roomGuestInterval);
  }

  toggleMode() {
    this.isRegisterMode = !this.isRegisterMode;
    this.errorMessage = '';
    this.successMessage = '';
    this.username = '';
    this.email = '';
    this.password = '';
  }

  async handleAuthSubmit() {
    this.errorMessage = '';
    this.successMessage = '';
    
    if (this.isRegisterMode) {
      if (!this.username || this.username.trim().length < 3) {
        this.errorMessage = 'El nombre de usuario debe tener al menos 3 caracteres.';
        return;
      }
      if (!this.email || !this.email.includes('@') || !this.email.includes('.')) {
        this.errorMessage = 'Por favor, ingresa un correo electrónico válido.';
        return;
      }
      if (!this.password || this.password.length < 6) {
        this.errorMessage = 'Por seguridad en Supabase, la contraseña debe tener al menos 6 caracteres.';
        return;
      }

      const res = await this.state.registerUser(this.username.trim(), this.email.trim(), this.password);
      if (res.success) {
        this.successMessage = res.message;
        setTimeout(async () => {
          await this.state.loginUser(this.username.trim(), this.password);
          this.successMessage = '';
        }, 2000);
      } else {
        this.errorMessage = res.message;
      }
    } else {
      if (!this.username) {
        this.errorMessage = 'Por favor, ingresa tu nombre de usuario o correo.';
        return;
      }
      if (!this.password) {
        this.errorMessage = 'Por favor, ingresa tu contraseña.';
        return;
      }

      const res = await this.state.loginUser(this.username.trim(), this.password);
      if (!res.success) {
        this.errorMessage = res.message;
      } else {
        this.loadRooms();
        this.setupRoomsSubscription();
      }
    }
  }

  // --- SUPABASE CREDENTIALS MANAGEMENT ---
  toggleSupabaseConfig() {
    this.showSupabaseConfig = !this.showSupabaseConfig;
    this.sbMessage = '';
  }

  saveSupabaseConfig() {
    const res = this.state.supabaseService.saveCredentials(this.sbUrl, this.sbKey);
    this.sbSuccess = res.success;
    this.sbMessage = res.message;
    
    if (res.success) {
      setTimeout(() => {
        this.showSupabaseConfig = false;
        this.sbMessage = '';
        this.loadRooms();
        this.setupRoomsSubscription();
      }, 1500);
    }
  }

  disconnectSupabase() {
    this.state.supabaseService.disconnect();
    this.sbUrl = '';
    this.sbKey = '';
    this.sbSuccess = true;
    this.sbMessage = 'Supabase desconectado. Usando base de datos simulada en LocalStorage.';
    
    if (this.roomsSubscription) {
      this.state.supabaseService.unsubscribe(this.roomsSubscription);
      this.roomsSubscription = null;
    }
    
    setTimeout(() => {
      this.showSupabaseConfig = false;
      this.sbMessage = '';
      this.loadRooms();
    }, 1500);
  }

  copySqlSchema() {
    navigator.clipboard.writeText(this.sqlSchemaText);
    this.state.showAlert('COPIADO', 'El script SQL ha sido copiado al portapapeles. Pégalo en tu SQL Editor de Supabase.');
  }

  // --- LOBBY & MATCHMAKING ONLINE ---
  async loadRooms() {
    if (this.state.supabaseService.isConnected()) {
      const dbRooms = await this.state.supabaseService.fetchRooms();
      this.rooms = dbRooms.map(r => ({
        id: r.id,
        host: r.host_username,
        status: r.status === 'waiting' ? 'Esperando...' : 'En Combate',
        raw: r
      }));
    } else {
      // Usar mocks si Supabase no está conectado
      this.rooms = [...this.mockRooms];
    }
  }

  setupRoomsSubscription() {
    if (this.state.supabaseService.isConnected()) {
      if (this.roomsSubscription) {
        this.state.supabaseService.unsubscribe(this.roomsSubscription);
      }
      this.roomsSubscription = this.state.supabaseService.subscribeToRooms((payload) => {
        this.loadRooms();
      });
    }
  }

  startMatchmaking() {
    this.isSearchingMatch = true;
    this.matchmakingProgress = 0;
    this.foundOpponent = null;
    
    // Si Supabase está conectado, simulamos matchmaking buscando salas reales
    // de lo contrario, simulamos un oponente mock
    const opponents = ['GaryOak96', 'CynthiaChampion', 'StevenStone', 'LanceDragon', 'Red1996', 'BlueOak'];
    const selectedOpponent = opponents[Math.floor(Math.random() * opponents.length)];
    
    this.matchmakingInterval = setInterval(() => {
      this.matchmakingProgress += 5;
      if (this.matchmakingProgress >= 100) {
        clearInterval(this.matchmakingInterval);
        this.foundOpponent = selectedOpponent;
        
        setTimeout(() => {
          this.isSearchingMatch = false;
          this.state.initializeBattle();
          this.state.log(`📡 Duelo Online Iniciado contra ${selectedOpponent}.`);
          this.state.difficulty.set('Difícil');
          this.state.gameState.set('setup');
        }, 2000);
      }
    }, 150);
  }

  cancelMatchmaking() {
    if (this.matchmakingInterval) clearInterval(this.matchmakingInterval);
    this.isSearchingMatch = false;
    this.matchmakingProgress = 0;
  }

  async joinRoom(room: any) {
    const user = this.state.currentUser();
    if (!user) return;

    if (this.state.supabaseService.isConnected()) {
      this.state.showConfirm(
        'UNIRSE A SALA',
        `¿Quieres unirte a la sala de ${room.host} para jugar en directo?`,
        async () => {
          const joined = await this.state.supabaseService.joinRoom(room.id, user.id || '', user.username);
          if (joined) {
            this.isSearchingMatch = true;
            this.matchmakingProgress = 0;
            this.foundOpponent = room.host;
            
            this.matchmakingInterval = setInterval(() => {
              this.matchmakingProgress += 10;
              if (this.matchmakingProgress >= 100) {
                clearInterval(this.matchmakingInterval);
                setTimeout(() => {
                  this.isSearchingMatch = false;
                  this.state.startOnlineDuel(room.id, false, room.host);
                  this.state.gameState.set('setup');
                }, 1000);
              }
            }, 100);
          } else {
            this.state.showAlert('ERROR', 'No se pudo unir a la sala. Quizá ya está llena o fue eliminada.');
          }
        }
      );
      return;
    }

    // Mock local fallback
    this.state.showConfirm(
      'UNIRSE A SALA',
      `¿Quieres unirte a la sala de ${room.host} para jugar en directo?`,
      () => {
        this.isSearchingMatch = true;
        this.matchmakingProgress = 0;
        this.foundOpponent = room.host;
        
        this.matchmakingInterval = setInterval(() => {
          this.matchmakingProgress += 10;
          if (this.matchmakingProgress >= 100) {
            clearInterval(this.matchmakingInterval);
            setTimeout(() => {
              this.isSearchingMatch = false;
              this.state.initializeBattle();
              this.state.log(`📡 Conectado a la sala de ${room.host}. ¡La batalla online comienza!`);
              this.state.difficulty.set('Medio');
              this.state.gameState.set('setup');
            }, 1000);
          }
        }, 100);
      }
    );
  }

  async createRoom() {
    const user = this.state.currentUser();
    if (!user) return;
    
    if (this.state.supabaseService.isConnected()) {
      const res = await this.state.supabaseService.createRoom(user.id || '', user.username, this.state.difficulty());
      if (res && !res.error) {
        this.state.showAlert(
          'SALA CREADA',
          `Tu sala de duelo en Supabase ha sido publicada. Esperando a que un duelista se conecte...`
        );
        this.startCheckingRoomGuest(res.id);
      } else {
        const err = res?.error;
        let errMsg = 'No se pudo crear la sala en Supabase.';
        if (err) {
          if (err.code === '42P01') {
            errMsg = 'La tabla "online_rooms" no existe en tu base de datos. Por favor, ejecuta el script de base de datos desde el archivo supabase_schema.sql en tu panel de Supabase.';
          } else if (err.code === '22P02') {
            errMsg = 'Tu sesión actual no tiene un identificador de usuario válido (UUID). Por favor, sal de la sesión actual (clic en Salir) y regístrate o inicia sesión de nuevo.';
          } else if (err.message && err.message.includes('foreign key constraint')) {
            errMsg = 'Conflicto de cuenta de usuario. El perfil no existe en la base de datos de Supabase. Por favor, regístrate de nuevo.';
          } else {
            errMsg = `Detalles: ${err.message || JSON.stringify(err)}`;
          }
        }
        this.state.showAlert('ERROR AL CREAR SALA', errMsg);
      }
      return;
    }

    // Mock local fallback
    this.state.showAlert(
      'SALA CREADA (SIMULADA)',
      `Tu sala de duelo online ha sido publicada en el lobby. Esperando a que otros jugadores se unan...`
    );
    
    setTimeout(() => {
      if (this.state.gameState() === 'login') {
        this.state.showConfirm(
          '¡JUGADOR ENCONTRADO!',
          `El duelista 'AshKetchum' se ha conectado a tu sala. ¿Iniciar duelo online?`,
          () => {
            this.state.initializeBattle();
            this.state.log(`📡 AshKetchum se unió a tu sala. ¡Comienza el combate online!`);
            this.state.difficulty.set('Difícil');
            this.state.gameState.set('setup');
          }
        );
      }
    }, 4500);
  }

  private startCheckingRoomGuest(roomId: string) {
    if (this.roomGuestInterval) clearInterval(this.roomGuestInterval);
    
    this.roomGuestInterval = setInterval(async () => {
      if (!this.state.supabaseService.isConnected()) {
        clearInterval(this.roomGuestInterval);
        return;
      }
      
      const dbRooms = await this.state.supabaseService.fetchRooms();
      const current = dbRooms.find(r => r.id === roomId);
      if (current && current.status === 'playing' && current.guest_username) {
        clearInterval(this.roomGuestInterval);
        
        this.state.showConfirm(
          '¡JUGADOR ENCONTRADO!',
          `El duelista '${current.guest_username}' se ha conectado a tu sala. ¿Iniciar duelo online?`,
          () => {
            // Eliminar la sala en Supabase para limpiarla de la lista
            this.state.supabaseService.deleteRoom(roomId);
            this.state.startOnlineDuel(roomId, true, current.guest_username);
            this.state.gameState.set('setup');
          },
          () => {
            this.state.supabaseService.deleteRoom(roomId);
          }
        );
      }
    }, 2000);
  }

  goBack() {
    this.state.gameState.set('home');
  }
}
