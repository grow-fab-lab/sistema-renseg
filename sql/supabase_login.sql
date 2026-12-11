-- ============================================================
-- Control Alumni — Funciones de autenticación
-- Ejecutar UNA vez en el SQL Editor de Supabase
-- (Project → SQL Editor → pegar → Run without RLS)
-- ============================================================
-- Requiere que antes se haya ejecutado sql/supabase_setup.sql
-- (tablas, pgcrypto y las funciones hash_clave / verifica_clave).
-- ============================================================

-- ------------------------------------------------------------
-- 1) Login por cédula
--    Valida la contraseña contra el hash y devuelve los datos
--    públicos del usuario (nunca el password_hash).
-- ------------------------------------------------------------
create or replace function public.login_usuario(p_ci text, p_clave text)
returns table (
  ci text,
  nombres text,
  apellidos text,
  correo text,
  rol text,
  carrera text,
  primer_ingreso boolean
)
language sql
security definer
set search_path = public
as $$
  select
    u.ci::text,
    u.nombres,
    u.apellidos,
    u.correo,
    u.rol,
    u.carrera,
    u.primer_ingreso
  from public.usuarios u
  where u.ci::text = trim(p_ci)
    and u.activo = true
    and public.verifica_clave(p_clave, u.password_hash);
$$;

revoke all on function public.login_usuario(text, text) from public;
grant execute on function public.login_usuario(text, text) to anon;

-- ------------------------------------------------------------
-- 2) Cambio de contraseña (obligatorio en el primer ingreso)
--    Devuelve true si se actualizó correctamente.
-- ------------------------------------------------------------
create or replace function public.cambiar_clave(
  p_ci text,
  p_clave_actual text,
  p_clave_nueva text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if length(p_clave_nueva) < 8 then
    raise exception 'La nueva contraseña debe tener al menos 8 caracteres';
  end if;

  if p_clave_nueva = '12345678' then
    raise exception 'No puedes volver a usar la contraseña por defecto';
  end if;

  update public.usuarios
     set password_hash = public.hash_clave(p_clave_nueva),
         primer_ingreso = false
   where ci::text = trim(p_ci)
     and activo = true
     and public.verifica_clave(p_clave_actual, password_hash);

  if not found then
    raise exception 'La contraseña actual no es correcta';
  end if;

  return true;
end;
$$;

revoke all on function public.cambiar_clave(text, text, text) from public;
grant execute on function public.cambiar_clave(text, text, text) to anon;

-- ------------------------------------------------------------
-- 3) Verificación rápida (opcional)
-- ------------------------------------------------------------
-- select * from public.login_usuario('1354237792', 'RJSS1984');
-- Debe devolver 1 fila con tus datos.

-- Fin del script
