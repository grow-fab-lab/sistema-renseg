/* ============================================================
   Control Alumni — Sesión y autenticación (cédula + contraseña)
   ------------------------------------------------------------
   La validación de la contraseña ocurre en la base de datos.
   El navegador nunca calcula ni guarda el hash.
   ============================================================ */

(function () {
  const cfg = window.CONTROL_ALUMNI_CONFIG || {};
  const lib = window.supabase || {};

  if (typeof lib.createClient !== 'function') {
    console.error('[Control Alumni] No se cargó supabase-js desde el CDN.');
  }

  const db = typeof lib.createClient === 'function'
    ? lib.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

  function normalizar(fila) {
    return {
      ci: String(fila.ci).trim(),
      nombres: fila.nombres,
      apellidos: fila.apellidos,
      correo: fila.correo,
      rol: fila.rol,
      carrera: fila.carrera,
      primer_ingreso: fila.primer_ingreso === true,
    };
  }

  const Auth = {
    db,

    /* Inicia sesión. Devuelve el usuario o null si las credenciales no coinciden. */
    async login(ci, clave) {
      if (!db) throw new Error('Sin conexión con Supabase');

      const { data, error } = await db.rpc('login_usuario', {
        p_ci: String(ci).trim(),
        p_clave: clave,
      });

      let fila;

      if (!error) {
        fila = Array.isArray(data) ? data[0] : data;
      } else if (Auth._esFuncionNoDisponible(error)) {
        fila = await Auth._loginRespaldo(ci, clave);
      } else {
        throw error;
      }

      if (!fila) return null;

      const user = normalizar(fila);
      Auth.save(user);
      return user;
    },

    /* Cambia la contraseña validando la actual. */
    async cambiarClave(ci, claveActual, claveNueva) {
      if (!db) throw new Error('Sin conexión con Supabase');

      const { data, error } = await db.rpc('cambiar_clave', {
        p_ci: String(ci).trim(),
        p_clave_actual: claveActual,
        p_clave_nueva: claveNueva,
      });

      if (!error) return data === true;

      if (Auth._esFuncionNoDisponible(error)) {
        return Auth._cambiarRespaldo(ci, claveActual, claveNueva);
      }

      throw error;
    },

    save(user) {
      localStorage.setItem(cfg.SESSION_KEY, JSON.stringify(user));
    },

    get() {
      try {
        return JSON.parse(localStorage.getItem(cfg.SESSION_KEY));
      } catch (e) {
        return null;
      }
    },

    clear() {
      localStorage.removeItem(cfg.SESSION_KEY);
      localStorage.removeItem('control_alumni_role');
    },

    nombreCompleto(user) {
      const u = user || Auth.get();
      return u ? `${u.nombres} ${u.apellidos}`.trim() : '';
    },

    /* Redirige al login si no hay sesión. Devuelve el usuario o null. */
    require() {
      const user = Auth.get();
      if (!user) {
        window.location.replace('index.html');
        return null;
      }
      return user;
    },

    /* ==========================================================
       Compatibilidad temporal
       ----------------------------------------------------------
       Si en Supabase todavía no se ejecutó
       sql/supabase_fix_pgcrypto.sql, las funciones login_usuario
       y cambiar_clave fallan con "function crypt() does not exist".
       En ese caso se usan las funciones que sí existen
       (verifica_clave / hash_clave) directamente sobre la tabla.
       Al ejecutar ese SQL, estas rutas dejan de usarse solas.
       ========================================================== */

    _esFuncionNoDisponible(error) {
      const codigo = error && error.code ? String(error.code) : '';
      const msg = error && error.message ? String(error.message) : '';
      return codigo === '42883' || codigo === 'PGRST202' || /crypt|gen_salt/.test(msg);
    },

    async _filaUsuario(ci) {
      const { data, error } = await db
        .from('usuarios')
        .select('ci,nombres,apellidos,correo,rol,carrera,primer_ingreso,activo,password_hash')
        .eq('ci', String(ci).trim())
        .maybeSingle();
      if (error) throw error;
      return data || null;
    },

    async _loginRespaldo(ci, clave) {
      const fila = await Auth._filaUsuario(ci);
      if (!fila || fila.activo === false) return null;

      const { data: ok, error } = await db.rpc('verifica_clave', {
        clave: clave,
        hash: fila.password_hash,
      });
      if (error) throw error;
      if (ok !== true) return null;

      return normalizar(fila);
    },

    async _cambiarRespaldo(ci, claveActual, claveNueva) {
      const fila = await Auth._filaUsuario(ci);
      if (!fila || fila.activo === false) throw new Error('Usuario no encontrado');

      const { data: ok, error } = await db.rpc('verifica_clave', {
        clave: claveActual,
        hash: fila.password_hash,
      });
      if (error) throw error;
      if (ok !== true) throw new Error('La contraseña actual no es correcta');

      const { data: nuevoHash, error: errHash } = await db.rpc('hash_clave', {
        clave: claveNueva,
      });
      if (errHash) throw errHash;

      const { error: errUpdate } = await db
        .from('usuarios')
        .update({ password_hash: nuevoHash, primer_ingreso: false })
        .eq('ci', String(ci).trim());
      if (errUpdate) throw errUpdate;

      return true;
    },
  };

  window.Auth = Auth;
})();
