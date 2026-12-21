import { createHmac } from 'node:crypto';

export interface EnvConfig {
  supabaseUrl: string | null;
  /** Clave secreta de servidor (sb_secret_… o service_role). Nunca llega al navegador. */
  supabaseServiceRoleKey: string | null;
  /** Clave pública (sb_publishable_… o anon). Se usa solo desde el servidor para Auth. */
  supabasePublishableKey: string | null;
  adminToken: string | null;
  /** Secreto para firmar el JWT de sesión (mínimo 32 caracteres). */
  sessionJwtSecret: string | null;
  smtpHost: string | null;
  smtpPort: number;
  smtpUser: string | null;
  smtpPass: string | null;
  mailFrom: string | null;
  /** Clave de la API de Brevo. Si está, el correo sale por HTTPS (Railway bloquea SMTP en planes sin Pro). */
  brevoApiKey: string | null;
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
    sessionJwtSecret: read('SESSION_JWT_SECRET'),
    smtpHost: read('SMTP_HOST'),
    smtpPort: Number(process.env.SMTP_PORT || '587'),
    smtpUser: read('SMTP_USER'),
    smtpPass: read('SMTP_PASS'),
    mailFrom: read('MAIL_FROM'),
    brevoApiKey: read('BREVO_API_KEY'),
  };
}

/** Envío de correo disponible: remitente y, además, la API de Brevo o los datos SMTP completos. */
export function isMailConfigured(): boolean {
  const { smtpHost, smtpUser, smtpPass, mailFrom, brevoApiKey } = getEnvConfig();
  return Boolean(mailFrom && (brevoApiKey || (smtpHost && smtpUser && smtpPass)));
}

/** Base de datos y Auth disponibles (las dos claves y la URL). */
export function isSupabaseConfigured(): boolean {
  const { supabaseUrl, supabaseServiceRoleKey, supabasePublishableKey } = getEnvConfig();
  return Boolean(supabaseUrl && supabaseServiceRoleKey && supabasePublishableKey);
}

/**
 * Secreto con el que se firma el JWT de sesión. Usa SESSION_JWT_SECRET; si no
 * está, deriva uno de la clave secreta de Supabase (que nunca sale del
 * servidor) para que la app funcione sin configuración extra.
 */
export function getSessionSecret(): string {
  const { sessionJwtSecret, supabaseServiceRoleKey } = getEnvConfig();
  if (sessionJwtSecret) {
    if (sessionJwtSecret.length < 32) throw new Error('SESSION_JWT_SECRET debe tener al menos 32 caracteres.');
    return sessionJwtSecret;
  }
  if (supabaseServiceRoleKey) {
    return createHmac('sha256', supabaseServiceRoleKey).update('brujula-session-jwt-v1').digest('base64url');
  }
  throw new Error('Configura SESSION_JWT_SECRET para firmar las sesiones.');
}
