export interface EnvConfig {
  supabaseUrl: string | null;
  /** Clave secreta de servidor (sb_secret_… o service_role). Nunca llega al navegador. */
  supabaseServiceRoleKey: string | null;
  /** Clave pública (sb_publishable_… o anon). Se usa solo desde el servidor para Auth. */
  supabasePublishableKey: string | null;
  adminToken: string | null;
  smtpHost: string | null;
  smtpPort: number;
  smtpUser: string | null;
  smtpPass: string | null;
  mailFrom: string | null;
}

const read = (...names: string[]) => {
  for (const name of names) {
    const value = process.env[name]?.trim();
    if (value) return value;
  }
  return null;
};

export function getEnvConfig(): EnvConfig {
  return {
    supabaseUrl: read('SUPABASE_URL'),
    supabaseServiceRoleKey: read('SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY'),
    supabasePublishableKey: read('SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_ANON_KEY'),
    adminToken: read('BRUJULA_ADMIN_TOKEN'),
    smtpHost: read('SMTP_HOST'),
    smtpPort: Number(process.env.SMTP_PORT || '587'),
    smtpUser: read('SMTP_USER'),
    smtpPass: read('SMTP_PASS'),
    mailFrom: read('MAIL_FROM'),
  };
}

/** Envío de correo disponible (servidor, usuario, contraseña y remitente). */
export function isMailConfigured(): boolean {
  const { smtpHost, smtpUser, smtpPass, mailFrom } = getEnvConfig();
  return Boolean(smtpHost && smtpUser && smtpPass && mailFrom);
}

/** Base de datos y Auth disponibles (las dos claves y la URL). */
export function isSupabaseConfigured(): boolean {
  const { supabaseUrl, supabaseServiceRoleKey, supabasePublishableKey } = getEnvConfig();
  return Boolean(supabaseUrl && supabaseServiceRoleKey && supabasePublishableKey);
}
