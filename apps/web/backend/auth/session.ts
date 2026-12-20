import { cookies, headers } from 'next/headers';
import { getSessionSecret } from '../config/env';
import { getUser, refreshSession, type AuthSession } from '../../db/client/supabase-auth';
import { createSessionToken, nowSeconds, verifySessionToken, type SessionClaims } from './session-token';

// Sesión del participante en cookies httpOnly (el JavaScript del navegador no
// puede leerlas). Solo el servidor conoce los tokens.
//
// - brujula_session: JWT propio firmado (HS256). Dice de quién es la sesión y
//   cuándo caduca: 2 días, o 30 con «Recuérdame». Esa caducidad es absoluta.
// - brujula_at / brujula_rt: tokens de Supabase Auth. Nunca viven más que el JWT.

const SESSION_COOKIE = 'brujula_session';
const ACCESS_COOKIE = 'brujula_at';
const REFRESH_COOKIE = 'brujula_rt';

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

async function cookieBase() {
  return { httpOnly: true, sameSite: 'lax' as const, secure: await isSecureRequest(), path: '/' };
}

/** Guarda los tokens de Supabase sin que sobrevivan a la sesión (exp del JWT). */
async function setSupabaseCookies(session: AuthSession, expiresAt: number): Promise<void> {
  const store = await cookies();
  const base = await cookieBase();
  const remaining = Math.max(expiresAt - nowSeconds(), 1);
  store.set(ACCESS_COOKIE, session.accessToken, { ...base, maxAge: Math.min(Math.max(session.expiresIn - 30, 60), remaining) });
  store.set(REFRESH_COOKIE, session.refreshToken, { ...base, maxAge: remaining });
}

/** Abre una sesión nueva: emite el JWT (2 días o 30 con «Recuérdame») y guarda los tokens. */
export async function setSessionCookies(session: AuthSession, options: { remember?: boolean } = {}): Promise<void> {
  const { token, claims } = createSessionToken({ userId: session.user.id, remember: Boolean(options.remember) }, getSessionSecret());
  const store = await cookies();
  store.set(SESSION_COOKIE, token, { ...(await cookieBase()), maxAge: claims.exp - claims.iat });
  await setSupabaseCookies(session, claims.exp);
}

export async function clearSessionCookies(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  store.delete(ACCESS_COOKIE);
  store.delete(REFRESH_COOKIE);
}

/** Claims del JWT de sesión si es válido y no ha caducado; si no, null. */
async function readSessionClaims(): Promise<SessionClaims | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? verifySessionToken(token, getSessionSecret()) : null;
}

export async function getAccessToken(): Promise<string | null> {
  return (await cookies()).get(ACCESS_COOKIE)?.value ?? null;
}

/**
 * Usuario de Supabase Auth de la petición actual, o null si no hay sesión.
 * Primero exige un JWT de sesión válido y vigente; luego comprueba que Supabase
 * siga reconociendo al mismo usuario (renovando sus tokens si hace falta, pero
 * sin alargar la caducidad de la sesión).
 */
export async function getAuthUser(): Promise<{ id: string; email: string } | null> {
  const store = await cookies();
  const claims = await readSessionClaims();
  if (!claims) {
    if (store.has(SESSION_COOKIE) || store.has(ACCESS_COOKIE) || store.has(REFRESH_COOKIE)) await clearSessionCookies();
    return null;
  }

  const access = store.get(ACCESS_COOKIE)?.value;
  if (access) {
    const user = await getUser(access);
    if (user) return user.id === claims.sub ? user : expire();
  }
  const refresh = store.get(REFRESH_COOKIE)?.value;
  if (!refresh) return expire();
  try {
    const session = await refreshSession(refresh);
    if (session.user.id !== claims.sub) return expire();
    await setSupabaseCookies(session, claims.exp);
    return session.user;
  } catch {
    return expire();
  }
}

async function expire(): Promise<null> {
  await clearSessionCookies();
  return null;
}
