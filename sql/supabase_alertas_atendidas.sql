-- Control Alumni — Marcar alertas de posgrados como "atendidas"
-- Ejecuta este script UNA VEZ en el SQL Editor de Supabase.
-- Agrega las columnas necesarias para guardar quién atendió la alerta y cuándo.

alter table public.posgrados
  add column if not exists atendida boolean not null default false,
  add column if not exists atendida_por text,
  add column if not exists atendida_en timestamptz;

-- Índice opcional para filtrar alertas atendidas rápidamente
create index if not exists posgrados_atendida_idx on public.posgrados (atendida);