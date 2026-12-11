-- ============================================================
-- Control Alumni — Corrección definitiva de pgcrypto
-- Error: function crypt(text, text) does not exist
-- Ejecutar UNA vez en el SQL Editor de Supabase.
-- ============================================================
-- Causa real:
--   login_usuario() es SECURITY DEFINER con search_path = public.
--   Al llamar a verifica_clave(), PostgreSQL "inlinea" esa función
--   y el crypt() se resuelve con el search_path de login_usuario,
--   que no incluye el esquema donde está pgcrypto.
--
-- Solución:
--   Dejar de depender del search_path: cada llamada a crypt() y
--   gen_salt() queda calificada con el esquema real de pgcrypto.
-- ============================================================

do $$
declare
  v_schema text;
begin
  -- 1) Descubrir en qué esquema está instalado pgcrypto
  select n.nspname into v_schema
    from pg_extension e
    join pg_namespace n on n.oid = e.extnamespace
   where e.extname = 'pgcrypto';

  if v_schema is null then
    create extension pgcrypto with schema extensions;
    v_schema := 'extensions';
  end if;

  -- 2) hash_clave: crypt() calificado con el esquema real
  execute format($f$
    create or replace function public.hash_clave(clave text)
    returns text
    language sql
    immutable
    set search_path = public, pg_catalog
    as $b$ select %I.crypt(clave, %I.gen_salt('bf', 8)); $b$;
  $f$, v_schema, v_schema);

  -- 3) verifica_clave: crypt() calificado con el esquema real
  execute format($f$
    create or replace function public.verifica_clave(clave text, hash text)
    returns boolean
    language sql
    immutable
    set search_path = public, pg_catalog
    as $b$ select (hash = %I.crypt(clave, hash)); $b$;
  $f$, v_schema);

  -- 4) login_usuario: compara el hash directamente (sin depender
  --    de verifica_clave, para que no ocurra el inlining)
  execute format($f$
    create or replace function public.login_usuario(p_ci text, p_clave text)
    returns table (
      ci text, nombres text, apellidos text, correo text,
      rol text, carrera text, primer_ingreso boolean
    )
    language sql
    security definer
    set search_path = public, pg_catalog
    as $b$
      select
        u.ci::text, u.nombres, u.apellidos, u.correo,
        u.rol, u.carrera, u.primer_ingreso
      from public.usuarios u
      where u.ci::text = trim(p_ci)
        and u.activo = true
        and u.password_hash = %I.crypt(p_clave, u.password_hash);
    $b$;
  $f$, v_schema);

  -- 5) cambiar_clave: mismo criterio
  execute format($f$
    create or replace function public.cambiar_clave(
      p_ci text, p_clave_actual text, p_clave_nueva text
    )
    returns boolean
    language plpgsql
    security definer
    set search_path = public, pg_catalog
    as $b$
    begin
      if length(p_clave_nueva) < 8 then
        raise exception 'La nueva contraseña debe tener al menos 8 caracteres';
      end if;

      if p_clave_nueva = '12345678' then
        raise exception 'No puedes volver a usar la contraseña por defecto';
      end if;

      update public.usuarios
         set password_hash = %I.crypt(p_clave_nueva, %I.gen_salt('bf', 8)),
             primer_ingreso = false
       where ci::text = trim(p_ci)
         and activo = true
         and password_hash = %I.crypt(p_clave_actual, password_hash);

      if not found then
        raise exception 'La contraseña actual no es correcta';
      end if;

      return true;
    end;
    $b$;
  $f$, v_schema, v_schema, v_schema);

  raise notice 'pgcrypto encontrado en el esquema: %', v_schema;
end $$;

-- ------------------------------------------------------------
-- Prueba: debe devolver 1 fila con tus datos
-- ------------------------------------------------------------
select * from public.login_usuario('1354237792', 'RJSS1984');

-- Fin del script
