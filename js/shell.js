/* ============================================================
   Control Alumni — shell compartido (topbar + sidebar + datos demo)
   ============================================================ */

const ROLES = {
  administrador: { label: 'Administrador (Desarrollador)', menu: ['dashboard', 'posgrados', 'registrar', 'alertas', 'usuarios', 'perfil'] },
  jefe:          { label: 'Administrador (Jefe Control Alumni)',   menu: ['posgrados', 'registrar', 'alertas', 'usuarios', 'perfil'] },
  coordinador:   { label: 'Coordinador de posgrado',       menu: ['posgrados', 'registrar', 'perfil'] },
  asistente:     { label: 'Asistente Control Alumni',              menu: ['alertas', 'perfil'] },
};

const MENU = {
  dashboard:  { label: 'Inicio',        icon: 'home' },
  posgrados:  { label: 'Posgrados',     icon: 'book' },
  registrar:  { label: 'Registrar',     icon: 'plus' },
  alertas:    { label: 'Alertas',       icon: 'bell' },
  usuarios:   { label: 'Usuarios',      icon: 'users' },
  perfil:     { label: 'Mi perfil',     icon: 'user' },
};

const ICONS = {
  home:   '<path d="M3 11.5 12 4l9 7.5"></path><path d="M5 10v10h14V10"></path>',
  book:   '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z"></path><path d="M4 5.5v16"></path>',
  plus:   '<path d="M12 5v14"></path><path d="M5 12h14"></path>',
  bell:   '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"></path><path d="M10 21a2 2 0 0 0 4 0"></path>',
  users:  '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path>',
  user:   '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><path d="M16 17l5-5-5-5"></path><path d="M21 12H9"></path>',
};

const HOME = { administrador: 'dashboard', jefe: 'posgrados', coordinador: 'posgrados', asistente: 'alertas' };
const ROUTE_FILE = {
  dashboard: 'dashboard.html', alertas: 'alertas.html', posgrados: 'posgrados.html',
  registrar: 'registrar.html', usuarios: 'usuarios.html', perfil: 'perfil.html',
};

const HOY = new Date('2027-12-26');

const PROGRAMAS = [
  { id: 1, nombre: 'Maestría en Educación',      inicio: '2026-01-15', duracion: '2 años',   participantes: 35, culminacion: '2028-01-15', coordinador: 'Carlos Mendoza' },
  { id: 2, nombre: 'Maestría en Derecho',        inicio: '2026-01-20', duracion: '2 años',   participantes: 28, culminacion: '2028-01-20', coordinador: 'Carlos Mendoza' },
  { id: 3, nombre: 'Maestría en Administración',  inicio: '2026-01-25', duracion: '2 años',   participantes: 40, culminacion: '2028-01-25', coordinador: 'María Fernanda López' },
  { id: 4, nombre: 'Especialización en Pedagogía', inicio: '2026-06-01', duracion: '1 año',    participantes: 22, culminacion: '2027-06-01', coordinador: 'Carlos Mendoza' },
  { id: 5, nombre: 'Maestría en Salud Pública',   inicio: '2025-09-10', duracion: '18 meses', participantes: 31, culminacion: '2027-03-10', coordinador: 'Ana Belén Vera' },
];

const SESSION = (function () {
  try { return JSON.parse(localStorage.getItem('control_alumni_session')); } catch (e) { return null; }
})();

const state = {
  role: (SESSION && SESSION.rol) || localStorage.getItem('control_alumni_role') || 'administrador',
  user: SESSION
    ? { nombre: ((SESSION.nombres || '') + ' ' + (SESSION.apellidos || '')).trim(), ci: String(SESSION.ci || '').trim() }
    : { nombre: 'Rafael Salazar', ci: '1312345678' },
  session: SESSION,
};

/* ---------- datos reales de Supabase ---------- */
let USUARIOS = [];
let CARRERAS = [];
let USUARIOS_ESTADO = 'listo'; // 'cargando' | 'listo' | 'error'
let USUARIOS_ERROR = '';

/* Límites de perfiles por rol */
const LIMITES_ROL = {
  administrador: 1,
  jefe: 1,
  asistente: 3,
  coordinador: Infinity,
};

function db() {
  return (window.Auth && window.Auth.db) ? window.Auth.db : null;
}

function traducirError(err) {
  const msg = (err && err.message) ? String(err.message) : 'Error inesperado';
  if (/duplicate key|ya existe/i.test(msg)) return 'Ya existe un registro con esa cédula o correo.';
  if (/violates foreign key/i.test(msg)) return 'No se puede borrar: ese registro está en uso.';
  if (/row-level security/i.test(msg)) return 'La base de datos rechazó la operación (permisos).';
  return msg;
}

function contarRol(rol) {
  return USUARIOS.filter(u => u.rol === rol).length;
}

function rolLleno(rol) {
  const limite = LIMITES_ROL[rol];
  return limite !== undefined && contarRol(rol) >= limite;
}

async function cargarDatosUsuarios() {
  const conexion = db();
  if (!conexion) {
    USUARIOS_ESTADO = 'error';
    USUARIOS_ERROR = 'No hay conexión con Supabase.';
    return;
  }

  USUARIOS_ESTADO = 'cargando';
  USUARIOS_ERROR = '';

  const [resU, resC] = await Promise.all([
    conexion.from('usuarios')
      .select('ci,nombres,apellidos,correo,rol,carrera,primer_ingreso,activo')
      .order('rol', { ascending: true })
      .order('apellidos', { ascending: true }),
    conexion.from('carreras').select('nombre').order('nombre', { ascending: true }),
  ]);

  if (!resU.error) {
    USUARIOS = (resU.data || []).map(u => ({
      ci: String(u.ci).trim(),
      nombres: u.nombres,
      apellidos: u.apellidos,
      correo: u.correo,
      rol: u.rol,
      carrera: u.carrera || '',
      primer_ingreso: u.primer_ingreso === true,
      activo: u.activo !== false,
      permanente: u.rol === 'administrador',
    }));
  } else {
    console.error('[Control Alumni] usuarios:', resU.error);
    USUARIOS_ESTADO = 'error';
    USUARIOS_ERROR = traducirError(resU.error);
  }

  if (!resC.error) {
    CARRERAS = (resC.data || []).map(c => c.nombre);
  } else {
    console.error('[Control Alumni] carreras:', resC.error);
    if (!USUARIOS_ERROR) {
      USUARIOS_ESTADO = 'error';
      USUARIOS_ERROR = traducirError(resC.error);
    }
  }

  if (!USUARIOS_ERROR) USUARIOS_ESTADO = 'listo';
}

/* ---------- Posgrados reales de Supabase ---------- */
let POSGRADOS = [];
let POSGRADOS_ESTADO = 'listo'; // 'cargando' | 'listo' | 'error'
let POSGRADOS_ERROR = '';

/* ---------- Permisos por perfil ---------- */
/* Administrador (Desarrollador): acceso total. */
function esAdministradorDesarrollador() {
  return state.role === 'administrador';
}

/* Administrador (Desarrollador) y Administrador (Jefe Control Alumni): editar posgrado completo. */
function puedeEditarPosgradoCompleto() {
  return state.role === 'administrador' || state.role === 'jefe';
}

/* Desarrollador, Jefe Control Alumni y Coordinador pueden registrar posgrados. */
function puedeRegistrarPosgrado() {
  return state.role === 'administrador' || state.role === 'jefe' || state.role === 'coordinador';
}

/* Solo el Administrador (Desarrollador) puede eliminar posgrados. */
function puedeEliminarPosgrados() {
  return esAdministradorDesarrollador();
}

/* Desarrollador y Jefe Control Alumni pueden registrar y editar usuarios. */
function puedeGestionarUsuarios() {
  return state.role === 'administrador' || state.role === 'jefe';
}

/* Solo el Administrador (Desarrollador) puede eliminar usuarios. */
function puedeEliminarUsuarios() {
  return esAdministradorDesarrollador();
}

async function cargarDatosPosgrados() {
  const conexion = db();
  if (!conexion) {
    POSGRADOS_ESTADO = 'error';
    POSGRADOS_ERROR = 'No hay conexión con Supabase.';
    return;
  }

  POSGRADOS_ESTADO = 'cargando';
  POSGRADOS_ERROR = '';

  let selectCols = 'id,nombre,coordinador_ci,inicio,duracion_meses,participaciones,culminacion,carrera,atendida,atendida_por,atendida_en';
  let resP = await conexion.from('posgrados')
    .select(selectCols)
    .order('inicio', { ascending: false });

  // Fallback si las columnas de "atendida" aún no existen en la BD
  if (resP.error && /column .* does not exist|42703|schema cache|Could not find/i.test(String(resP.error.message || ''))) {
    selectCols = 'id,nombre,coordinador_ci,inicio,duracion_meses,participaciones,culminacion,carrera';
    resP = await conexion.from('posgrados')
      .select(selectCols)
      .order('inicio', { ascending: false });
  }

  const [resU, resC] = await Promise.all([
    conexion.from('usuarios').select('ci,nombres,apellidos'),
    conexion.from('carreras').select('nombre').order('nombre', { ascending: true }),
  ]);

  if (resP.error) {
    console.error('[Control Alumni] posgrados:', resP.error);
    POSGRADOS_ESTADO = 'error';
    POSGRADOS_ERROR = traducirError(resP.error);
    return;
  }

  const personas = new Map();
  (resU.data || []).forEach(u => {
    personas.set(String(u.ci).trim(), (u.nombres + ' ' + u.apellidos).trim());
  });

  POSGRADOS = (resP.data || []).map(p => {
    const ci = p.coordinador_ci ? String(p.coordinador_ci).trim() : '';
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    const dias = p.culminacion
      ? diasEntre(hoy, new Date(p.culminacion + 'T00:00:00'))
      : null;

    return {
      id: p.id,
      nombre: p.nombre,
      coordinador_ci: ci,
      coordinador: personas.get(ci) || '',
      inicio: p.inicio,
      duracion_meses: p.duracion_meses,
      duracion: p.duracion_meses + (p.duracion_meses === 1 ? ' mes' : ' meses'),
      participantes: p.participaciones,
      culminacion: p.culminacion,
      carrera: p.carrera || '',
      atendida: p.atendida === true,
      atendida_por: p.atendida_por ? String(p.atendida_por).trim() : '',
      atendida_por_nombre: '',
      atendida_en: p.atendida_en || '',
      dias_restantes: dias,
      estado: dias === null ? 'activo' : (dias < 0 ? 'finalizado' : (dias <= 31 ? 'alerta' : 'activo')),
    };
  });

  // Resolver nombres de quien atendió
  const nombresPorCi = new Map();
  (resU.data || []).forEach(u => nombresPorCi.set(String(u.ci).trim(), (u.nombres + ' ' + u.apellidos).trim()));
  POSGRADOS.forEach(p => {
    if (p.atendida_por) p.atendida_por_nombre = nombresPorCi.get(p.atendida_por) || p.atendida_por;
  });

  if (!resC.error) {
    CARRERAS = (resC.data || []).map(c => c.nombre);
  }

  POSGRADOS_ESTADO = 'listo';
}

/* ---------- helpers ---------- */
function icon(name) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
}

function iniciales(nombre) {
  return nombre.split(/\s+/).filter(Boolean).slice(0, 2).map(s => s[0]).join('').toUpperCase();
}

function diasEntre(a, b) { return Math.round((b - a) / (1000 * 60 * 60 * 24)); }

function fmtFecha(iso) {
  const d = new Date(iso + 'T00:00:00');
  return d.toLocaleDateString('es-EC', { day: '2-digit', month: 'long', year: 'numeric' });
}

function alertasActivas() {
  return POSGRADOS.filter(p => p.estado === 'alerta' && !p.atendida);
}

