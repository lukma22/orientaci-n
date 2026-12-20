import { describe, expect, it } from 'vitest';
import {
  createSessionToken,
  REMEMBER_TTL_SECONDS,
  SESSION_TTL_SECONDS,
  verifySessionToken,
} from './session-token';

const SECRET = 'x'.repeat(48);
const NOW = 1_800_000_000;

describe('session token (JWT HS256)', () => {
  it('caduca a los 2 días sin «Recuérdame»', () => {
    const { token, claims } = createSessionToken({ userId: 'u1', remember: false }, SECRET, NOW);
    expect(claims.exp - claims.iat).toBe(SESSION_TTL_SECONDS);
    expect(verifySessionToken(token, SECRET, NOW + SESSION_TTL_SECONDS - 1)?.sub).toBe('u1');
    expect(verifySessionToken(token, SECRET, NOW + SESSION_TTL_SECONDS)).toBeNull();
  });

  it('dura 30 días con «Recuérdame»', () => {
    const { token } = createSessionToken({ userId: 'u1', remember: true }, SECRET, NOW);
    expect(verifySessionToken(token, SECRET, NOW + SESSION_TTL_SECONDS + 10)?.rem).toBe(true);
    expect(verifySessionToken(token, SECRET, NOW + REMEMBER_TTL_SECONDS)).toBeNull();
  });

  it('rechaza firmas alteradas, otro secreto y alg none', () => {
    const { token } = createSessionToken({ userId: 'u1', remember: false }, SECRET, NOW);
    const [h, p, s] = token.split('.');
    const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(p, 'base64url').toString()), sub: 'admin' })).toString('base64url');
    expect(verifySessionToken(`${h}.${forged}.${s}`, SECRET, NOW)).toBeNull();
    expect(verifySessionToken(token, 'y'.repeat(48), NOW)).toBeNull();
    const none = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    expect(verifySessionToken(`${none}.${p}.`, SECRET, NOW)).toBeNull();
    expect(verifySessionToken('basura', SECRET, NOW)).toBeNull();
  });

  it('exige un secreto largo', () => {
    expect(() => createSessionToken({ userId: 'u1', remember: false }, 'corto')).toThrow();
  });
});

describe('el rol no viaja en el JWT', () => {
  it('las claims solo identifican la sesión: el rol se lee de la base en cada petición', () => {
    const { claims } = createSessionToken({ userId: 'u1', remember: false }, SECRET, NOW);
    expect(Object.keys(claims).sort()).toEqual(['aud', 'exp', 'iat', 'iss', 'rem', 'sid', 'sub']);
  });
});
