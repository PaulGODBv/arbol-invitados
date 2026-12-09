-- Pega esto en Supabase -> SQL Editor -> New query -> Run

create table if not exists public.guests (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (char_length(name) between 1 and 60),
  username     text not null unique,
  code         text not null unique,
  parent_id    uuid references public.guests(id) on delete cascade,
  status       text not null default 'pendiente'
               check (status in ('pendiente', 'confirmado', 'rechazado')),
  created_at   timestamptz not null default now(),
  responded_at timestamptz
);

create index if not exists guests_parent_idx on public.guests(parent_id);

create table if not exists public.settings (
  id            int primary key default 1 check (id = 1),
  event_title   text not null default 'Mi evento',
  host_name     text not null default 'Anfitrión',
  event_date    text not null default '',
  event_place   text not null default '',
  message       text not null default '',
  max_invites   int  not null default 0,      -- 0 = sin límite
  allow_invites boolean not null default true
);

-- Presupuesto: cuota por persona (0 = sin presupuesto). "add column" para bases ya creadas.
alter table public.settings add column if not exists quota      numeric(12,2) not null default 0;
alter table public.settings add column if not exists currency   text not null default '$';
alter table public.settings add column if not exists quota_host boolean not null default true;

insert into public.settings (id) values (1) on conflict (id) do nothing;

-- RLS activado y SIN políticas: nadie puede leer/escribir con la clave pública.
-- La app solo accede desde el servidor con la clave secreta.
alter table public.guests   enable row level security;
alter table public.settings enable row level security;

-- Lista negra: nombres que nadie puede añadir (key = nombre sin tildes, en minúsculas)
create table if not exists public.blocked (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 60),
  key        text not null unique,
  created_at timestamptz not null default now()
);
alter table public.blocked enable row level security;