function setRole(r) {
  state.role = r;
  localStorage.setItem('control_alumni_role', r);
  const home = HOME[r] || 'dashboard';
  window.location.href = ROUTE_FILE[home];
}

function logout() {
  localStorage.removeItem('control_alumni_role');
  localStorage.removeItem('control_alumni_session');
  window.location.href = 'index.html';
}

/* ---------- Cierre de sesion por inactividad (25 min) ---------- */
const INACTIVITY_LIMIT = 25 * 60 * 1000;
let _inactivityTimer = null;
let _lastActivity = Date.now();

function _logoutPorInactividad() {
  if (localStorage.getItem('control_alumni_session')) {
    try { if (_inactivityTimer) { clearTimeout(_inactivityTimer); _inactivityTimer = null; } } catch (e) {}
    localStorage.removeItem('control_alumni_role');
    localStorage.removeItem('control_alumni_session');
    window.location.href = 'index.html';
  }
}

function resetInactivityTimer() {
  _lastActivity = Date.now();
  if (_inactivityTimer) clearTimeout(_inactivityTimer);
  _inactivityTimer = setTimeout(_logoutPorInactividad, INACTIVITY_LIMIT);
}

function initInactivityWatcher() {
  if (!localStorage.getItem('control_alumni_session')) return;
  const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'click', 'wheel'];
  let throttled = false;
  events.forEach(ev => {
    document.addEventListener(ev, () => {
      if (throttled) return;
      throttled = true;
      setTimeout(() => { throttled = false; }, 1000);
      resetInactivityTimer();
    }, { passive: true });
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      if (Date.now() - _lastActivity > INACTIVITY_LIMIT) {
        _logoutPorInactividad();
      } else {
        resetInactivityTimer();
      }
    }
  });
  resetInactivityTimer();
}

/* ---------- shell ---------- */
function renderShell(activeRoute) {
  const role = ROLES[state.role];
  const topbar = document.getElementById('topbar');
  const sidebar = document.getElementById('sidebar');

  if (topbar) {
    const roleSwitcher = state.session ? '' : `
        <label class="btn-ghost" style="cursor:default;gap:6px;">
          <span style="font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--usgp-soft);">Vista demo</span>
          <select id="roleSelect" style="border:0;background:transparent;font:inherit;font-size:12.5px;font-weight:600;color:var(--usgp-ink);cursor:pointer;outline:0;">
            ${Object.entries(ROLES).map(([k, v]) => `<option value="${k}" ${k === state.role ? 'selected' : ''}>${v.label}</option>`).join('')}
          </select>
        </label>`;

    topbar.innerHTML = `
      <div class="topbar__brand">
        <button class="hamburger" id="hamburger" aria-label="Abrir menú"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"></path></svg></button>
        <img class="topbar__seal" src="assets/img/logo-emprendimiento.jpg" alt="USGP">
        <div class="topbar__name">
          <strong>Control Alumni</strong>
          <span>Departamento de Seguimiento a Graduados de la Universidad San Gregorio de Portoviejo</span>
        </div>
      </div>
      <div class="topbar__right">${roleSwitcher}
        <div class="topbar__user">
          <div class="topbar__avatar">${iniciales(state.user.nombre)}</div>
          <div class="topbar__usermeta">
            <strong>${state.user.nombre}</strong>
            <span>${state.user.ci}</span>
          </div>
          <span class="topbar__role">${role.label}</span>
        </div>
        <button class="btn-ghost btn-logout" id="btnLogout">${icon('logout')} Salir</button>
      </div>
    `;
  }

  if (sidebar) {
    sidebar.innerHTML = `
      <div class="sidebar__group">Menú</div>
      ${role.menu.map(k => `
        <a class="nav-item ${k === activeRoute ? 'active' : ''}" href="${ROUTE_FILE[k]}">
          ${icon(MENU[k].icon)}
          <span>${MENU[k].label}</span>
          ${k === 'alertas' ? `<span class="badge">${alertasActivas().length}</span>` : ''}
        </a>`).join('')}
    `;
  }

  // overlay (ensure exists)
  let overlay = document.getElementById('overlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'overlay';
    overlay.className = 'overlay';
    document.querySelector('.app')?.appendChild(overlay);
  }

  document.getElementById('roleSelect')?.addEventListener('change', e => setRole(e.target.value));
  document.getElementById('btnLogout')?.addEventListener('click', logout);
  const hb = document.getElementById('hamburger');
  const sb = document.getElementById('sidebar');
  const ov = document.getElementById('overlay');
  hb?.addEventListener('click', () => { sb.classList.add('open'); ov.classList.add('show'); });
  ov?.addEventListener('click', () => { sb.classList.remove('open'); ov.classList.remove('show'); });
}

/* ---------- init de página ---------- */
async function initPage(route) {
  if (!ROLES[state.role]) { state.role = 'administrador'; localStorage.setItem('control_alumni_role', state.role); }

  // gating por rol
  if (!ROLES[state.role].menu.includes(route)) {
    window.location.href = ROUTE_FILE[HOME[state.role]];
    return;
  }

  renderShell(route);

  initInactivityWatcher();

  const content = document.getElementById('content');
  if (!content) return;

  if (route === 'dashboard') {
    content.innerHTML = renderDashboardCargando();
    await cargarDatosPosgrados();
    content.innerHTML = renderDashboard();
    bindEvents(route);
    return;
  }

  if (route === 'alertas') {
    content.innerHTML = renderAlertasCargando();
    await cargarDatosPosgrados();
    content.innerHTML = renderAlertas();
    bindEvents(route);
    return;
  }

  if (route === 'posgrados') {
    content.innerHTML = renderPosgradosCargando();
    await cargarDatosPosgrados();
    content.innerHTML = renderPosgrados();
    bindEvents(route);
    return;
  }

  if (route === 'usuarios') {
    content.innerHTML = renderUsuariosCargando();
    await cargarDatosUsuarios();
    content.innerHTML = renderUsuarios();
    bindEvents(route);
    return;
  }

  switch (route) {
    case 'dashboard':  content.innerHTML = renderDashboard(); break;
    case 'alertas':    content.innerHTML = renderAlertas(); break;
    case 'posgrados':  content.innerHTML = renderPosgrados(); break;
    case 'registrar':  content.innerHTML = renderRegistrar(); break;
    case 'perfil':     content.innerHTML = renderPerfil(); break;
    default:           content.innerHTML = renderAlertas();
  }

  bindEvents(route);
}

/* ---------- vistas (devuelven HTML) ---------- */
function renderDashboardCargando() {
  return `
    <div class="page-head">
      <div>
        <h1 class="page-head__title">Hola, ${state.user.nombre.split(' ')[0]}</h1>
        <p class="page-head__sub">Cargando resumen desde Supabase…</p>
      </div>
    </div>
    <div class="card card__pad" style="padding:48px 24px;text-align:center;">
      <div style="font-size:13.5px;color:var(--usgp-muted);">Un momento…</div>
    </div>`;
}

function renderDashboard() {
  const total = POSGRADOS.length;
  const alertas = alertasActivas().slice().sort((a, b) => (a.dias_restantes || 0) - (b.dias_restantes || 0));
  const participantes = POSGRADOS.reduce((s, p) => s + (p.participantes || 0), 0);
  const finalizados = POSGRADOS.filter(p => p.estado === 'finalizado').length;
  const proximas = alertas.slice(0, 3);

  const alertasWidget = proximas.length
    ? proximas.map(p => {
        const dias = p.dias_restantes || 0;
        const chipClass = dias <= 15 ? 'chip--urgent' : 'chip--soon';
        return `
          <a href="alertas.html" style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 14px;border-radius:10px;background:#FAFAF7;border:1px solid var(--usgp-line);text-decoration:none;transition:background .16s ease;">
            <div style="min-width:0;">
              <div style="font-size:13.5px;font-weight:700;color:#1E1E1E;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${p.nombre}</div>
              <div style="font-size:11.5px;color:var(--usgp-muted);margin-top:2px;">${p.coordinador || '—'} · ${p.culminacion ? fmtFecha(p.culminacion) : '—'}</div>
            </div>
            <span class="alert-card__chip ${chipClass}" style="font-size:10px;flex:0 0 auto;">${dias} días</span>
          </a>`;
      }).join('')
    : `<div style="padding:24px 14px;text-align:center;color:var(--usgp-muted);font-size:13px;">No hay alertas vigentes. 🎉</div>`;

  const recientes = POSGRADOS.slice().sort((a, b) => new Date(b.inicio || 0) - new Date(a.inicio || 0)).slice(0, 5);
  const recientesRows = recientes.map(p => {
    const estado = p.estado === 'alerta' ? 'En alerta' : (p.estado === 'finalizado' ? 'Finalizado' : 'Activo');
    const dias = p.dias_restantes || 0;
    const chipClass = p.estado === 'finalizado' ? 'chip--ok' : (dias <= 15 ? 'chip--urgent' : (p.estado === 'alerta' ? 'chip--soon' : 'chip--ok'));
    return `
      <tr>
        <td style="font-weight:600;">${p.nombre}</td>
        <td style="font-size:12.5px;color:var(--usgp-muted);">${p.coordinador || '—'}</td>
        <td>${p.culminacion ? fmtFecha(p.culminacion) : '—'}</td>
        <td style="text-align:center;font-weight:700;">${p.participantes}</td>
        <td><span class="alert-card__chip ${chipClass}" style="font-size:10px;">${estado}</span></td>
      </tr>`;
  }).join('');

  const quickActions = [
    { label: 'Registrar posgrado', href: 'registrar.html', icon: 'plus', primary: true },
    { label: 'Ver alertas', href: 'alertas.html', icon: 'bell' },
    { label: 'Ver posgrados', href: 'posgrados.html', icon: 'book' },
  ];
  if (state.role === 'administrador' || state.role === 'jefe') {
    quickActions.push({ label: 'Usuarios', href: 'usuarios.html', icon: 'users' });
  }

  return `
    <div class="page-head">
      <div>
        <h1 class="page-head__title">Hola, ${state.user.nombre.split(' ')[0]}</h1>
        <p class="page-head__sub">Resumen general del sistema Sistema Control Alumni - USGP · ${ROLES[state.role].label}.</p>
      </div>
      <div class="page-head__actions">
        ${puedeRegistrarPosgrado() ? `<a class="btn" href="registrar.html">${icon('plus')} Registrar posgrado</a>` : ''}
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi">
        <div class="kpi__icon kpi__icon--red">${icon('book')}</div>
        <div>
          <div class="kpi__val">${total}</div>
          <div class="kpi__label">Programas registrados</div>
        </div>
      </div>
      <div class="kpi">
        <div class="kpi__icon kpi__icon--gold">${icon('bell')}</div>
        <div>
          <div class="kpi__val">${alertas.length}</div>
          <div class="kpi__label">Alertas vigentes</div>
        </div>
      </div>
      <div class="kpi">
        <div class="kpi__icon kpi__icon--teal">${icon('users')}</div>
        <div>
          <div class="kpi__val">${participantes}</div>
          <div class="kpi__label">Participantes totales</div>
        </div>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;margin-bottom:22px;">
      <div class="card card__pad">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
          <h3 style="margin:0;font-size:14px;font-weight:700;color:#1E1E1E;">Próximas alertas</h3>
          <a href="alertas.html" style="font-size:12px;font-weight:600;color:var(--usgp-red);">Ver todas →</a>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;">${alertasWidget}</div>
      </div>

      <div class="card card__pad">
        <h3 style="margin:0 0 12px;font-size:14px;font-weight:700;color:#1E1E1E;">Accesos rápidos</h3>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          ${quickActions.map(a => `
            <a href="${a.href}" class="${a.primary ? 'btn' : 'btn btn--ghost'}" style="justify-content:flex-start;padding:0 14px;">
              ${icon(a.icon)} ${a.label}
            </a>`).join('')}
        </div>
        <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--usgp-line);font-size:12px;color:var(--usgp-muted);">
          Programas finalizados: <strong style="color:var(--usgp-ink);">${finalizados}</strong>
        </div>
      </div>
    </div>

    <div class="card" style="overflow:hidden;">
      <div style="display:flex;align-items:center;justify-content:space-between;padding:16px 20px;border-bottom:1px solid var(--usgp-line);">
        <h3 style="margin:0;font-size:14px;font-weight:700;color:#1E1E1E;">Últimos posgrados registrados</h3>
        <a href="posgrados.html" style="font-size:12px;font-weight:600;color:var(--usgp-red);">Ver todos →</a>
      </div>
      <div style="overflow-x:auto;">
        <table style="width:100%;border-collapse:collapse;font-size:13px;">
          <thead>
            <tr style="background:#F6F6F3;">
              <th style="text-align:left;padding:10px 16px;font-size:10.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--usgp-soft);">Programa</th>
              <th style="text-align:left;padding:10px 16px;font-size:10.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--usgp-soft);">Coordinador</th>
              <th style="text-align:left;padding:10px 16px;font-size:10.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--usgp-soft);">Culminación</th>
              <th style="text-align:center;padding:10px 16px;font-size:10.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--usgp-soft);">Participantes</th>
              <th style="text-align:left;padding:10px 16px;font-size:10.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--usgp-soft);">Estado</th>
            </tr>
          </thead>
          <tbody>${recientesRows || '<tr><td colspan="5" style="padding:24px;text-align:center;color:var(--usgp-muted);font-size:13px;">Aún no hay posgrados registrados.</td></tr>'}</tbody>
        </table>
      </div>
    </div>
  `;
}

