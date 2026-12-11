# Control Alumni — Sistema de Registro y Seguimiento de Posgrados

Sistema web de la **Universidad San Gregorio de Portoviejo (USGP)** para registrar y dar
seguimiento a los programas de posgrado, controlando su duración, participaciones y
alertas de culminación.

---

## Estado del proyecto

| Módulo | Archivo | Estado |
|---|---|---|
| Inicio de sesión | `index.html` | ✅ Funcional (demo, sin backend) |
| Dashboard | `dashboard.html` | ✅ Funcional (datos de prueba) |
| Alertas de culminación | `alertas.html` | ✅ Funcional (datos de prueba) |
| Posgrados registrados | `posgrados.html` | ✅ Funcional (datos de prueba) |
| Registrar posgrado | `registrar.html` | ✅ Funcional (datos de prueba) |
| Usuarios | `usuarios.html` | ✅ Funcional (datos de prueba) |
| Mi perfil | `perfil.html` | ✅ Funcional (datos de prueba) |
| Acceso denegado | `denegado.html` | ✅ Funcional |

> **Importante:** hoy la interfaz trabaja con datos de prueba en memoria (`js/shell.js`).
> La conexión real con **Supabase** está pendiente (ver `sql/supabase_setup.sql`).

---

## Estructura del proyecto

```
Sistema Control Alumni/
├── index.html                  # Login (cédula + contraseña)
├── dashboard.html              # Pantalla principal
├── alertas.html                # Alertas de culminación
├── posgrados.html              # Listado de posgrados
├── registrar.html              # Formulario de registro
├── usuarios.html               # CRUD de usuarios y carreras
├── perfil.html                 # Datos de cuenta y cambio de contraseña
├── denegado.html               # Pantalla 403
├── css/
│   └── styles.css              # Estilos compartidos (paleta USGP)
├── js/
│   ├── shell.js                # Plantilla compartida: menú, topbar, datos, lógica
│   ├── config.js               # URL y anon key de Supabase (públicas)
│   └── auth.js                 # Sesión y login por cédula (RPC)
├── assets/
│   ├── img/
│   │   ├── logo-emprendimiento.jpg
│   │   ├── logo-control-alumni.jpg
│   │   └── logo-grow.jpg
│   └── docs/
│       └── Analisis-Funcional-Control-Alumni.docx
├── sql/
│   ├── supabase_setup.sql      # Tablas, vista, funciones y datos iniciales
│   └── supabase_login.sql      # Funciones login_usuario y cambiar_clave
├── README.md
└── .gitignore
```

Cada pantalla es un archivo independiente que carga `css/styles.css` y `js/shell.js`.
No requiere build, bundler ni dependencias de Node.

---

## Cómo ejecutarlo localmente

Abrir `index.html` directamente en el navegador funciona, pero se recomienda un
servidor local para evitar restricciones del navegador:

```powershell
cd "C:\Users\Ing. Rafael Salazar\Documents\.onpenCode\Sistema Control Alumni"
python -m http.server 8080 --bind 127.0.0.1
```

Luego abrir <http://127.0.0.1:8080/index.html>.

---

## Roles del sistema

| Rol | Alcance |
|---|---|
| `administrador` | Acceso total. Solo existe **un** usuario (perfil del desarrollador) |
| `jefe` | Consulta y supervisión de todos los posgrados |
| `coordinador` | Gestión de los posgrados de su carrera |
| `asistente` | Registro y actualización de participaciones |

Reglas de negocio implementadas:

- Inicio de sesión con **cédula de identidad** + contraseña.
- Todo correo debe terminar en **`@sangregorio.edu.ec`**.
- Usuarios nuevos se crean con la clave por defecto **`12345678`**.
- Al primer ingreso se obliga a **cambiar la contraseña**.
- A los **31 días o menos** de la culminación se genera una **alerta**
  (incluye el nombre del coordinador de posgrado).
- El usuario **Administrador es permanente**: no se puede eliminar.

---

## Paleta de marca USGP

| Token | Color |
|---|---|
| Rojo USGP | `#B51E35` |
| Rojo oscuro | `#851519` |
| Rojo profundo | `#6B101B` |
| Rojo suave | `#FBE9EC` |
| Tinta | `#2B2B2B` |
| Gris | `#6F6F6F` |
| Lienzo | `#F6F6F4` |
| Dorado | `#F8B100` |
| Azul | `#001C43` |
| Turquesa | `#00BBB3` |

Tipografía: **Source Sans 3** (Google Fonts) con respaldo en Corbel/Calibri.

---

## Base de datos (Supabase)

El archivo `sql/supabase_setup.sql` crea:

- Tablas: `carreras`, `usuarios`, `posgrados`
- Vista: `alertas_vista` (posgrados que culminan en 0–31 días)
- Funciones: `hash_clave()`, `verifica_clave()`, triggers de `updated_at`
- 6 carreras iniciales y el usuario Administrador

Para aplicarlo: **Supabase → SQL Editor → pegar el script → Run without RLS**.

### Conectar el frontend

1. Ejecuta `sql/supabase_setup.sql` (tablas, vista y datos iniciales).
2. Ejecuta `sql/supabase_login.sql` (funciones `login_usuario` y `cambiar_clave`).
3. En `js/config.js` coloca la **Project URL** y la **anon key**
   (Project Settings → API). Ambas son públicas por diseño.
4. Abre `index.html` y entra con tu cédula y contraseña.

El login llama a la función `login_usuario`, que compara la contraseña contra el
hash dentro de PostgreSQL. El navegador **nunca** recibe `password_hash`.

### ⚠️ Seguridad antes de publicar

El script deja **RLS desactivado** y otorga permisos de lectura/escritura al rol
`anon`; es una configuración **solo para desarrollo**. Antes de exponer el sistema
en internet hay que:

1. Activar RLS en las tres tablas (`alter table ... enable row level security`).
2. Crear políticas por rol.
3. No publicar la **`service_role` key** en el frontend (jamás).

La tabla `usuarios` guarda hashes de contraseña: si el sitio se publica con RLS
desactivado, cualquiera con la `anon key` podría leerlos.

---

## Créditos

Desarrollado por **GROW** — Universidad San Gregorio de Portoviejo.
