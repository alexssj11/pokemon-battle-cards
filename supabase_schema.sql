-- SCRIPT DE BASE DE DATOS PARA POKÉMON BATTLE CARDS
-- Ejecuta este script en el "SQL Editor" de tu panel de Supabase.

-- Habilitar extensión UUID si no está activa
create extension if not exists "uuid-ossp";

-- =========================================================================
-- 1. TABLA: profiles (Perfiles Públicos de Duelistas)
-- =========================================================================
create table public.profiles (
  id uuid references auth.users on delete cascade primary key,
  username text unique not null,
  email text unique not null,
  wins integer default 0 not null,
  losses integer default 0 not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Habilitar RLS (Row Level Security) para proteger las estadísticas
alter table public.profiles enable row level security;

-- Políticas de Seguridad RLS para profiles
create policy "Permitir lectura pública de perfiles" on public.profiles
  for select using (true);

create policy "Permitir actualización a los propios dueños" on public.profiles
  for update using (auth.uid() = id);

-- =========================================================================
-- 2. TABLA: online_rooms (Salas de Combate en Tiempo Real)
-- =========================================================================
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

-- Habilitar RLS para las salas
alter table public.online_rooms enable row level security;

-- Políticas de Seguridad RLS para online_rooms
create policy "Permitir ver todas las salas online" on public.online_rooms
  for select using (true);

create policy "Permitir crear salas a duelistas registrados" on public.online_rooms
  for insert with check (auth.role() = 'authenticated');

create policy "Permitir actualizar sala a creador o invitado" on public.online_rooms
  for update using (
    auth.uid() = host_id or 
    auth.uid() = guest_id or 
    (status = 'waiting' and guest_id is null) -- Permite unirse
  );

create policy "Permitir borrar sala al creador" on public.online_rooms
  for delete using (auth.uid() = host_id);

-- =========================================================================
-- 3. TABLA: match_history (Historial Global de Duelos)
-- =========================================================================
create table public.match_history (
  id uuid default gen_random_uuid() primary key,
  player_id uuid references public.profiles(id) on delete cascade not null,
  player_username text not null,
  opponent_username text not null,
  winner_username text not null,
  difficulty text not null,
  played_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Habilitar RLS para el historial
alter table public.match_history enable row level security;

-- Políticas de Seguridad RLS para match_history
create policy "Permitir ver historial propio" on public.match_history
  for select using (
    auth.uid() = player_id or 
    exists (
      select 1 from public.profiles where username = opponent_username and id = auth.uid()
    )
  );

create policy "Permitir registrar duelos completados" on public.match_history
  for insert with check (auth.role() = 'authenticated');

-- =========================================================================
-- 4. TRIGGER: Crear Perfil de Jugador Automáticamente al Registrarse
-- =========================================================================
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

-- =========================================================================
-- HABILITAR REALTIME
-- =========================================================================
-- Ejecuta esto para habilitar actualizaciones en tiempo real en la tabla online_rooms:
alter publication supabase_realtime add table public.online_rooms;
-- Nota: En la consola de Supabase, ve a Database -> Replication y activa la tabla online_rooms.