function renderAlertasCargando() {
  return `
    <div class="page-head">
      <div>
        <h1 class="page-head__title">Alertas</h1>
        <p class="page-head__sub">Cargando alertas desde Supabase…</p>
      </div>
    </div>
    <div class="card card__pad" style="padding:48px 24px;text-align:center;">
      <div style="font-size:13.5px;color:var(--usgp-muted);">Un momento…</div>
    </div>`;
}
function renderAlertas() {
  const q = (window.__alertaQuery || '').toLowerCase().trim();
  const filtro = window.__alertaFiltro || 'todas';
  const orden = window.__alertaOrden || 'fecha';

  let alertas = alertasActivas().map(p => ({ ...p, dias: (p.dias_restantes != null ? p.dias_restantes : 0) }));

  // filtro
  if (filtro === 'urgente') alertas = alertas.filter(a => a.dias <= 15);
  else if (filtro === 'mes') alertas = alertas.filter(a => a.dias > 15 && a.dias <= 31);

  // búsqueda
  if (q) alertas = alertas.filter(a => (a.nombre + ' ' + (a.coordinador || '')).toLowerCase().includes(q));

  // orden
  if (orden === 'fecha') alertas.sort((a, b) => a.dias - b.dias);
  else if (orden === 'participantes') alertas.sort((a, b) => b.participantes - a.participantes);
  else if (orden === 'nombre') alertas.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

  const urgentes = alertasActivas().filter(p => (p.dias_restantes || 0) <= 15).length;
  const esteMes = alertasActivas().length;

  const cards = alertas.length
    ? alertas.map(p => {
        const fin = new Date(p.culminacion + 'T00:00:00');
        const dias = p.dias;
        const chipClass = dias <= 15 ? 'chip--urgent' : 'chip--soon';
        const chipText = dias <= 15 ? 'Urgente' : 'Este mes';
        const total = diasEntre(new Date(p.inicio + 'T00:00:00'), fin);
        const transcurrido = Math.max(0, total - dias);
        const pct = total > 0 ? Math.min(100, Math.round((transcurrido / total) * 100)) : 100;
        return `
          <article class="alert-card">
            <div class="alert-card__head">
              <div style="min-width:0;">
                <h3 class="alert-card__name">${p.nombre}</h3>
                <p style="margin:4px 0 0;font-size:12px;color:var(--usgp-muted);">Coordinador: <strong style="color:var(--usgp-ink);font-weight:600;">${p.coordinador || '—'}</strong></p>
              </div>
              <span class="alert-card__chip ${chipClass}">${chipText} · ${dias} día${dias === 1 ? '' : 's'}</span>
            </div>
            <div class="alert-card__info">
              <div><span>Culminación</span><strong>${fmtFecha(p.culminacion)}</strong></div>
              <div><span>Participantes</span><strong>${p.participantes}</strong></div>
              <div><span>Duración</span><strong>${p.duracion}</strong></div>
            </div>
            <div class="alert-card__bar"><span style="width:${pct}%"></span></div>
            <div class="alert-card__foot" style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;font-size:12px;font-weight:600;color:var(--usgp-ink);">
                  <input type="checkbox" data-check="${p.id}" style="width:16px;height:16px;accent-color:var(--usgp-red);cursor:pointer;">
                  Atendida
                </label>
                <button class="btn btn--ghost" style="height:28px;padding:0 10px;font-size:11.5px;" data-guardar="${p.id}" disabled>Guardar</button>
              </div>
              <span>El programa se encuentra a ${dias} día${dias === 1 ? '' : 's'} de su culminación.</span>
              <button class="btn btn--ghost" style="height:28px;padding:0 10px;font-size:11.5px;" data-detalle="${p.id}">Ver detalle</button>
            </div>
            <div data-msg="${p.id}" style="display:none;margin-top:8px;font-size:12px;color:#8E1526;"></div>
          </article>`;
      }).join('')
    : `<div class="empty" style="grid-column:1/-1;">
        ${icon('bell')}
        <h3>${filtro === 'todos' ? 'Sin alertas por ahora' : 'Sin resultados para este filtro'}</h3>
        <p>${filtro === 'todos' ? 'No hay programas próximos a culminar en los próximos 31 días.' : 'Prueba con otro filtro o búsqueda.'}</p>
      </div>`;

  return `
    <div class="page-head">
      <div>
        <h1 class="page-head__title">Alertas</h1>
        <p class="page-head__sub">Programas de posgrado próximos a culminar.</p>
      </div>
      <div class="page-head__actions">
        <span class="topbar__role" style="background:var(--usgp-red-soft);color:var(--usgp-red);">${alertas.length} programa${alertas.length === 1 ? '' : 's'}</span>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-bottom:18px;">
      <div class="kpi" style="padding:14px 16px;">
        <div class="kpi__icon kpi__icon--red" style="width:38px;height:38px;">${icon('bell')}</div>
        <div><div class="kpi__val" style="font-size:20px;">${alertasActivas().length}</div><div class="kpi__label">Alertas vigentes</div></div>
      </div>
      <div class="kpi" style="padding:14px 16px;">
        <div class="kpi__icon kpi__icon--gold" style="width:38px;height:38px;">${icon('bell')}</div>
        <div><div class="kpi__val" style="font-size:20px;">${urgentes}</div><div class="kpi__label">Urgentes (≤15 días)</div></div>
      </div>
      <div class="kpi" style="padding:14px 16px;">
        <div class="kpi__icon kpi__icon--teal" style="width:38px;height:38px;">${icon('bell')}</div>
        <div><div class="kpi__val" style="font-size:20px;">${esteMes - urgentes}</div><div class="kpi__label">Este mes (16-31 días)</div></div>
      </div>
    </div>

    <div class="card card__pad" style="margin-bottom:16px;">
      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
        <div style="position:relative;flex:1;min-width:200px;">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="position:absolute;left:12px;top:50%;transform:translateY(-50%);width:16px;height:16px;color:var(--usgp-soft);pointer-events:none;">
            <circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.5-3.5"></path>
          </svg>
          <input id="alertaSearch" type="search" placeholder="Buscar por programa o coordinador…" value="${window.__alertaQuery || ''}"
            style="width:100%;height:40px;padding:0 14px 0 36px;border:1px solid var(--usgp-line);border-radius:9px;font-size:13.5px;font-weight:500;outline:0;">
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn ${filtro === 'todas' ? '' : 'btn--ghost'}" style="height:36px;padding:0 12px;font-size:12px;" data-filtro="todas">Todas</button>
          <button class="btn ${filtro === 'urgente' ? '' : 'btn--ghost'}" style="height:36px;padding:0 12px;font-size:12px;" data-filtro="urgente">Urgentes</button>
          <button class="btn ${filtro === 'mes' ? '' : 'btn--ghost'}" style="height:36px;padding:0 12px;font-size:12px;" data-filtro="mes">Este mes</button>
        </div>
        <select id="alertaOrden" style="height:40px;padding:0 12px;border:1px solid var(--usgp-line);border-radius:9px;font-size:13px;font-weight:600;background:#fff;outline:0;">
          <option value="fecha" ${orden === 'fecha' ? 'selected' : ''}>Por fecha</option>
          <option value="participantes" ${orden === 'participantes' ? 'selected' : ''}>Por participantes</option>
          <option value="nombre" ${orden === 'nombre' ? 'selected' : ''}>Por nombre</option>
        </select>
      </div>
    </div>

    <div class="alerts-grid">${cards}</div>

    <!-- Modal detalle -->
    <div class="modal" id="detalleModal">
      <div class="modal__card" style="max-width:480px;">
        <div class="modal__head">
          <h3 id="detalleTitle">Detalle del programa</h3>
          <button class="modal__close" id="detalleClose" aria-label="Cerrar">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"></path></svg>
          </button>
        </div>
        <div class="modal__body" id="detalleBody"></div>
        <div class="modal__foot">
          <button class="btn btn--ghost" id="detalleClose2">Cerrar</button>
          <a class="btn" id="detalleLink" href="posgrados.html">Ver en posgrados</a>
        </div>
      </div>
    </div>
  `;
}

function renderPosgradosCargando() {
  return `
    <div class="page-head">
      <div>
        <h1 class="page-head__title">Posgrados registrados</h1>
        <p class="page-head__sub">Cargando programas desde Supabase…</p>
      </div>
    </div>
    <div class="card card__pad" style="padding:48px 24px;text-align:center;">
      <div style="font-size:13.5px;color:var(--usgp-muted);">Un momento…</div>
    </div>`;
}

