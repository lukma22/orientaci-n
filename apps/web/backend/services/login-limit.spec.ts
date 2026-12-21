import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({
  signIn: vi.fn(),
  begin: vi.fn(),
  fail: vi.fn(),
  cancel: vi.fn(),
  success: vi.fn(),
  setCookies: vi.fn(),
}));
vi.mock('../../db/client/supabase-auth', async (original) => ({
  ...(await original<object>()),
  signInWithPassword: m.signIn,
}));
vi.mock('../../db/repositories/login-attempt.repository', () => ({
  loginAttemptRepository: { begin: m.begin, fail: m.fail, cancel: m.cancel, success: m.success },
}));
vi.mock('../auth/session', () => ({ setSessionCookies: m.setCookies, clearSessionCookies: vi.fn(), getAccessToken: vi.fn(), getAuthUser: vi.fn() }));
vi.mock('../../db', async (original) => ({
  ...(await original<object>()),
  getUserRepository: () => ({ findByAuthUserId: async () => ({ role: 'admin', id: 'a1', email: 'ana@x.ec', fullName: 'Ana' }) }),
}));
const { SupabaseAuthError } = await import('../../db/client/supabase-auth');
const { login, LOGIN_LIMITS } = await import('./auth.service');

const body = { email: ' Ana@X.ec ', password: 'secreta123' };
const failure = (promise: Promise<unknown>) => promise.then(() => { throw new Error('no falló'); }, (e: Error) => e);
const wrong = () => new SupabaseAuthError(400, 'invalid_credentials', 'Invalid login credentials');

describe('límite de intentos de inicio de sesión', () => {
  beforeEach(() => { Object.values(m).forEach((f) => f.mockReset()); });

  it('3 intentos y 10 minutos de bloqueo', () => {
    expect(LOGIN_LIMITS).toMatchObject({ max: 3, lockSeconds: 600 });
  });

  it('una contraseña incorrecta dice cuántos intentos quedan (por correo normalizado)', async () => {
    m.begin.mockResolvedValue({ allowed: true, attempt: 1, locked_until: null });
    m.signIn.mockRejectedValue(wrong());
    m.fail.mockResolvedValue({ remaining: 2, locked_until: null });
    const error = await failure(login(body));
    expect(error.name).toBe('UnauthorizedError');
    expect(error.message).toContain('quedan 2 intentos');
    expect(m.begin).toHaveBeenCalledWith('ana@x.ec', LOGIN_LIMITS);
  });

  it('el tercer fallo bloquea y pide esperar', async () => {
    m.begin.mockResolvedValue({ allowed: true, attempt: 3, locked_until: null });
    m.signIn.mockRejectedValue(wrong());
    m.fail.mockResolvedValue({ remaining: 0, locked_until: new Date(Date.now() + 600_000).toISOString() });
    const error = await failure(login(body));
    expect(error.name).toBe('TooManyRequestsError');
    expect(error.message).toContain('10 minutos');
  });

  it('bloqueado: no comprueba la contraseña aunque sea correcta', async () => {
    m.begin.mockResolvedValue({ allowed: false, attempt: 3, locked_until: new Date(Date.now() + 4 * 60_000).toISOString() });
    const error = await failure(login(body));
    expect(error.name).toBe('TooManyRequestsError');
    expect(error.message).toContain('4 minutos');
    expect(m.signIn).not.toHaveBeenCalled();
  });

  it('con la contraseña correcta olvida los fallos e inicia sesión', async () => {
    m.begin.mockResolvedValue({ allowed: true, attempt: 2, locked_until: null });
    m.signIn.mockResolvedValue({ user: { id: 'u1', email: 'ana@x.ec' }, accessToken: 'a', refreshToken: 'r', expiresIn: 3600 });
    await login(body);
    expect(m.success).toHaveBeenCalledWith('ana@x.ec');
    expect(m.fail).not.toHaveBeenCalled();
    expect(m.setCookies).toHaveBeenCalled();
  });

  it('si Supabase no responde, el intento no cuenta', async () => {
    m.begin.mockResolvedValue({ allowed: true, attempt: 1, locked_until: null });
    m.cancel.mockResolvedValue(undefined);
    m.signIn.mockRejectedValue(new TypeError('fetch failed'));
    await failure(login(body));
    expect(m.cancel).toHaveBeenCalledWith('ana@x.ec');
    expect(m.fail).not.toHaveBeenCalled();
  });
});
