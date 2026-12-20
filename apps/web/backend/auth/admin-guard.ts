import { createHash, timingSafeEqual } from 'node:crypto';
import { getEnvConfig } from '../config/env';

/** Compara en tiempo constante (los resúmenes igualan la longitud de ambos lados). */
function sameSecret(given: string, expected: string): boolean {
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(given), digest(expected));
}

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
  if (!token || !sameSecret(token, adminToken)) {
    return {
      authorized: false,
      reason: 'No autorizado.',
    };
  }

  return { authorized: true };
}
