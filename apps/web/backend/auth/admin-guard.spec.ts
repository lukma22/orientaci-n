import { afterEach, describe, expect, it } from 'vitest';
import { verifyAdminRequest } from './admin-guard';

const call = (authorization?: string) =>
  verifyAdminRequest(new Request('http://x/api/admin/assessments', { headers: authorization ? { authorization } : {} }));

describe('token de la API administrativa anterior', () => {
  afterEach(() => { delete process.env.BRUJULA_ADMIN_TOKEN; });

  it('sin token configurado no autoriza a nadie', () => {
    expect(call('Bearer algo').authorized).toBe(false);
  });
  it('solo acepta el token exacto', () => {
    process.env.BRUJULA_ADMIN_TOKEN = 'token-secreto-de-prueba';
    expect(call('Bearer token-secreto-de-prueba').authorized).toBe(true);
    expect(call('Bearer token-secreto-de-prueb').authorized).toBe(false);
    expect(call('Bearer token-secreto-de-prueba-x').authorized).toBe(false);
    expect(call('token-secreto-de-prueba').authorized).toBe(false);
    expect(call().authorized).toBe(false);
  });
});
