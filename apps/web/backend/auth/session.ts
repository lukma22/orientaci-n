import { cookies, headers } from 'next/headers';
import { getUser, refreshSession, type AuthSession } from '../../db/client/supabase-auth';

// Sesión del participante en cookies httpOnly (el JavaScript del navegador no
// puede leerlas). Solo el servidor conoce los tokens de Supabase Auth.

const ACCESS_COOKIE = 'brujula_at';
const REFRESH_COOKIE = 'brujula_rt';
const REFRESH_MAX_AGE = 60 * 60 * 24 * 30; // 30 días

/**
 * Cookie `Secure` salvo en desarrollo local por http (localhost / 127.0.0.1).
 * Detrás del proxy de Railway llega x-forwarded-proto=https.
 */
async function isSecureRequest(): Promise<boolean> {
  const h = await headers();
  if ((h.get('x-forwarded-proto') ?? '').split(',')[0].trim() === 'https') return true;
  const host = (h.get('host') ?? '').split(':')[0];
  return host !== 'localhost' && host !== '127.0.0.1';
}

export async function setSessionCookies(session: AuthSession): Promise<void> {
  const store = await cookies();
  const secure = await isSecureRequest();
  const base = { httpOnly: true, sameSite: 'lax' as const, secure, path: '/' };
  store.set(ACCESS_COOKIE, session.accessToken, { ...base, maxAge: Math.max(session.expiresIn - 30, 60) });
  store.set(REFRESH_COOKIE, session.refreshToken, { ...base, maxAge: REFRESH_MAX_AGE });
}

export async function clearSessionCookies(): Promise<void> {
  const store = await cookies();
  store.delete(ACCESS_COOKIE);
  store.delete(REFRESH_COOKIE);
}

export async function getAccessToken(): Promise<string | null> {
  return (await cookies()).get(ACCESS_COOKIE)?.value ?? null;
}

/**
 * Usuario de Supabase Auth de la petición actual, o null si no hay sesión.
 * Si el access token caducó y hay refresh token, renueva la sesión y las cookies.
 */
export async function getAuthUser(): Promise<{ id: string; email: string } | null> {
  const store = await cookies();
  const access = store.get(ACCESS_COOKIE)?.value;
  if (access) {
    const user = await getUser(access);
    if (user) return user;
  }
  const refresh = store.get(REFRESH_COOKIE)?.value;
  if (!refresh) return null;
  try {
    const session = await refreshSession(refresh);
    await setSessionCookies(session);
    return session.user;
  } catch {
    await clearSessionCookies();
    return null;
  }
}
