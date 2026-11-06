-- ============================================================
-- RENSeG — Corrección: pgcrypto no visible desde PostgREST
-- Error típico: function crypt(text, text) does not exist
-- Ejecutar UNA vez en el SQL Editor de Supabase.
-- ============================================================
-- Causa: en Supabase la extensión pgcrypto suele quedar instalada
-- en el esquema "extensions", pero las funciones hash_clave() y
-- verifica_clave() se crearon sin ese esquema en el search_path.
-- Cuando el navegador las llama (security definer), no encuentran
-- crypt() ni gen_salt().
-- ============================================================

do $$
declare
  v_schema text;
  v_sql text;
begin
  -- 1) ¿En qué esquema está instalado pgcrypto?
  select n.nspname into v_schema
    from pg_extension e
    join pg_namespace n on n.oid = e.extnamespace
   where e.extname = 'pgcrypto';

  -- 2) Si no existe, lo instalamos en "extensions"
  if v_schema is null then
    create extension pgcrypto with schema extensions;
    v_schema := 'extensions';
  end if;

  -- 3) Recreamos las funciones incluyendo ese esquema
  v_sql := format($f$
    create or replace function public.hash_clave(clave text)
    returns text language sql immutable
    set search_path = public, %I, pg_catalog
    as $b$ select crypt(clave, gen_salt('bf', 8)); $b$;
  $f$, v_schema);
  execute v_sql;

  v_sql := format($f$
    create or replace function public.verifica_clave(clave text, hash text)
    returns boolean language sql immutable
    set search_path = public, %I, pg_catalog
    as $b$ select (hash = crypt(clave, hash)); $b$;
  $f$, v_schema);
  execute v_sql;

  raise notice 'pgcrypto encontrado en el esquema: %', v_schema;
end $$;

-- ------------------------------------------------------------
-- Prueba (debe devolver true)
-- ------------------------------------------------------------
select public.verifica_clave(
  'RJSS1984',
  (select password_hash from public.usuarios where ci::text = '1354237792')
) as clave_correcta;

-- Fin del script
