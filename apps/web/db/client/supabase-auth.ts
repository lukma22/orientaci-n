import { getEnvConfig } from '../../backend/config/env';
import { DatabaseNotConfiguredError } from '../errors';

// Cliente mínimo de Supabase Auth (GoTrue) usado SOLO desde el servidor.
// El navegador nunca habla con Supabase: pasa por /api/auth/*.

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  /** Segundos hasta que caduca el access token. */
  expiresIn: number;
  user: { id: string; email: string };
}

/** Error de Supabase Auth: status HTTP y código (p. ej. invalid_credentials, email_not_confirmed). */
export class SupabaseAuthError extends Error {
  constructor(readonly status: number, readonly code: string | null, message: string) {
    super(message);
    this.name = 'SupabaseAuthError';
  }
}

type Key = 'public' | 'secret';

async function authFetch<T>(path: string, options: { key: Key; method?: string; body?: unknown; bearer?: string }): Promise<T> {
  const { supabaseUrl, supabaseServiceRoleKey, supabasePublishableKey } = getEnvConfig();
  const apiKey = options.key === 'secret' ? supabaseServiceRoleKey : supabasePublishableKey;
  if (!supabaseUrl || !apiKey) throw new DatabaseNotConfiguredError();

  const headers: Record<string, string> = { apikey: apiKey, 'Content-Type': 'application/json' };
  if (options.bearer) headers.Authorization = `Bearer ${options.bearer}`;
  else if (!apiKey.startsWith('sb_')) headers.Authorization = `Bearer ${apiKey}`; // claves JWT antiguas

  const response = await fetch(`${supabaseUrl.replace(/\/+$/, '')}/auth/v1/${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    cache: 'no-store',
  });
  const text = await response.text();
  const data = text ? JSON.parse(text) : {};
  if (!response.ok) {
    throw new SupabaseAuthError(
      response.status,
      data.error_code ?? data.code ?? data.error ?? null,
      data.msg ?? data.message ?? data.error_description ?? response.statusText,
    );
  }
  return data as T;
}

interface RawSession {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  user: { id: string; email: string };
}
interface RawUser {
  id: string;
  email: string;
}

const toSession = (raw: RawSession): AuthSession => ({
  accessToken: raw.access_token,
  refreshToken: raw.refresh_token,
  expiresIn: raw.expires_in,
  user: { id: raw.user.id, email: raw.user.email },
});

/**
 * Crea la cuenta desde el servidor (API de administración, clave secreta) ya
 * confirmada: no se envía correo de confirmación y se puede iniciar sesión al
 * instante. Si el correo ya tiene cuenta, Supabase responde 422 email_exists.
 */
export async function adminCreateUser(
  email: string,
  password: string,
  metadata: Record<string, unknown>,
): Promise<{ id: string; email: string }> {
  const user = await authFetch<RawUser>('admin/users', {
    key: 'secret',
    method: 'POST',
    body: { email, password, email_confirm: true, user_metadata: metadata },
  });
  return { id: user.id, email: user.email };
}

export async function signInWithPassword(email: string, password: string): Promise<AuthSession> {
  return toSession(
    await authFetch<RawSession>('token?grant_type=password', { key: 'public', method: 'POST', body: { email, password } }),
  );
}

export async function refreshSession(refreshToken: string): Promise<AuthSession> {
  return toSession(
    await authFetch<RawSession>('token?grant_type=refresh_token', {
      key: 'public',
      method: 'POST',
      body: { refresh_token: refreshToken },
    }),
  );
}

/** Usuario del access token, o null si el token no es válido o caducó. */
export async function getUser(accessToken: string): Promise<{ id: string; email: string } | null> {
  try {
    const user = await authFetch<RawUser>('user', { key: 'public', bearer: accessToken });
    return { id: user.id, email: user.email };
  } catch (error) {
    if (error instanceof SupabaseAuthError && (error.status === 401 || error.status === 403)) return null;
    throw error;
  }
}

/** Revoca la sesión en Supabase (cierra también el refresh token). */
export async function signOut(accessToken: string): Promise<void> {
  await authFetch<unknown>('logout', { key: 'public', method: 'POST', bearer: accessToken });
}

/** Borra una cuenta (compensación si falla la creación del perfil). Requiere la clave secreta. */
export async function adminDeleteUser(userId: string): Promise<void> {
  await authFetch<unknown>(`admin/users/${encodeURIComponent(userId)}`, { key: 'secret', method: 'DELETE' });
}
