import { Injectable, signal } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_CONFIG } from '../supabase-config';

@Injectable({
  providedIn: 'root',
})
export class SupabaseService {
  private supabase: SupabaseClient | null = null;
  
  // Señales de configuración y conexión
  readonly isConnected = signal<boolean>(false);
  readonly supabaseUrlSetting = signal<string>('');
  readonly supabaseKeySetting = signal<string>('');

  constructor() {
    this.loadCredentials();
  }

  /**
   * Carga credenciales desde el archivo de configuración e intenta inicializar el cliente
   */
  loadCredentials() {
    const url = SUPABASE_CONFIG.url;
    const key = SUPABASE_CONFIG.key;

    const isValidConfig = url && url !== '' && url !== 'TU_SUPABASE_URL_AQUI' &&
                          key && key !== '' && key !== 'TU_SUPABASE_ANON_KEY_AQUI';

    if (isValidConfig) {
      try {
        this.supabase = createClient(url, key, {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
          }
        });
        this.isConnected.set(true);
        this.supabaseUrlSetting.set(url);
        this.supabaseKeySetting.set(key);
        console.log('🔌 Supabase conectado implícitamente desde supabase-config.ts');
      } catch (error) {
        console.error('Error al inicializar Supabase con supabase-config.ts:', error);
        this.isConnected.set(false);
      }
    } else {
      console.warn('⚠️ Supabase no está configurado en supabase-config.ts. Usando modo simulador LocalStorage.');
      this.isConnected.set(false);
    }
  }

  /**
   * Mantener para compatibilidad
   */
  saveCredentials(url: string, key: string): { success: boolean; message: string } {
    return { success: false, message: 'La configuración es implícita en supabase-config.ts' };
  }

  /**
   * Mantener para compatibilidad
   */
  disconnect() {
    this.supabase = null;
    this.isConnected.set(false);
  }

  /**
   * Obtiene la sesión activa del usuario y recupera su perfil público
   */
  async getActiveUser(): Promise<any> {
    if (!this.supabase) return null;
    try {
      const { data: { user }, error } = await this.supabase.auth.getUser();
      if (error || !user) return null;

      const { data: profile } = await this.supabase
        .from('profiles')
        .select('username, wins, losses')
        .eq('id', user.id)
        .maybeSingle();

      return {
        id: user.id,
        email: user.email,
        username: profile?.username || user.email?.split('@')[0],
        wins: profile?.wins || 0,
        losses: profile?.losses || 0
      };
    } catch (e) {
      console.error('Error al obtener usuario activo de Supabase:', e);
      return null;
    }
  }

  /**
   * Registro en Supabase Auth + Trigger automático
   */
  async register(username: string, email: string, pass: string): Promise<{ success: boolean; message: string }> {
    if (!this.supabase) {
      return { success: false, message: 'Supabase no está configurado.' };
    }

    try {
      // 1. Verificar si el nombre de usuario ya existe en perfiles
      const { data: existingUser } = await this.supabase
        .from('profiles')
        .select('username')
        .eq('username', username)
        .maybeSingle();

      if (existingUser) {
        return { success: false, message: 'El nombre de usuario ya está registrado por otro duelista.' };
      }

      // 2. Verificar si el correo ya existe en perfiles
      const { data: existingEmail } = await this.supabase
        .from('profiles')
        .select('email')
        .eq('email', email)
        .maybeSingle();

      if (existingEmail) {
        return { success: false, message: 'El correo electrónico ya está registrado.' };
      }

      // 3. Registrar en Supabase Auth inyectando metadatos para el Trigger
      const { data, error } = await this.supabase.auth.signUp({
        email,
        password: pass,
        options: {
          data: {
            username: username
          }
        }
      });

      if (error) throw error;
      
      if (data.user) {
        // En algunos casos, si requiere confirmación de email, el usuario se crea pero no inicia sesión inmediatamente
        return { 
          success: true, 
          message: data.session ? 'Registro completado e inicio automático.' : '¡Registro exitoso! Verifica tu correo electrónico.' 
        };
      }
    } catch (e: any) {
      return { success: false, message: e.message || 'Error durante el registro.' };
    }
    return { success: false, message: 'No se pudo registrar el usuario.' };
  }

  /**
   * Inicio de Sesión en Supabase (soporta username o email)
   */
  async login(usernameOrEmail: string, pass: string): Promise<{ success: boolean; data?: any; message: string }> {
    if (!this.supabase) {
      return { success: false, message: 'Supabase no está configurado.' };
    }

    try {
      let email = usernameOrEmail;

      // Si no contiene '@', asumimos que es un nombre de usuario y buscamos su email en public.profiles
      if (!usernameOrEmail.includes('@')) {
        const { data: profile, error: profileError } = await this.supabase
          .from('profiles')
          .select('email')
          .eq('username', usernameOrEmail)
          .maybeSingle();

        if (profileError || !profile) {
          return { success: false, message: `No se encontró ningún usuario con el nombre '${usernameOrEmail}'` };
        }
        email = profile.email;
      }

      // Iniciar sesión con email
      const { data, error } = await this.supabase.auth.signInWithPassword({
        email,
        password: pass
      });

      if (error) throw error;

      if (data.user && data.session) {
        // Obtener estadísticas del perfil público
        const { data: profile } = await this.supabase
          .from('profiles')
          .select('username, wins, losses')
          .eq('id', data.user.id)
          .single();

        return {
          success: true,
          data: {
            id: data.user.id,
            email: data.user.email,
            username: profile?.username || usernameOrEmail,
            wins: profile?.wins || 0,
            losses: profile?.losses || 0
          },
          message: 'Sesión iniciada correctamente.'
        };
      }
    } catch (e: any) {
      return { success: false, message: e.message || 'Error de inicio de sesión.' };
    }
    return { success: false, message: 'Credenciales inválidas o error de red.' };
  }

  /**
   * Cerrar sesión en Supabase
   */
  async logout(): Promise<void> {
    if (this.supabase) {
      await this.supabase.auth.signOut();
    }
  }

  /**
   * Actualizar victorias/derrotas de forma persistente en Supabase
   */
  async recordMatchOutcome(userId: string, isWinner: boolean): Promise<any> {
    if (!this.supabase) return null;

    try {
      // 1. Obtener estadísticas actuales
      const { data: profile } = await this.supabase
        .from('profiles')
        .select('wins, losses')
        .eq('id', userId)
        .single();

      if (profile) {
        const newWins = isWinner ? profile.wins + 1 : profile.wins;
        const newLosses = !isWinner ? profile.losses + 1 : profile.losses;

        // 2. Actualizar perfil
        const { data, error } = await this.supabase
          .from('profiles')
          .update({ wins: newWins, losses: newLosses, updated_at: new Date().toISOString() })
          .eq('id', userId)
          .select();

        if (error) throw error;
        return { wins: newWins, losses: newLosses };
      }
    } catch (e) {
      console.error('Error al actualizar estadísticas en Supabase:', e);
    }
    return null;
  }

  /**
   * Registrar partida en el historial
   */
  async addMatchResult(userId: string, username: string, opponent: string, winner: string, difficulty: string): Promise<void> {
    if (!this.supabase) return;
    try {
      await this.supabase.from('match_history').insert({
        player_id: userId,
        player_username: username,
        opponent_username: opponent,
        winner_username: winner,
        difficulty: difficulty
      });
    } catch (e) {
      console.error('Error al insertar historial en Supabase:', e);
    }
  }

  /**
   * Crear una Sala Online en Supabase
   */
  async createRoom(userId: string, username: string, difficulty: string): Promise<any> {
    if (!this.supabase) return null;
    try {
      const { data, error } = await this.supabase
        .from('online_rooms')
        .insert({
          host_id: userId,
          host_username: username,
          difficulty: difficulty,
          status: 'waiting'
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (e) {
      console.error('Error al crear sala en Supabase:', e);
      return { error: e };
    }
  }

  /**
   * Unirse a una Sala Online disponible
   */
  async joinRoom(roomId: string, userId: string, username: string): Promise<boolean> {
    if (!this.supabase) return false;
    try {
      const { error } = await this.supabase
        .from('online_rooms')
        .update({
          guest_id: userId,
          guest_username: username,
          status: 'playing',
          updated_at: new Date().toISOString()
        })
        .eq('id', roomId);

      if (error) throw error;
      return true;
    } catch (e) {
      console.error('Error al unirse a sala en Supabase:', e);
      return false;
    }
  }

  /**
   * Obtener todas las salas activas
   */
  async fetchRooms(): Promise<any[]> {
    if (!this.supabase) return [];
    try {
      const { data, error } = await this.supabase
        .from('online_rooms')
        .select('*')
        .in('status', ['waiting', 'playing'])
        .order('created_at', { ascending: false });

      if (error) throw error;
      return data || [];
    } catch (e) {
      console.error('Error al obtener salas de Supabase:', e);
      return [];
    }
  }

  /**
   * Escuchar en tiempo real cambios en las salas
   */
  subscribeToRooms(onChange: (payload: any) => void): any {
    if (!this.supabase) return null;
    
    return this.supabase
      .channel('schema-db-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'online_rooms'
        },
        (payload) => {
          onChange(payload);
        }
      )
      .subscribe();
  }

  /**
   * Cancelar suscripción a cambios en tiempo real
   */
  unsubscribe(channel: any) {
    if (this.supabase && channel) {
      this.supabase.removeChannel(channel);
    }
  }

  /**
   * Conecta a un canal de comunicación en tiempo real (Broadcast) para la sala de combate 1v1
   */
  connectToRoomChannel(roomId: string, onMessage: (msg: any) => void): any {
    if (!this.supabase) return null;
    
    const channel = this.supabase.channel(`game-${roomId}`);
    channel
      .on('broadcast', { event: 'game-action' }, (payload) => {
        onMessage(payload['payload']);
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          console.log(`📡 Conectado al canal Broadcast de la sala game-${roomId}`);
        }
      });
    return channel;
  }

  /**
   * Envía una acción del duelo a través del canal en tiempo real (Broadcast)
   */
  sendGameAction(channel: any, actionData: any) {
    if (channel) {
      channel.send({
        type: 'broadcast',
        event: 'game-action',
        payload: actionData
      });
    }
  }

  /**
   * Eliminar o cerrar una sala online propia
   */
  async deleteRoom(roomId: string): Promise<void> {
    if (!this.supabase) return;
    try {
      await this.supabase.from('online_rooms').delete().eq('id', roomId);
    } catch (e) {
      console.error('Error al borrar sala en Supabase:', e);
    }
  }
}
