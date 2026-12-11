/* ============================================================
   Control Alumni — Configuración del cliente Supabase
   ------------------------------------------------------------
   Estas dos llaves son públicas por diseño (van en el navegador).
   La seguridad real la da RLS en la base de datos.
   NUNCA pongas aquí la service_role / sb_secret_...
   ============================================================ */

window.CONTROL_ALUMNI_CONFIG = {
  SUPABASE_URL: 'https://thfiwcevlpdrakipiduz.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRoZml3Y2V2bHBkcmFraXBpZHV6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM5MTQyMDAsImV4cCI6MjEwOTQ5MDIwMH0.euLjrQ-A9F6Dyth8ks3QLtuRaby1XfpO_nszXyN2v-Q',
  SESSION_KEY: 'control_alumni_session',
  CLAVE_DEFECTO: '12345678',
};
