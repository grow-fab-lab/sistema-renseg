/* ============================================================
   RENSeG — Sesión y autenticación (cédula + contraseña)
   ------------------------------------------------------------
   La validación de la contraseña ocurre en la base de datos
   (función login_usuario). El navegador nunca recibe el hash.
   ============================================================ */

(function () {
  const cfg = window.RENSEG_CONFIG || {};
  const lib = window.supabase || {};

  if (typeof lib.createClient !== 'function') {
    console.error('[RENSeG] No se cargó supabase-js desde el CDN.');
  }

  const db = typeof lib.createClient === 'function'
    ? lib.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

  const Auth = {
    db,

    /* Inicia sesión. Devuelve el usuario o null si las credenciales no coinciden. */
    async login(ci, clave) {
      if (!db) throw new Error('Sin conexión con Supabase');
      const { data, error } = await db.rpc('login_usuario', { p_ci: String(ci).trim(), p_clave: clave });
      if (error) throw error;
      const fila = Array.isArray(data) ? data[0] : data;
      if (!fila) return null;
      const user = {
        ci: String(fila.ci).trim(),
        nombres: fila.nombres,
        apellidos: fila.apellidos,
        correo: fila.correo,
        rol: fila.rol,
        carrera: fila.carrera,
        primer_ingreso: fila.primer_ingreso === true,
      };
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
      if (error) throw error;
      return data === true;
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
      localStorage.removeItem('renseg_role');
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
  };

  window.Auth = Auth;
})();
