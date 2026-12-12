import { getEnvConfig } from '../config/env';

export interface AdminAuthResult {
  authorized: boolean;
  reason?: string;
}

/**
 * Guard para rutas administrativas (/api/admin/*).
 * Valida Bearer token (BRUJULA_ADMIN_TOKEN) y queda preparado para Supabase Auth.
 */
export function verifyAdminRequest(request: Request): AdminAuthResult {
  const { adminToken } = getEnvConfig();
  if (!adminToken) {
    return {
      authorized: false,
      reason: 'BRUJULA_ADMIN_TOKEN no está configurado en el servidor.',
    };
  }

  const header = request.headers.get('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token || token !== adminToken) {
    return {
      authorized: false,
      reason: 'No autorizado.',
    };
  }

  return { authorized: true };
}
