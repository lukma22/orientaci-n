import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ authUser: null as null | { id: string }, role: 'user' }));
vi.mock('../auth/session', () => ({ getAuthUser: async () => state.authUser }));
vi.mock('../../db', async (original) => ({
  ...(await original<object>()),
  getUserRepository: () => ({
    findByAuthUserId: async () => ({ role: state.role, id: 'u1', email: 'a@b.ec', fullName: 'Ana' }),
  }),
}));
const { adminRoute } = await import('./admin-route');

describe('acceso a /api/admin', () => {
  const handler = vi.fn(async () => ({ secreto: 1 }));
  const call = () => adminRoute('prueba', handler)(new Request('http://x/api/admin/x'), undefined);
  beforeEach(() => handler.mockClear());

  it('401 sin sesión', async () => {
    state.authUser = null;
    expect((await call()).status).toBe(401);
    expect(handler).not.toHaveBeenCalled();
  });
  it('403 para un participante', async () => {
    Object.assign(state, { authUser: { id: 'x' }, role: 'user' });
    expect((await call()).status).toBe(403);
    expect(handler).not.toHaveBeenCalled();
  });
  it('responde al administrador, sin caché', async () => {
    Object.assign(state, { authUser: { id: 'x' }, role: 'admin' });
    const response = await call();
    expect(await response.json()).toEqual({ secreto: 1 });
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('todas las rutas administrativas están protegidas', () => {
    const root = fileURLToPath(new URL('../../app/api/admin', import.meta.url));
    const routes = readdirSync(root, { recursive: true }).map(String).filter((f) => f.endsWith('route.ts'));
    expect(routes.length).toBeGreaterThan(10);
    for (const route of routes) {
      const source = readFileSync(`${root}/${route}`, 'utf8');
      const exported = source.match(/export (const|async function|function) (GET|POST|PATCH|PUT|DELETE)/g) ?? [];
      const guarded = source.match(/export const (GET|POST|PATCH|PUT|DELETE) = adminRoute/g) ?? [];
      // La ruta anterior al panel usa su propio token (admin-guard.ts).
      if (source.includes('verifyAdminRequest(request)')) continue;
      expect(guarded.length, route).toBe(exported.length);
      expect(guarded.length, route).toBeGreaterThan(0);
    }
  });
});
