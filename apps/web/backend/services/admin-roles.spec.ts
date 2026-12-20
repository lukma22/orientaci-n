import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SupabaseRestError } from '../../db/client/supabase-rest';

const setRole = vi.hoisted(() => vi.fn());
vi.mock('../../db/repositories/admin.repository', () => ({ adminRepository: { setRole } }));
const { changeRole } = await import('./admin.service');

const admin = { role: 'admin' as const, id: '11111111-1111-4111-8111-111111111111', email: 'a@b.ec', fullName: 'Ana' };
const other = '22222222-2222-4222-8222-222222222222';
const dbError = (reason: string) => new SupabaseRestError(400, 'P0001', reason, null);
/** Error con el que se rechaza la promesa (para mirar su clase y su código). */
const failure = (promise: Promise<unknown>) => promise.then(() => { throw new Error('no falló'); }, (e: Error & { code?: string }) => e);

describe('cambio de rol', () => {
  beforeEach(() => { setRole.mockReset(); }); // con llaves: una función devuelta se ejecutaría como limpieza

  it('da el rol con el administrador verificado como autor', async () => {
    setRole.mockResolvedValue({ changed: true, role: 'admin' });
    await expect(changeRole(other, { role: 'admin' }, admin)).resolves.toEqual({ ok: true });
    expect(setRole).toHaveBeenCalledWith(admin.id, other, 'admin');
  });

  it('nadie cambia su propio rol (ni llega a la base)', async () => {
    expect((await failure(changeRole(admin.id, { role: 'user' }, admin))).code).toBe('self_change');
    expect(setRole).not.toHaveBeenCalled();
  });

  it('rechaza roles desconocidos e ids mal formados', async () => {
    expect((await failure(changeRole(other, { role: 'superadmin' }, admin))).name).toBe('ValidationError');
    expect((await failure(changeRole('x', { role: 'admin' }, admin))).name).toBe('NotFoundError');
    expect(setRole).not.toHaveBeenCalled();
  });

  it.each([
    ['last_admin', 'ConflictError'],
    ['no_participant_data', 'ConflictError'],
    ['user_not_found', 'NotFoundError'],
    ['not_admin', 'ForbiddenRequestError'],
  ])('traduce el motivo %s de la base', async (reason, name) => {
    setRole.mockRejectedValue(dbError(reason));
    const got = await failure(changeRole(other, { role: 'user' }, admin));
    expect(got.name).toBe(name);
  });
});