function renderPosgrados() {
  if (POSGRADOS_ESTADO === 'error') {
    return `
      <div class="page-head">
        <div>
          <h1 class="page-head__title">Posgrados registrados</h1>
          <p class="page-head__sub">No se pudieron cargar los programas.</p>
        </div>
      </div>
      <div class="card card__pad" style="max-width:640px;">
        <div class="message show message--error" style="margin-bottom:14px;"><span>${POSGRADOS_ERROR}</span></div>
        <p style="font-size:13px;color:var(--usgp-muted);margin:0 0 14px;">Revisa la conexión con Supabase y que la tabla <code>posgrados</code> exista.</p>
        <button class="btn" id="btnReintentarPosgrados">Reintentar</button>
      </div>`;
  }

  const q = (window.__posQuery || '').toLowerCase().trim();
  const filtro = window.__posFiltro || 'todos';
  const puedeBorrar = puedeEliminarPosgrados();
  const puedeEditarTodo = puedeEditarPosgradoCompleto();

  const filtrados = POSGRADOS.filter(p => {
    if (q && !(p.nombre + ' ' + (p.coordinador || '') + ' ' + (p.carrera || '')).toLowerCase().includes(q)) return false;
    if (filtro !== 'todos' && p.estado !== filtro) return false;
    return true;
  });

  const rows = filtrados.map(p => {
    const estadoLabel = p.estado === 'alerta' ? 'En alerta' : (p.estado === 'finalizado' ? 'Finalizado' : 'Activo');
    let chipClass = p.estado === 'alerta' ? 'chip--soon' : 'chip--ok';
    if (p.estado === 'alerta' && p.culminacion) {
      const dias = diasEntre(new Date(), new Date(p.culminacion + 'T00:00:00'));
      if (dias <= 15) chipClass = 'chip--urgent';
    }
    const botonEditar = puedeEditarTodo
      ? `<button class="btn btn--ghost" style="height:30px;padding:0 10px;font-size:12px;margin-right:6px;" data-edit-posgrado="${p.id}">Editar</button>`
      : `<button class="btn btn--ghost" style="height:30px;padding:0 10px;font-size:12px;margin-right:6px;" data-edit-part="${p.id}">Editar participantes</button>`;

    return `
    <tr>
      <td style="font-weight:600;">${p.nombre}${p.carrera ? `<div style="font-size:11.5px;color:var(--usgp-muted);font-weight:500;margin-top:2px;">${p.carrera}</div>` : ''}</td>
      <td style="font-size:12.5px;color:var(--usgp-muted);">${p.coordinador || '—'}</td>
      <td>${p.inicio ? fmtFecha(p.inicio) : '—'}</td>
      <td>${p.duracion}</td>
      <td>${p.culminacion ? fmtFecha(p.culminacion) : '—'}</td>
      <td style="text-align:center;font-weight:700;">${p.participantes}</td>
      <td><span class="alert-card__chip ${chipClass}" style="font-size:10px;">${estadoLabel}</span>${p.atendida ? `<div style="font-size:10.5px;color:#009B94;margin-top:3px;font-weight:600;">✓ Atendida${p.atendida_por_nombre ? ' por ' + p.atendida_por_nombre : ''}</div>` : ''}</td>
      <td style="text-align:right;white-space:nowrap;">
        ${botonEditar}
        ${puedeBorrar ? `<button class="btn btn--ghost" style="height:30px;padding:0 10px;font-size:12px;color:#8E1526;border-color:#F3C9CF;" data-del-posgrado="${p.id}" title="Solo el Administrador (Desarrollador) puede eliminar posgrados">Eliminar</button>` : ''}
      </td>
    </tr>`;
  }).join('');

  const emptyIcon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="width:48px;height:48px;color:var(--usgp-soft);margin:0 auto 10px;"><path d="M4 7.5 12 3l8 4.5-8 4.5-8-4.5Z"></path><path d="m4 12 8 4.5 8-4.5"></path><path d="m4 16.5 8 4.5 8-4.5"></path></svg>`;
  const empty = filtrados.length === 0
    ? (POSGRADOS.length === 0
        ? `<div class="empty" style="margin:16px 0;">${emptyIcon}<h3>Aún no hay posgrados registrados</h3><p>Registra el primer programa para comenzar el seguimiento.</p></div>`
        : `<div class="empty" style="margin:16px 0;">${emptyIcon}<h3>Sin resultados</h3><p>No se encontraron posgrados con ese criterio.</p></div>`)
    : '';

  const totalPart = filtrados.reduce((s, p) => s + p.participantes, 0);

  return `
    <div class="page-head">
      <div>
        <h1 class="page-head__title">Posgrados registrados</h1>
        <p class="page-head__sub">Listado de programas y su estado de culminación.</p>
        ${puedeBorrar ? '<p style="margin:6px 0 0;font-size:11.5px;color:var(--usgp-muted);">Solo tu perfil de Administrador (Desarrollador) puede eliminar posgrados.</p>' : ''}
        ${puedeEditarTodo ? '<p style="margin:4px 0 0;font-size:11.5px;color:var(--usgp-muted);">Tu perfil puede editar los datos completos del posgrado.</p>' : '<p style="margin:4px 0 0;font-size:11.5px;color:var(--usgp-muted);">Tu perfil solo puede actualizar la cantidad de participantes.</p>'}
      </div>
      <div class="page-head__actions">
        ${puedeRegistrarPosgrado() ? `<a class="btn" href="registrar.html">${icon('plus')} Nuevo posgrado</a>` : ''}
      </div>
    </div>

    <div class="card card__pad" style="margin-bottom:16px;">
      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
        <div style="position:relative;flex:1;min-width:220px;">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="position:absolute;left:12px;top:50%;transform:translateY(-50%);width:16px;height:16px;color:var(--usgp-soft);pointer-events:none;">
            <circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.5-3.5"></path>
          </svg>
          <input id="posSearch" type="search" placeholder="Buscar por programa o coordinador…" value="${window.__posQuery || ''}"
            style="width:100%;height:40px;padding:0 14px 0 36px;border:1px solid var(--usgp-line);border-radius:9px;font-size:13.5px;font-weight:500;outline:0;">
        </div>
        <select id="posFiltro" style="height:40px;padding:0 12px;border:1px solid var(--usgp-line);border-radius:9px;font-size:13px;font-weight:600;background:#fff;outline:0;">
          <option value="todos" ${filtro === 'todos' ? 'selected' : ''}>Todos</option>
          <option value="alerta" ${filtro === 'alerta' ? 'selected' : ''}>En alerta</option>
          <option value="activo" ${filtro === 'activo' ? 'selected' : ''}>Activos</option>
          <option value="finalizado" ${filtro === 'finalizado' ? 'selected' : ''}>Finalizados</option>
        </select>
        <span style="font-size:12px;color:var(--usgp-muted);">${filtrados.length} de ${POSGRADOS.length} · ${totalPart} participantes</span>
      </div>
    </div>

    ${empty ? empty : `
    <div class="card" style="overflow:hidden;">
      <div style="overflow-x:auto;">
        <table style="width:100%;border-collapse:collapse;font-size:13px;">
          <thead>
            <tr style="background:#F6F6F3;">
              <th style="text-align:left;padding:12px 16px;font-size:10.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--usgp-soft);">Programa</th>
              <th style="text-align:left;padding:12px 16px;font-size:10.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--usgp-soft);">Coordinador</th>
              <th style="text-align:left;padding:12px 16px;font-size:10.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--usgp-soft);">Inicio</th>
              <th style="text-align:left;padding:12px 16px;font-size:10.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--usgp-soft);">Duración</th>
              <th style="text-align:left;padding:12px 16px;font-size:10.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--usgp-soft);">Culminación</th>
              <th style="text-align:center;padding:12px 16px;font-size:10.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--usgp-soft);">Participantes</th>
              <th style="text-align:left;padding:12px 16px;font-size:10.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--usgp-soft);">Estado</th>
              <th style="padding:12px 16px;"></th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>`}

    <!-- Modal editar participantes (solo coordinadores) -->
    <div class="modal" id="partModal">
      <div class="modal__card" style="max-width:420px;">
        <div class="modal__head">
          <h3>Editar participantes</h3>
          <button class="modal__close" id="partModalClose" aria-label="Cerrar">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"></path></svg>
          </button>
        </div>
        <div class="modal__body">
          <p id="partModalNombre" style="margin:0 0 12px;font-size:14px;font-weight:600;color:var(--usgp-ink);"></p>
          <div id="partModalMsg" class="message" role="alert" aria-live="polite" style="margin-bottom:12px;">
            <span id="partModalMsgText"></span>
          </div>
          <div class="mfield">
            <label for="partInput">Cantidad de participantes</label>
            <input id="partInput" type="number" min="1" required placeholder="35">
          </div>
        </div>
        <div class="modal__foot">
          <button class="btn btn--ghost" id="partModalCancel">Cancelar</button>
          <button class="btn" id="partModalSave">Guardar</button>
        </div>
      </div>
    </div>

    <!-- Modal editar posgrado completo (administrador y jefe) -->
    <div class="modal" id="posModal">
      <div class="modal__card" style="max-width:620px;">
        <div class="modal__head">
          <h3>Editar posgrado</h3>
          <button class="modal__close" id="posModalClose" aria-label="Cerrar">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"></path></svg>
          </button>
        </div>
        <div class="modal__body">
          <p id="posModalNombre" style="margin:0 0 12px;font-size:14px;font-weight:600;color:var(--usgp-ink);"></p>
          <div id="posModalMsg" class="message" role="alert" aria-live="polite" style="margin-bottom:12px;">
            <span id="posModalMsgText"></span>
          </div>
          <div class="mfield">
            <label for="posNombre">Nombre del posgrado</label>
            <input id="posNombre" type="text" required placeholder="Ej. Maestría en Educación">
          </div>
          <div class="mrow">
            <div class="mfield">
              <label for="posInicio">Fecha de inicio</label>
              <input id="posInicio" type="date" required>
            </div>
            <div class="mfield">
              <label for="posDur">Duración</label>
              <select id="posDur" required>
                <option value="12">1 año</option>
                <option value="18">18 meses</option>
                <option value="24">2 años</option>
                <option value="36">3 años</option>
              </select>
            </div>
          </div>
          <div class="mrow">
            <div class="mfield">
              <label for="posPart">Cantidad de participantes</label>
              <input id="posPart" type="number" min="1" required placeholder="35">
            </div>
            <div class="mfield">
              <label for="posCarrera">Carrera</label>
              <select id="posCarrera">
                <option value="">Sin carrera</option>
                ${CARRERAS.map(c => `<option value="${c}">${c}</option>`).join('')}
              </select>
            </div>
          </div>
          <div style="padding:14px 16px;border-radius:10px;background:var(--usgp-red-soft);border:1px solid #F3C9CF;margin-bottom:18px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
            <div>
              <span style="font-size:10.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#8E1526;">Fecha de culminación (calculada)</span>
              <div id="posCulm" style="margin-top:2px;font-size:17px;font-weight:800;color:var(--usgp-red);">—</div>
            </div>
          </div>
        </div>
        <div class="modal__foot">
          <button class="btn btn--ghost" id="posModalCancel">Cancelar</button>
          <button class="btn" id="posModalSave">Guardar</button>
        </div>
      </div>
    </div>
  `;
}

function renderRegistrar() {
  const hoy = new Date().toISOString().slice(0, 10);
  return `
    <div class="page-head">
      <div>
        <h1 class="page-head__title">Registrar posgrado</h1>
        <p class="page-head__sub">Ingresa los datos del programa. La fecha de culminación se calcula automáticamente.</p>
      </div>
      <div class="page-head__actions">
        <a class="btn btn--ghost" href="posgrados.html">${icon('book')} Ver posgrados</a>
      </div>
    </div>

    <div class="card card__pad" style="max-width:680px;">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:18px;padding:12px 14px;background:#F6F6F3;border-radius:10px;border:1px solid var(--usgp-line);">
        <div class="topbar__avatar" style="width:36px;height:36px;font-size:12px;">${iniciales(state.user.nombre)}</div>
        <div>
          <div style="font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--usgp-soft);">Registrado por</div>
          <div style="font-size:13.5px;font-weight:600;color:var(--usgp-ink);">${state.user.nombre} · ${ROLES[state.role].label}</div>
        </div>
      </div>

      <div id="regMsg" class="message" role="alert" aria-live="polite" style="margin-bottom:16px;">
        <span id="regMsgText"></span>
      </div>

      <form id="regForm" novalidate>
        <div class="mfield">
          <label for="rNombre">Nombre del posgrado</label>
          <input id="rNombre" type="text" required placeholder="Ej. Maestría en Educación" autocomplete="off">
          <p class="err" id="errNombre" style="display:none;">El nombre del posgrado es obligatorio.</p>
        </div>

        <div class="mrow">
          <div class="mfield">
            <label for="rInicio">Fecha de inicio</label>
            <input id="rInicio" type="date" required>
            <p class="err" id="errInicio" style="display:none;">Selecciona una fecha de inicio válida.</p>
          </div>
          <div class="mfield">
            <label for="rDuracion">Duración</label>
            <select id="rDuracion" required>
              <option value="">Selecciona…</option>
              <option value="1 año">1 año</option>
              <option value="18 meses">18 meses</option>
              <option value="2 años">2 años</option>
              <option value="3 años">3 años</option>
            </select>
            <p class="err" id="errDuracion" style="display:none;">Selecciona la duración.</p>
          </div>
        </div>

        <div class="mfield">
          <label for="rPart">Cantidad de participantes</label>
          <input id="rPart" type="number" min="1" required placeholder="35">
          <p class="err" id="errPart" style="display:none;">Debe ser al menos 1 participante.</p>
        </div>

        <div style="padding:14px 16px;border-radius:10px;background:var(--usgp-red-soft);border:1px solid #F3C9CF;margin-bottom:18px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
          <div>
            <span style="font-size:10.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#8E1526;">Fecha de culminación (calculada)</span>
            <div id="rCulm" style="margin-top:2px;font-size:17px;font-weight:800;color:var(--usgp-red);">—</div>
          </div>
          <div style="text-align:right;">
            <span style="font-size:10.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#8E1526;">Alerta</span>
            <div id="rAlerta" style="margin-top:2px;font-size:13px;font-weight:600;color:var(--usgp-ink);">—</div>
          </div>
        </div>

        <div style="display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap;">
          <a class="btn btn--ghost" href="posgrados.html">Cancelar</a>
          <button type="submit" class="btn" id="btnRegSubmit">
            <span class="spinner" style="display:none;width:17px;height:17px;border:2px solid rgba(255,255,255,.35);border-top-color:#fff;border-radius:50%;animation:spin .7s linear infinite;"></span>
            <span id="btnRegLabel">${icon('plus')} Registrar programa</span>
          </button>
        </div>
      </form>
    </div>
  `;
}

function renderUsuariosCargando() {
  return `
    <div class="page-head">
      <div>
        <h1 class="page-head__title">Usuarios</h1>
        <p class="page-head__sub">Cargando cuentas desde Supabase…</p>
      </div>
    </div>
    <div class="card card__pad" style="padding:48px 24px;text-align:center;">
      <div style="font-size:13.5px;color:var(--usgp-muted);">Un momento…</div>
    </div>`;
}

function renderUsuarios() {
  if (USUARIOS_ESTADO === 'error') {
    return `
      <div class="page-head">
        <div>
          <h1 class="page-head__title">Usuarios</h1>
          <p class="page-head__sub">No se pudieron cargar las cuentas.</p>
        </div>
      </div>
      <div class="card card__pad" style="max-width:640px;">
        <div class="message show message--error" style="margin-bottom:14px;">
          <span>${USUARIOS_ERROR}</span>
        </div>
        <p style="font-size:13px;color:var(--usgp-muted);margin:0 0 14px;">Revisa que la conexión con Supabase esté configurada en <code>js/config.js</code> y que las tablas existan.</p>
        <button class="btn" id="btnReintentarUsuarios">Reintentar</button>
      </div>`;
  }

  const q = (window.__userQuery || '').toLowerCase().trim();
  const filtrados = USUARIOS.filter(u => {
    if (!q) return true;
    return (u.nombres + ' ' + u.apellidos + ' ' + u.ci + ' ' + u.correo).toLowerCase().includes(q);
  });

  const rows = filtrados.map(u => `
    <tr>
      <td style="font-weight:600;">${u.nombres} ${u.apellidos}</td>
      <td>${u.ci}</td>
      <td style="color:var(--usgp-muted);font-size:12.5px;">${u.correo}</td>
      <td><span class="topbar__role" style="background:${u.rol === 'administrador' ? 'var(--usgp-red-soft)' : '#F2F5F9'};color:${u.rol === 'administrador' ? 'var(--usgp-red)' : '#334A66'};">${(ROLES[u.rol] || { label: u.rol }).label}${u.permanente ? ' · permanente' : ''}</span></td>
      <td style="font-size:12.5px;color:var(--usgp-muted);">${u.rol === 'coordinador' ? u.carrera : '—'}</td>
      <td style="text-align:right;white-space:nowrap;">
        ${u.permanente
          ? '<span style="font-size:11px;color:var(--usgp-soft);font-style:italic;">Cuenta protegida</span>'
          : `${puedeGestionarUsuarios() ? `<button class="btn btn--ghost" style="height:30px;padding:0 10px;font-size:12px;margin-right:6px;" data-edit-user="${u.ci}">Editar</button>` : ''}
             ${puedeEliminarUsuarios() ? `<button class="btn btn--ghost" style="height:30px;padding:0 10px;font-size:12px;color:#8E1526;border-color:#F3C9CF;" data-del-user="${u.ci}">Eliminar</button>` : ''}`}
      </td>
    </tr>`).join('');

  const empty = filtrados.length === 0
    ? `<div class="empty" style="margin:16px 0;"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="width:48px;height:48px;color:var(--usgp-soft);margin:0 auto 10px;"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg><h3>Sin resultados</h3><p>No se encontraron usuarios con ese criterio.</p></div>`
    : '';

  return `
    <div class="page-head">
      <div>
        <h1 class="page-head__title">Usuarios</h1>
        <p class="page-head__sub">Administración de cuentas de coordinadores y asistentes.</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
          <span class="topbar__role">Administrador (Desarrollador): ${contarRol('administrador')}/1</span>
          <span class="topbar__role">Administrador (Jefe Control Alumni): ${contarRol('jefe')}/1</span>
          <span class="topbar__role">Asistentes Control Alumni: ${contarRol('asistente')}/3</span>
          <span class="topbar__role">Coordinadores: ${contarRol('coordinador')}</span>
        </div>
      </div>
      <div class="page-head__actions">
        ${puedeGestionarUsuarios() ? `<button class="btn" id="btnNuevoUsuario">${icon('plus')} Nuevo usuario</button>` : ''}
      </div>
    </div>

    <div class="card card__pad" style="margin-bottom:16px;">
      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
        <div style="position:relative;flex:1;min-width:220px;">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="position:absolute;left:12px;top:50%;transform:translateY(-50%);width:16px;height:16px;color:var(--usgp-soft);pointer-events:none;">
            <circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.5-3.5"></path>
          </svg>
          <input id="userSearch" type="search" placeholder="Buscar por nombre o cédula…" value="${window.__userQuery || ''}"
            style="width:100%;height:40px;padding:0 14px 0 36px;border:1px solid var(--usgp-line);border-radius:9px;font-size:13.5px;font-weight:500;outline:0;">
        </div>
        <span style="font-size:12px;color:var(--usgp-muted);">${filtrados.length} de ${USUARIOS.length}</span>
      </div>
    </div>

    ${empty ? empty : `
    <div class="card" style="overflow:hidden;">
      <div style="overflow-x:auto;">
        <table style="width:100%;border-collapse:collapse;font-size:13px;">
          <thead>
            <tr style="background:#F6F6F3;">
              <th style="text-align:left;padding:12px 16px;font-size:10.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--usgp-soft);">Nombre</th>
              <th style="text-align:left;padding:12px 16px;font-size:10.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--usgp-soft);">Cédula</th>
              <th style="text-align:left;padding:12px 16px;font-size:10.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--usgp-soft);">Correo</th>
              <th style="text-align:left;padding:12px 16px;font-size:10.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--usgp-soft);">Rol</th>
              <th style="text-align:left;padding:12px 16px;font-size:10.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--usgp-soft);">Carrera</th>
              <th style="padding:12px 16px;"></th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>`}

    <!-- Modal crear/editar -->
    <div class="modal" id="userModal">
      <div class="modal__card">
        <div class="modal__head">
          <h3 id="userModalTitle">Nuevo usuario</h3>
          <button class="modal__close" id="userModalClose" aria-label="Cerrar">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"></path></svg>
          </button>
        </div>
        <div class="modal__body">
          <div id="userModalMsg" class="message" role="alert" aria-live="polite" style="margin-bottom:12px;">
            <span id="userModalMsgText"></span>
          </div>
          <form id="userForm" novalidate>
            <div class="mrow">
              <div class="mfield">
                <label for="uNombres">Nombres</label>
                <input id="uNombres" type="text" required placeholder="Ej. María Fernanda">
              </div>
              <div class="mfield">
                <label for="uApellidos">Apellidos</label>
                <input id="uApellidos" type="text" required placeholder="Ej. López">
              </div>
            </div>
            <div class="mrow">
              <div class="mfield">
                <label for="uCedula">Cédula</label>
                <input id="uCedula" type="text" inputmode="numeric" maxlength="10" required placeholder="10 dígitos">
              </div>
              <div class="mfield">
                <label for="uCorreo">Correo institucional</label>
                <input id="uCorreo" type="email" required placeholder="nombre@sangregorio.edu.ec">
                <p class="hint">Debe terminar en @sangregorio.edu.ec</p>
              </div>
            </div>
            <div class="mfield">
              <label for="uRol">Rol</label>
              <select id="uRol" required>
                <option value="">Selecciona…</option>
                <option value="jefe">Administrador (Jefe Control Alumni)</option>
                <option value="asistente">Asistente Control Alumni</option>
                <option value="coordinador">Coordinador de posgrado</option>
              </select>
              <p class="hint">El perfil Administrador (Desarrollador) es único y está protegido. Aquí puedes crear el perfil Jefe Control Alumni, asistentes y coordinadores (límites: 1 jefe, 3 asistentes).</p>
            </div>
            <div class="mfield" id="uCarreraWrap" style="display:none;">
              <label for="uCarrera">Carrera de posgrado</label>
              <div style="display:flex;gap:8px;align-items:center;">
                <select id="uCarrera" style="flex:1;">
                  <option value="">Selecciona…</option>
                  ${CARRERAS.map(c => `<option value="${c}">${c}</option>`).join('')}
                </select>
                <button type="button" class="btn btn--ghost" id="btnDelCarrera" style="height:42px;padding:0 12px;font-size:12px;color:#8E1526;border-color:#F3C9CF;" title="Eliminar carrera seleccionada">Eliminar</button>
              </div>
              <div style="display:flex;gap:8px;margin-top:8px;">
                <input id="uNuevaCarrera" type="text" placeholder="Nueva carrera…"
                  style="flex:1;height:38px;padding:0 12px;border:1px solid var(--usgp-line);border-radius:9px;font-size:13px;font-weight:500;outline:0;">
                <button type="button" class="btn btn--ghost" id="btnAddCarrera" style="height:38px;padding:0 12px;font-size:12px;">+ Añadir</button>
              </div>
              <p class="hint" id="carreraHint">Puedes añadir o eliminar carreras de la lista.</p>
            </div>
            <div class="mrow">
              <div class="mfield">
                <label for="uPass">Contraseña</label>
                <input id="uPass" type="password" minlength="6" autocomplete="new-password" placeholder="Defecto: 12345678">
                <p class="hint">Déjalo vacío para usar la clave por defecto 12345678.</p>
              </div>
              <div class="mfield">
                <label for="uPass2">Confirmar contraseña</label>
                <input id="uPass2" type="password" autocomplete="new-password" placeholder="Repite la contraseña">
              </div>
            </div>
            <p class="hint" style="margin-top:-2px;">El usuario deberá cambiar la contraseña en su primer ingreso.</p>
          </form>
        </div>
        <div class="modal__foot">
          <button class="btn btn--ghost" id="userModalCancel">Cancelar</button>
          <button class="btn" id="userModalSave">Guardar usuario</button>
        </div>
      </div>
    </div>
  `;
}

function renderPerfil() {
  return `
    <div class="page-head">
      <div>
        <h1 class="page-head__title">Mi perfil</h1>
        <p class="page-head__sub">Datos de tu cuenta y cambio de contraseña.</p>
      </div>
    </div>
    <div class="card card__pad" style="max-width:560px;">
      <div style="display:flex;align-items:center;gap:14px;margin-bottom:16px;">
        <div class="topbar__avatar" style="width:56px;height:56px;font-size:20px;">${iniciales(state.user.nombre)}</div>
        <div style="min-width:0;">
          <div style="font-size:17px;font-weight:700;color:#1E1E1E;">${state.user.nombre}</div>
          <div style="font-size:12.5px;color:var(--usgp-muted);margin-top:2px;">CI ${state.user.ci}</div>
          <div style="margin-top:6px;"><span class="topbar__role">${ROLES[state.role].label}</span></div>
        </div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:18px;padding:12px 14px;background:#F6F6F3;border-radius:10px;border:1px solid var(--usgp-line);">
        <div>
          <div style="font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--usgp-soft);">Cuenta</div>
          <div style="font-size:13px;font-weight:600;color:var(--usgp-ink);margin-top:2px;">Activa</div>
        </div>
        <div>
          <div style="font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--usgp-soft);">Acceso</div>
          <div style="font-size:13px;font-weight:600;color:var(--usgp-ink);margin-top:2px;">Sistema Control Alumni - USGP · USGP</div>
        </div>
      </div>
      <div style="height:1px;background:var(--usgp-line);margin:0 0 16px;"></div>
      <h3 style="margin:0 0 12px;font-size:13px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--usgp-soft);">Cambiar contraseña</h3>
      <div id="perfilMsg" class="message" role="alert" aria-live="polite" style="margin-bottom:14px;">
        <span id="perfilMsgText"></span>
      </div>
      <form id="perfilForm" novalidate>
        <div style="margin-bottom:12px;">
          <label for="pActual" style="display:block;margin-bottom:6px;font-size:10.5px;font-weight:700;letter-spacing:.09em;text-transform:uppercase;color:#5A5A57;">Contraseña actual</label>
          <input id="pActual" type="password" required placeholder="••••••••" autocomplete="current-password"
            style="width:100%;height:44px;padding:0 14px;border:1px solid var(--usgp-line);border-radius:9px;font-size:14.5px;font-weight:500;outline:0;">
        </div>
        <div style="margin-bottom:12px;">
          <label for="pNueva" style="display:block;margin-bottom:6px;font-size:10.5px;font-weight:700;letter-spacing:.09em;text-transform:uppercase;color:#5A5A57;">Nueva contraseña</label>
          <div style="position:relative;">
            <input id="pNueva" type="password" required minlength="6" placeholder="Mínimo 6 caracteres" autocomplete="new-password"
              style="width:100%;height:44px;padding:0 44px 0 14px;border:1px solid var(--usgp-line);border-radius:9px;font-size:14.5px;font-weight:500;outline:0;">
            <button type="button" id="toggleNueva" aria-label="Mostrar contraseña"
              style="position:absolute;right:6px;top:4px;width:36px;height:36px;border:0;border-radius:8px;background:transparent;color:var(--usgp-soft);cursor:pointer;display:grid;place-items:center;">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="width:18px;height:18px;">
                <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"></path>
                <circle cx="12" cy="12" r="2.6"></circle>
              </svg>
            </button>
          </div>
          <p style="margin:5px 0 0;font-size:11px;color:var(--usgp-soft);">Usa al menos 6 caracteres.</p>
        </div>
        <div style="margin-bottom:16px;">
          <label for="pConfirm" style="display:block;margin-bottom:6px;font-size:10.5px;font-weight:700;letter-spacing:.09em;text-transform:uppercase;color:#5A5A57;">Confirmar nueva contraseña</label>
          <input id="pConfirm" type="password" required placeholder="Repite la contraseña" autocomplete="new-password"
            style="width:100%;height:44px;padding:0 14px;border:1px solid var(--usgp-line);border-radius:9px;font-size:14.5px;font-weight:500;outline:0;">
        </div>
        <div style="display:flex;justify-content:flex-end;gap:10px;">
          <button type="button" class="btn btn--ghost" id="btnCancelPerfil">Cancelar</button>
          <button type="submit" class="btn" id="btnSavePerfil">Guardar cambios</button>
        </div>
      </form>
    </div>
  `;
}

/* ---------- eventos por página ---------- */
function bindEvents(route) {
  if (route === 'registrar') {
    const form = document.getElementById('regForm');
    const nombre = document.getElementById('rNombre');
    const inicio = document.getElementById('rInicio');
    const dur = document.getElementById('rDuracion');
    const part = document.getElementById('rPart');
    const culm = document.getElementById('rCulm');
    const alerta = document.getElementById('rAlerta');
    const msg = document.getElementById('regMsg');
    const msgText = document.getElementById('regMsgText');
    const btn = document.getElementById('btnRegSubmit');
    const btnLabel = document.getElementById('btnRegLabel');
    const spinner = btn.querySelector('.spinner');

    const errNombre = document.getElementById('errNombre');
    const errInicio = document.getElementById('errInicio');
    const errDuracion = document.getElementById('errDuracion');
    const errPart = document.getElementById('errPart');

    function showErr(el) { if (el) el.style.display = ''; }
    function hideErr(el) { if (el) el.style.display = 'none'; }
    function hideAllErr() { hideErr(errNombre); hideErr(errInicio); hideErr(errDuracion); hideErr(errPart); }

    function calc() {
      if (!inicio || !dur || !culm) return;
      if (!inicio.value || !dur.value) { culm.textContent = '\u2014'; if (alerta) alerta.textContent = '\u2014'; return; }
      const d = new Date(inicio.value + 'T00:00:00');
      const meses = { '1 a\u00f1o': 12, '18 meses': 18, '2 a\u00f1os': 24, '3 a\u00f1os': 36 }[dur.value] || 0;
      d.setMonth(d.getMonth() + meses);
      const iso = d.toISOString().slice(0, 10);
      culm.textContent = fmtFecha(iso);
      const fin = new Date(iso + 'T00:00:00');
      const hoy = HOY;
      const dias = diasEntre(hoy, fin);
      if (alerta) {
        if (dias < 0) alerta.textContent = 'Finalizado';
        else if (dias <= 31) alerta.textContent = 'En ' + dias + ' d\u00edas';
        else alerta.textContent = 'En ' + Math.round(dias / 30) + ' meses';
      }
    }

    inicio?.addEventListener('change', calc);
    dur?.addEventListener('change', calc);
    part?.addEventListener('input', () => { part.value = part.value.replace(/[^0-9]/g, ''); });

    function showMsg(text, type) {
      msgText.textContent = text;
      msg.className = 'message show message--' + (type || 'error');
    }
    function hideMsg() {
      msg.className = 'message';
      msgText.textContent = '';
    }

    form?.addEventListener('submit', async (e) => {
      e.preventDefault();
      hideMsg();
      hideAllErr();
      let ok = true;
      if (!nombre.value.trim()) { showErr(errNombre); ok = false; }
      if (!inicio.value) { showErr(errInicio); ok = false; }
      if (!dur.value) { showErr(errDuracion); ok = false; }
      if (!part.value || parseInt(part.value, 10) < 1) { showErr(errPart); ok = false; }
      if (!ok) { showMsg('Corrige los campos marcados.', 'error'); return; }

      const conexion = db();
      if (!conexion) {
        showMsg('No hay conexión con Supabase.', 'error');
        return;
      }

      const meses = { '1 a\u00f1o': 12, '18 meses': 18, '2 a\u00f1os': 24, '3 a\u00f1os': 36 }[dur.value] || 0;
      const d = new Date(inicio.value + 'T00:00:00');
      d.setMonth(d.getMonth() + meses);
      const culminacion = d.toISOString().slice(0, 10);

      btn.disabled = true;
      spinner.style.display = 'block';
      btnLabel.textContent = 'Registrando…';

      try {
        const { error } = await conexion.from('posgrados').insert({
          nombre: nombre.value.trim(),
          inicio: inicio.value,
          duracion_meses: meses,
          participaciones: parseInt(part.value, 10),
          culminacion,
          coordinador_ci: state.session ? String(state.session.ci).trim() : null,
          carrera: null,
        });
        if (error) throw error;

        showMsg('Posgrado registrado correctamente. Redirigiendo al listado…', 'info');
        form.reset();
        culm.textContent = '—';
        if (alerta) alerta.textContent = '—';

        setTimeout(() => { window.location.href = 'posgrados.html'; }, 900);
      } catch (err) {
        console.error('[Control Alumni] registrar posgrado:', err);
        showMsg(traducirError(err), 'error');
      } finally {
        btn.disabled = false;
        spinner.style.display = 'none';
        btnLabel.innerHTML = icon('plus') + ' Registrar programa';
      }
    });
  }

  if (route === 'perfil') {
    const form = document.getElementById('perfilForm');
    const actual = document.getElementById('pActual');
    const nueva = document.getElementById('pNueva');
    const confirmar = document.getElementById('pConfirm');
    const msg = document.getElementById('perfilMsg');
    const msgText = document.getElementById('perfilMsgText');
    const toggle = document.getElementById('toggleNueva');
    const cancel = document.getElementById('btnCancelPerfil');
    const btn = document.getElementById('btnSavePerfil');
    if (!form) return;
    function showMsg(text, type) { msgText.textContent = text; msg.className = 'message show message--' + (type || 'error'); }
    function hideMsg() { msg.className = 'message'; msgText.textContent = ''; }
    toggle?.addEventListener('click', () => { const v = nueva.type === 'text'; nueva.type = v ? 'password' : 'text'; });
    cancel?.addEventListener('click', () => { form.reset(); hideMsg(); });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      hideMsg();
      if (!actual.value) { showMsg('Ingresa tu contrase\u00f1a actual.', 'error'); actual.focus(); return; }
      if (nueva.value.length < 6) { showMsg('La nueva contrase\u00f1a debe tener al menos 6 caracteres.', 'error'); nueva.focus(); return; }
      if (nueva.value !== confirmar.value) { showMsg('Las contrase\u00f1as no coinciden.', 'error'); confirmar.focus(); return; }
      btn.disabled = true;
      btn.textContent = 'Guardando\u2026';
      setTimeout(() => {
        btn.disabled = false;
        btn.textContent = 'Guardar cambios';
        showMsg('Vista previa: el cambio de contrase\u00f1a se conectar\u00e1 al backend.', 'info');
        form.reset();
      }, 700);
    });
  }

  if (route === 'usuarios') {
    const search = document.getElementById('userSearch');
    const btnNuevo = document.getElementById('btnNuevoUsuario');
    const btnReintentar = document.getElementById('btnReintentarUsuarios');
    const modal = document.getElementById('userModal');
    const modalTitle = document.getElementById('userModalTitle');
    const modalClose = document.getElementById('userModalClose');
    const modalCancel = document.getElementById('userModalCancel');
    const modalMsg = document.getElementById('userModalMsg');
    const modalMsgText = document.getElementById('userModalMsgText');
    const form = document.getElementById('userForm');
    const rolSel = document.getElementById('uRol');
    const carreraWrap = document.getElementById('uCarreraWrap');
    const carreraSel = document.getElementById('uCarrera');

    let editingCi = null;

    function showHint(text, ok) {
      carreraHint.textContent = text;
      carreraHint.style.color = ok ? '#009B94' : '#8E1526';
    }

    function refrescarLista() {
      const content = document.getElementById('content');
      if (content) content.innerHTML = renderUsuarios();
      bindEvents('usuarios');
    }

    function refrescarSelectCarrera(valor) {
      carreraSel.innerHTML = '<option value="">Selecciona…</option>' +
        CARRERAS.map(c => `<option value="${c}">${c}</option>`).join('');
      carreraSel.value = valor || '';
    }

    btnReintentar?.addEventListener('click', async () => {
      const content = document.getElementById('content');
      if (content) content.innerHTML = renderUsuariosCargando();
      await cargarDatosUsuarios();
      if (content) content.innerHTML = renderUsuarios();
      bindEvents('usuarios');
    });

    function openModal(mode, user) {
      editingCi = (mode === 'edit') ? user.ci : null;
      modalTitle.textContent = mode === 'edit' ? 'Editar usuario' : 'Nuevo usuario';
      modalMsg.className = 'message';
      modalMsgText.textContent = '';
      form.reset();

      const cedula = document.getElementById('uCedula');
      const rol = document.getElementById('uRol');
      const pass = document.getElementById('uPass');

      /* Reconstruir opciones de rol respetando límites */
      const etiquetasRol = { jefe: 'Administrador (Jefe Control Alumni)', asistente: 'Asistente Control Alumni', coordinador: 'Coordinador de posgrado' };
      rol.innerHTML = '<option value="">Selecciona…</option>' +
        ['jefe', 'asistente', 'coordinador'].map(r => {
          const lleno = rolLleno(r) && !(mode === 'edit' && user && user.rol === r);
          return `<option value="${r}" ${lleno ? 'disabled' : ''}>${etiquetasRol[r]}${lleno ? ' (límite alcanzado: ' + LIMITES_ROL[r] + ')' : ''}</option>`;
        }).join('');

      const pass2 = document.getElementById('uPass2');

      cedula.disabled = false;
      rol.disabled = false;
      pass.disabled = false;
      pass2.disabled = false;
      pass.value = '';
      pass2.value = '';

      if (mode === 'edit' && user) {
        document.getElementById('uNombres').value = user.nombres;
        document.getElementById('uApellidos').value = user.apellidos;
        cedula.value = user.ci;
        cedula.disabled = true;
        document.getElementById('uCorreo').value = user.correo;
        rol.value = user.rol;
        rol.disabled = true;
        pass.disabled = true;
        pass2.disabled = true;
        carreraSel.value = user.carrera || '';
        carreraWrap.style.display = user.rol === 'coordinador' ? '' : 'none';
      } else {
        carreraWrap.style.display = 'none';
        carreraSel.value = '';
      }
      modal.classList.add('show');
    }

    function closeModal() {
      modal.classList.remove('show');
      editingCi = null;
    }

    rolSel?.addEventListener('change', () => {
      carreraWrap.style.display = rolSel.value === 'coordinador' ? '' : 'none';
      if (rolSel.value !== 'coordinador') carreraSel.value = '';
    });

    const btnAddCarrera = document.getElementById('btnAddCarrera');
    const btnDelCarrera = document.getElementById('btnDelCarrera');
    const nuevaCarreraInput = document.getElementById('uNuevaCarrera');
    const carreraHint = document.getElementById('carreraHint');

    btnAddCarrera?.addEventListener('click', async () => {
      const nombre = (nuevaCarreraInput.value || '').trim();
      if (!nombre) { showHint('Escribe el nombre de la carrera.', false); return; }

      const conexion = db();
      if (!conexion) { showHint('No hay conexión con Supabase.', false); return; }

      btnAddCarrera.disabled = true;
      const { error } = await conexion.from('carreras').insert({ nombre });
      btnAddCarrera.disabled = false;

      if (error) { showHint(traducirError(error), false); return; }

      if (!CARRERAS.includes(nombre)) CARRERAS.push(nombre);
      CARRERAS.sort((a, b) => a.localeCompare(b, 'es'));
      refrescarSelectCarrera(nombre);
      nuevaCarreraInput.value = '';
      showHint('Carrera añadida.', true);
    });

    btnDelCarrera?.addEventListener('click', async () => {
      const val = carreraSel.value;
      if (!val) { showHint('Selecciona una carrera para eliminar.', false); return; }
      if (!confirm('¿Eliminar la carrera "' + val + '" de la lista?')) return;

      const conexion = db();
      if (!conexion) { showHint('No hay conexión con Supabase.', false); return; }

      btnDelCarrera.disabled = true;
      const { error } = await conexion.from('carreras').delete().eq('nombre', val);
      btnDelCarrera.disabled = false;

      if (error) {
        showHint(/foreign key/i.test(String(error.message || ''))
          ? 'No se puede eliminar: hay usuarios o posgrados con esa carrera.'
          : traducirError(error), false);
        return;
      }

      CARRERAS = CARRERAS.filter(c => c !== val);
      refrescarSelectCarrera('');
      showHint('Carrera eliminada.', true);
    });

    btnNuevo?.addEventListener('click', () => openModal('new'));

    modalClose?.addEventListener('click', closeModal);
    modalCancel?.addEventListener('click', closeModal);
    modal?.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

    search?.addEventListener('input', () => {
      window.__userQuery = search.value;
      const content = document.getElementById('content');
      if (content) content.innerHTML = renderUsuarios();
      bindEvents('usuarios');
    });

    document.querySelectorAll('[data-edit-user]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!puedeGestionarUsuarios()) return;
        const ci = btn.getAttribute('data-edit-user');
        const u = USUARIOS.find(x => x.ci === ci);
        if (u && u.rol !== 'administrador') openModal('edit', u);
      });
    });

    document.querySelectorAll('[data-del-user]').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!puedeEliminarUsuarios()) return;
        const ci = btn.getAttribute('data-del-user');
        const u = USUARIOS.find(x => x.ci === ci);
        if (!u || u.rol === 'administrador') return;
        if (!confirm('Eliminar al usuario ' + u.nombres + ' ' + u.apellidos + '?')) return;

        const conexion = db();
        if (!conexion) { alert('No hay conexión con Supabase.'); return; }

        btn.disabled = true;
        const { error } = await conexion.from('usuarios').delete().eq('ci', ci);
        if (error) {
          btn.disabled = false;
          alert(traducirError(error));
          return;
        }

        USUARIOS = USUARIOS.filter(x => x.ci !== ci);
        refrescarLista();
      });
    });

    const modalSave = document.getElementById('userModalSave');
    modalSave?.addEventListener('click', async () => {
      const nombres = document.getElementById('uNombres').value.trim();
      const apellidos = document.getElementById('uApellidos').value.trim();
      const ci = document.getElementById('uCedula').value.trim();
      const correo = document.getElementById('uCorreo').value.trim();
      const rol = document.getElementById('uRol').value;
      const carrera = document.getElementById('uCarrera').value;
      const pass = document.getElementById('uPass').value;
      const pass2 = document.getElementById('uPass2').value;

      function showErr(text) {
        modalMsgText.textContent = text;
        modalMsg.className = 'message show message--error';
      }

      if (!nombres || !apellidos) { showErr('Nombres y apellidos son obligatorios.'); return; }
      if (!/^[0-9]{10}$/.test(ci)) { showErr('La cédula debe tener 10 dígitos.'); return; }
      if (!correo.toLowerCase().endsWith('@sangregorio.edu.ec')) { showErr('El correo debe terminar en @sangregorio.edu.ec.'); return; }
      if (!rol) { showErr('Selecciona un rol.'); return; }
      if (rol === 'coordinador' && !carrera) { showErr('Selecciona la carrera de posgrado.'); return; }

      if (editingCi === null) {
        if (rolLleno(rol)) {
          showErr('Ya se alcanzó el límite de ' + LIMITES_ROL[rol] + ' perfiles para el rol ' + rol + '.');
          return;
        }
        if (pass && pass.length < 6) { showErr('La contraseña debe tener al menos 6 caracteres.'); return; }
        if (pass && pass !== pass2) { showErr('Las contraseñas no coinciden.'); return; }
        if (USUARIOS.some(u => u.ci === ci)) { showErr('Ya existe un usuario con esa cédula.'); return; }
        if (USUARIOS.some(u => u.correo.toLowerCase() === correo.toLowerCase())) { showErr('Ya existe un usuario con ese correo.'); return; }
      }

      const conexion = db();
      if (!conexion) { showErr('No hay conexión con Supabase.'); return; }

      const textoOriginal = modalSave.textContent;
      modalSave.disabled = true;
      modalSave.textContent = 'Guardando…';

      try {
        if (editingCi === null) {
          const { data: hash, error: errHash } = await conexion.rpc('hash_clave', {
            clave: pass || '12345678',
          });
          if (errHash) throw errHash;

          const { error } = await conexion.from('usuarios').insert({
            ci,
            nombres,
            apellidos,
            correo,
            rol,
            carrera: rol === 'coordinador' ? carrera : null,
            password_hash: hash,
            primer_ingreso: true,
            activo: true,
          });
          if (error) throw error;
        } else {
          const { error } = await conexion.from('usuarios')
            .update({
              nombres,
              apellidos,
              correo,
              carrera: rol === 'coordinador' ? carrera : null,
            })
            .eq('ci', editingCi);
          if (error) throw error;
        }

        await cargarDatosUsuarios();
        closeModal();
        refrescarLista();
      } catch (err) {
        console.error('[Control Alumni] guardar usuario:', err);
        showErr(traducirError(err));
      } finally {
        modalSave.disabled = false;
        modalSave.textContent = textoOriginal;
      }
    });
  }

  // Posgrados: búsqueda, filtro, edición de participantes y eliminación (solo admin)
  if (route === 'posgrados') {
    const search = document.getElementById('posSearch');
    const filtro = document.getElementById('posFiltro');

    // Modal participantes
    const partModal = document.getElementById('partModal');
    const partModalClose = document.getElementById('partModalClose');
    const partModalCancel = document.getElementById('partModalCancel');
    const partModalSave = document.getElementById('partModalSave');
    const partModalNombre = document.getElementById('partModalNombre');
    const partModalMsg = document.getElementById('partModalMsg');
    const partModalMsgText = document.getElementById('partModalMsgText');
    const partInput = document.getElementById('partInput');

    // Modal posgrado completo
    const posModal = document.getElementById('posModal');
    const posModalClose = document.getElementById('posModalClose');
    const posModalCancel = document.getElementById('posModalCancel');
    const posModalSave = document.getElementById('posModalSave');
    const posModalNombre = document.getElementById('posModalNombre');
    const posModalMsg = document.getElementById('posModalMsg');
    const posModalMsgText = document.getElementById('posModalMsgText');
    const posNombre = document.getElementById('posNombre');
    const posInicio = document.getElementById('posInicio');
    const posDur = document.getElementById('posDur');
    const posPart = document.getElementById('posPart');
    const posCarrera = document.getElementById('posCarrera');
    const posCulm = document.getElementById('posCulm');
    const btnReintentar = document.getElementById('btnReintentarPosgrados');

    let editingId = null;

    function refrescarLista() {
      const content = document.getElementById('content');
      if (content) content.innerHTML = renderPosgrados();
      bindEvents('posgrados');
    }

    btnReintentar?.addEventListener('click', async () => {
      const content = document.getElementById('content');
      if (content) content.innerHTML = renderPosgradosCargando();
      await cargarDatosPosgrados();
      if (content) content.innerHTML = renderPosgrados();
      bindEvents('posgrados');
    });

    function calcularCulminacion() {
      if (!posInicio.value || !posDur.value) { posCulm.textContent = '—'; return; }
      const meses = parseInt(posDur.value, 10);
      const d = new Date(posInicio.value + 'T00:00:00');
      d.setMonth(d.getMonth() + meses);
      posCulm.textContent = fmtFecha(d.toISOString().slice(0, 10));
    }

    posInicio?.addEventListener('change', calcularCulminacion);
    posDur?.addEventListener('change', calcularCulminacion);

    // Modal participantes
    function openPartModal(id) {
      const p = POSGRADOS.find(x => x.id === id);
      if (!p) return;
      editingId = id;
      partModalNombre.textContent = p.nombre;
      partInput.value = p.participantes;
      partModalMsg.className = 'message';
      partModalMsgText.textContent = '';
      partModal.classList.add('show');
      partInput.focus();
      partInput.select();
    }

    function closePartModal() {
      partModal.classList.remove('show');
      editingId = null;
    }

    partModalClose?.addEventListener('click', closePartModal);
    partModalCancel?.addEventListener('click', closePartModal);
    partModal?.addEventListener('click', (e) => { if (e.target === partModal) closePartModal(); });

    // Modal posgrado completo
    function openPosModal(id) {
      const p = POSGRADOS.find(x => x.id === id);
      if (!p) return;
      editingId = id;
      posModalNombre.textContent = p.nombre;
      posNombre.value = p.nombre;
      posInicio.value = p.inicio || '';
      posDur.value = String(p.duracion_meses || '');
      posPart.value = p.participantes;
      posCarrera.value = p.carrera || '';
      posModalMsg.className = 'message';
      posModalMsgText.textContent = '';
      calcularCulminacion();
      posModal.classList.add('show');
      posNombre.focus();
    }

    function closePosModal() {
      posModal.classList.remove('show');
      editingId = null;
    }

    posModalClose?.addEventListener('click', closePosModal);
    posModalCancel?.addEventListener('click', closePosModal);
    posModal?.addEventListener('click', (e) => { if (e.target === posModal) closePosModal(); });

    search?.addEventListener('input', () => {
      window.__posQuery = search.value;
      refrescarLista();
    });

    filtro?.addEventListener('change', () => {
      window.__posFiltro = filtro.value;
      refrescarLista();
    });

    document.querySelectorAll('[data-edit-part]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = parseInt(btn.getAttribute('data-edit-part'), 10);
        openPartModal(id);
      });
    });

    document.querySelectorAll('[data-edit-posgrado]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = parseInt(btn.getAttribute('data-edit-posgrado'), 10);
        openPosModal(id);
      });
    });

    document.querySelectorAll('[data-del-posgrado]').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!puedeEliminarPosgrados()) return;

        const id = parseInt(btn.getAttribute('data-del-posgrado'), 10);
        const p = POSGRADOS.find(x => x.id === id);
        if (!p) return;
        if (!confirm('¿Eliminar el posgrado "' + p.nombre + '"?\n\nEsta acción no se puede deshacer.')) return;

        const conexion = db();
        if (!conexion) { alert('No hay conexión con Supabase.'); return; }

        btn.disabled = true;
        const { error } = await conexion.from('posgrados').delete().eq('id', id);
        if (error) {
          btn.disabled = false;
          alert(traducirError(error));
          return;
        }

        POSGRADOS = POSGRADOS.filter(x => x.id !== id);
        refrescarLista();
      });
    });

    partModalSave?.addEventListener('click', async () => {
      const val = parseInt(partInput.value, 10);
      if (!val || val < 1) {
        partModalMsgText.textContent = 'Ingresa una cantidad válida (mínimo 1).';
        partModalMsg.className = 'message show message--error';
        return;
      }

      const conexion = db();
      if (!conexion) {
        partModalMsgText.textContent = 'No hay conexión con Supabase.';
        partModalMsg.className = 'message show message--error';
        return;
      }

      partModalSave.disabled = true;
      partModalSave.textContent = 'Guardando…';
      const { error } = await conexion.from('posgrados').update({ participaciones: val }).eq('id', editingId);
      partModalSave.disabled = false;
      partModalSave.textContent = 'Guardar';

      if (error) {
        partModalMsgText.textContent = traducirError(error);
        partModalMsg.className = 'message show message--error';
        return;
      }

      await cargarDatosPosgrados();
      closePartModal();
      refrescarLista();
    });

    posModalSave?.addEventListener('click', async () => {
      const nombre = posNombre.value.trim();
      const inicio = posInicio.value;
      const meses = parseInt(posDur.value, 10);
      const participaciones = parseInt(posPart.value, 10);
      const carrera = posCarrera.value;

      if (!nombre) { posModalMsgText.textContent = 'El nombre es obligatorio.'; posModalMsg.className = 'message show message--error'; return; }
      if (!inicio) { posModalMsgText.textContent = 'La fecha de inicio es obligatoria.'; posModalMsg.className = 'message show message--error'; return; }
      if (!meses) { posModalMsgText.textContent = 'Selecciona la duración.'; posModalMsg.className = 'message show message--error'; return; }
      if (!participaciones || participaciones < 1) { posModalMsgText.textContent = 'La cantidad de participantes debe ser al menos 1.'; posModalMsg.className = 'message show message--error'; return; }

      const d = new Date(inicio + 'T00:00:00');
      d.setMonth(d.getMonth() + meses);
      const culminacion = d.toISOString().slice(0, 10);

      const conexion = db();
      if (!conexion) { posModalMsgText.textContent = 'No hay conexión con Supabase.'; posModalMsg.className = 'message show message--error'; return; }

      posModalSave.disabled = true;
      posModalSave.textContent = 'Guardando…';
      const { error } = await conexion.from('posgrados').update({
        nombre,
        inicio,
        duracion_meses: meses,
        participaciones,
        culminacion,
        carrera: carrera || null,
      }).eq('id', editingId);
      posModalSave.disabled = false;
      posModalSave.textContent = 'Guardar';

      if (error) {
        posModalMsgText.textContent = traducirError(error);
        posModalMsg.className = 'message show message--error';
        return;
      }

      await cargarDatosPosgrados();
      closePosModal();
      refrescarLista();
    });
  }

  // Alertas: búsqueda, filtros, orden, detalle
  if (route === 'alertas') {
    const search = document.getElementById('alertaSearch');
    const orden = document.getElementById('alertaOrden');
    const modal = document.getElementById('detalleModal');
    const modalClose = document.getElementById('detalleClose');
    const modalClose2 = document.getElementById('detalleClose2');
    const modalTitle = document.getElementById('detalleTitle');
    const modalBody = document.getElementById('detalleBody');

    const filterBar = document.querySelector('.card.card__pad');
    if (filterBar && !filterBar.__alertaFilterDelegated) {
      filterBar.__alertaFilterDelegated = true;
      filterBar.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-filtro]');
        if (!btn) return;
        window.__alertaFiltro = btn.getAttribute('data-filtro');
        const content = document.getElementById('content');
        if (content) content.innerHTML = renderAlertas();
        bindEvents('alertas');
      });
    }

    // Habilitar "Guardar" cuando se marca el check "Atendida"
    document.querySelectorAll('[data-check]').forEach(cb => {
      cb.addEventListener('change', () => {
        const id = cb.getAttribute('data-check');
        const btn = document.querySelector('[data-guardar="' + id + '"]');
        if (btn) btn.disabled = !cb.checked;
        const msg = document.querySelector('[data-msg="' + id + '"]');
        if (msg) { msg.style.display = 'none'; msg.textContent = ''; }
      });
    });

    // Guardar alerta atendida (con confirmacion)
    document.querySelectorAll('[data-guardar]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = parseInt(btn.getAttribute('data-guardar'), 10);
        const cb = document.querySelector('[data-check="' + id + '"]');
        if (!cb || !cb.checked) return;

        const p = POSGRADOS.find(x => x.id === id);
        if (!p) return;

        const ok = window.confirm('Marcar esta alerta como atendida?\n\n' + p.nombre + '\n\nSe quitara de la lista de alertas.');
        if (!ok) return;

        const conexion = db();
        const msg = document.querySelector('[data-msg="' + id + '"]');
        if (!conexion) {
          if (msg) { msg.textContent = 'No hay conexion con Supabase.'; msg.style.display = 'block'; }
          return;
        }

        btn.disabled = true;
        btn.textContent = 'Guardando...';
        const { error } = await conexion.from('posgrados').update({
          atendida: true,
          atendida_por: state.session ? String(state.session.ci).trim() : null,
          atendida_en: new Date().toISOString(),
        }).eq('id', id);

        if (error) {
          btn.disabled = false;
          btn.textContent = 'Guardar';
          const m = String(error.message || '');
          if (msg) {
            msg.textContent = /column .* does not exist|42703|schema cache|Could not find/i.test(m)
              ? 'Falta ejecutar el SQL (sql/supabase_alertas_atendidas.sql) en Supabase y recargar el esquema.'
              : traducirError(error);
            msg.style.display = 'block';
          }
          return;
        }

        p.atendida = true;
        p.atendida_por = state.session ? String(state.session.ci).trim() : '';
        p.atendida_por_nombre = state.user ? state.user.nombre : '';
        p.atendida_en = new Date().toISOString();
        const content = document.getElementById('content');
        if (content) content.innerHTML = renderAlertas();
        bindEvents('alertas');
      });
    });

    orden?.addEventListener('change', () => {
      window.__alertaOrden = orden.value;
      const content = document.getElementById('content');
      if (content) content.innerHTML = renderAlertas();
      bindEvents('alertas');
    });

    function openDetalle(id) {
      const p = POSGRADOS.find(x => x.id === id);
      if (!p) return;
      const fin = new Date(p.culminacion + 'T00:00:00');
      const dias = (p.dias_restantes != null ? p.dias_restantes : 0);
      const total = diasEntre(new Date(p.inicio + 'T00:00:00'), fin);
      const transcurrido = Math.max(0, total - dias);
      const pct = total > 0 ? Math.min(100, Math.round((transcurrido / total) * 100)) : 100;
      modalTitle.textContent = p.nombre;
      modalBody.innerHTML = `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:14px;">
          <div style="padding:12px 14px;background:#F6F6F3;border-radius:10px;">
            <div style="font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--usgp-soft);">Coordinador</div>
            <div style="font-size:14px;font-weight:600;color:var(--usgp-ink);margin-top:2px;">${p.coordinador || '—'}</div>
          </div>
          <div style="padding:12px 14px;background:#F6F6F3;border-radius:10px;">
            <div style="font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--usgp-soft);">Participantes</div>
            <div style="font-size:14px;font-weight:600;color:var(--usgp-ink);margin-top:2px;">${p.participantes}</div>
          </div>
          <div style="padding:12px 14px;background:#F6F6F3;border-radius:10px;">
            <div style="font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--usgp-soft);">Fecha de inicio</div>
            <div style="font-size:14px;font-weight:600;color:var(--usgp-ink);margin-top:2px;">${fmtFecha(p.inicio)}</div>
          </div>
          <div style="padding:12px 14px;background:#F6F6F3;border-radius:10px;">
            <div style="font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--usgp-soft);">Duración</div>
            <div style="font-size:14px;font-weight:600;color:var(--usgp-ink);margin-top:2px;">${p.duracion}</div>
          </div>
          <div style="padding:12px 14px;background:var(--usgp-red-soft);border-radius:10px;border:1px solid #F3C9CF;">
            <div style="font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#8E1526;">Culminación</div>
            <div style="font-size:14px;font-weight:700;color:var(--usgp-red);margin-top:2px;">${fmtFecha(p.culminacion)}</div>
          </div>
          <div style="padding:12px 14px;background:var(--usgp-red-soft);border-radius:10px;border:1px solid #F3C9CF;">
            <div style="font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#8E1526;">Días restantes</div>
            <div style="font-size:14px;font-weight:700;color:var(--usgp-red);margin-top:2px;">${dias} día${dias === 1 ? '' : 's'}</div>
          </div>
        </div>
        <div style="height:6px;border-radius:999px;background:#F0F0EC;overflow:hidden;">
          <span style="display:block;height:100%;width:${pct}%;border-radius:999px;background:linear-gradient(90deg,var(--usgp-red),#D94A5F);"></span>
        </div>
        <p style="margin:8px 0 0;font-size:11.5px;color:var(--usgp-soft);text-align:right;">${pct}% del programa transcurrido.</p>
      `;
      modal.classList.add('show');
    }

    function closeDetalle() { modal.classList.remove('show'); }

    modalClose?.addEventListener('click', closeDetalle);
    modalClose2?.addEventListener('click', closeDetalle);
    modal?.addEventListener('click', (e) => { if (e.target === modal) closeDetalle(); });

    const alertsGrid = document.querySelector('.alerts-grid');
    if (alertsGrid && !alertsGrid.__alertaDetalleDelegated) {
      alertsGrid.__detalleDelegated = true;
      alertsGrid.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-detalle]');
        if (!btn) return;
        const id = parseInt(btn.getAttribute('data-detalle'), 10);
        openDetalle(id);
      });
    }
  }
}
