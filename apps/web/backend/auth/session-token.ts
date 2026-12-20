import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

// JWT propio de la sesión (HS256). Lo firma y verifica solo el servidor; marca
// a quién pertenece la sesión y su caducidad ABSOLUTA, que no se alarga al
// renovar los tokens de Supabase: al vencer, hay que volver a iniciar sesión.

/** Sesión normal: 2 días desde el inicio de sesión. */
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 2;
/** Con «Recuérdame»: 30 días desde el inicio de sesión. */
export const REMEMBER_TTL_SECONDS = 60 * 60 * 24 * 30;

const ISSUER = 'brujula';
const AUDIENCE = 'brujula-web';
const MIN_SECRET_LENGTH = 32;

export interface SessionClaims {
  /** Id del usuario en Supabase Auth. */
  sub: string;
  /** Id único de esta sesión. */
  sid: string;
  /** Si el usuario marcó «Recuérdame». */
  rem: boolean;
  iat: number;
  exp: number;
  iss: string;
  aud: string;
}

const b64url = (input: Buffer | string) => Buffer.from(input).toString('base64url');
const sign = (data: string, secret: string) => createHmac('sha256', secret).update(data).digest();
const HEADER = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));

export const nowSeconds = () => Math.floor(Date.now() / 1000);

function assertSecret(secret: string) {
  if (secret.length < MIN_SECRET_LENGTH) {
    throw new Error(`El secreto de sesión debe tener al menos ${MIN_SECRET_LENGTH} caracteres.`);
  }
}

export function createSessionToken(
  input: { userId: string; remember: boolean },
  secret: string,
  now = nowSeconds(),
): { token: string; claims: SessionClaims } {
  assertSecret(secret);
  const claims: SessionClaims = {
    sub: input.userId,
    sid: randomUUID(),
    rem: input.remember,
    iat: now,
    exp: now + (input.remember ? REMEMBER_TTL_SECONDS : SESSION_TTL_SECONDS),
    iss: ISSUER,
    aud: AUDIENCE,
  };
  const body = `${HEADER}.${b64url(JSON.stringify(claims))}`;
  return { token: `${body}.${b64url(sign(body, secret))}`, claims };
}

/**
 * Devuelve las claims si el token es auténtico, del emisor esperado y no ha
 * caducado; si no, null. Solo acepta HS256 (rechaza «alg: none» y otros).
 */
export function verifySessionToken(token: string, secret: string, now = nowSeconds()): SessionClaims | null {
  assertSecret(secret);
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, payload, signature] = parts;
  if (header !== HEADER) return null;

  const expected = sign(`${header}.${payload}`, secret);
  const given = Buffer.from(signature, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

  let claims: Partial<SessionClaims>;
  try {
    claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (
    typeof claims.sub !== 'string' || !claims.sub ||
    typeof claims.sid !== 'string' ||
    typeof claims.rem !== 'boolean' ||
    typeof claims.iat !== 'number' ||
    typeof claims.exp !== 'number' ||
    claims.iss !== ISSUER ||
    claims.aud !== AUDIENCE
  ) {
    return null;
  }
  if (claims.exp <= now || claims.iat > now + 60) return null;
  return claims as SessionClaims;
}
