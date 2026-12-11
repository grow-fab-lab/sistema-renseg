-- ============================================================
-- Control Alumni — Sistema de Registro y Seguimiento de Posgrados USGP
-- Script inicial para Supabase (pegar y ejecutar en el SQL Editor)
-- ============================================================
-- Decisiones:
--  * Autenticación con cédula + contraseña (hash vía pgcrypto).
--  * La contraseña por defecto es 12345678 y primer_ingreso = true.
--  * Al iniciar sesión, si primer_ingreso = true se obliga a cambiar la clave.
--  * RLS desactivado por ahora (solo para desarrollo). Actívalo con el bloque
--    al final del script cuando termines las pruebas.
-- ============================================================

-- ------------------------------------------------------------
-- 1) Extensiones
-- ------------------------------------------------------------
create extension if not exists pgcrypto;

-- ------------------------------------------------------------
-- 2) Tablas
-- ------------------------------------------------------------

-- Carreras de posgrado (lista editable desde la app)
create table public.carreras (
  id bigint generated always as identity primary key,
  nombre text not null unique,
  created_at timestamptz not null default now()
);

-- Usuarios del sistema
-- roles: administrador | jefe | coordinador | asistente
create table public.usuarios (
  id bigint generated always as identity primary key,
  ci char(10) not null unique,
  nombres text not null,
  apellidos text not null,
  correo text not null unique
    check (correo like '%@sangregorio.edu.ec'),
  rol text not null
    check (rol in ('administrador', 'jefe', 'coordinador', 'asistente')),
  password_hash text not null,
  carrera text references public.carreras(nombre),
  primer_ingreso boolean not null default true,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Programas de posgrado
create table public.posgrados (
  id bigint generated always as identity primary key,
  nombre text not null,
  coordinador_ci char(10) references public.usuarios(ci) on delete set null,
  inicio date not null,
  duracion_meses integer not null check (duracion_meses > 0),
  participaciones integer not null default 0 check (participaciones >= 0),
  culminacion date,
  carrera text references public.carreras(nombre),
  estado text generated always as (
    case
      when culminacion is null then 'activo'
      when culminacion < current_date then 'finalizado'
      when culminacion <= current_date + interval '31 days' then 'alerta'
      else 'activo'
    end
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------
-- 3) Funciones: hash de clave + triggers
-- ------------------------------------------------------------

-- Hash de contraseña con pgcrypto (sal y hash juntos)
create or replace function public.hash_clave(clave text)
returns text language sql immutable as $$
  select crypt(clave, gen_salt('bf', 8));
$$;

-- Verifica una clave contra el hash
create or replace function public.verifica_clave(clave text, hash text)
returns boolean language sql immutable as $$
  select (hash = crypt(clave, hash));
$$;

-- Mantiene updated_at
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_usuarios_updated on public.usuarios;
create trigger trg_usuarios_updated
  before update on public.usuarios
  for each row execute function public.set_updated_at();

drop trigger if exists trg_posgrados_updated on public.posgrados;
create trigger trg_posgrados_updated
  before update on public.posgrados
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------
-- 4) Vista de alertas (próximos a culminar en 0–31 días)
-- ------------------------------------------------------------
create or replace view public.alertas_vista as
select
  p.id,
  p.nombre,
  u.nombres || ' ' || u.apellidos as coordinador,
  p.inicio,
  p.duracion_meses,
  p.participaciones,
  p.culminacion,
  (p.culminacion - current_date) as dias_restantes,
  p.carrera,
  p.estado
from public.posgrados p
left join public.usuarios u on u.ci = p.coordinador_ci
where p.culminacion is not null
  and p.culminacion >= current_date
  and p.culminacion <= current_date + interval '31 days'
order by p.culminacion asc;

-- ------------------------------------------------------------
-- 5) Datos iniciales: carreras (las 6 indicadas)
-- ------------------------------------------------------------
insert into public.carreras (nombre) values
  ('Educación'),
  ('Derecho'),
  ('Administración de Empresas'),
  ('Salud Pública'),
  ('Pedagogía'),
  ('Odontología')
on conflict (nombre) do nothing;

-- ------------------------------------------------------------
-- 6) Usuario Administrador (desarrollador) — permanente
--    CI: 1354237792 | Clave: RJSS1984 (obligatorio cambiar)
-- ------------------------------------------------------------
insert into public.usuarios (ci, nombres, apellidos, correo, rol, password_hash, primer_ingreso)
values (
  '1354237792',
  'Rafael',
  'Salazar',
  'rsalazar@sangregorio.edu.ec',
  'administrador',
  public.hash_clave('RJSS1984'),
  true
)
on conflict (ci) do nothing;

-- ------------------------------------------------------------
-- 7) RLS (DESACTIVADO por ahora)
--    Cuando termines las pruebas, activa con:
-- ------------------------------------------------------------
-- alter table public.carreras  enable row level security;
-- alter table public.usuarios  enable row level security;
-- alter table public.posgrados enable row level security;

-- Permisos de acceso vía anon (para pruebas con el cliente)
grant select, insert, update, delete on public.carreras  to anon;
grant select, insert, update, delete on public.usuarios  to anon;
grant select, insert, update, delete on public.posgrados to anon;
grant select on public.alertas_vista to anon;

-- Fin del script
