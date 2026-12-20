import { NextResponse } from 'next/server';
import { requireAdmin } from '../services/auth.service';
import { handleApiError } from './respond';

/**
 * Envuelve un handler de /api/admin/*: comprueba ANTES de nada que la sesión sea
 * de un administrador (401 sin sesión, 403 si es participante), responde JSON sin
 * caché y traduce los errores. Si el handler devuelve una Response, va tal cual.
 */
export function adminRoute<Context = unknown>(
  name: string,
  handler: (request: Request, context: Context) => Promise<unknown>,
) {
  return async (request: Request, context: Context): Promise<Response> => {
    try {
      await requireAdmin();
      const result = await handler(request, context);
      if (result instanceof Response) return result;
      return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
      return handleApiError(error, name);
    }
  };
}

export const queryOf = (request: Request) => Object.fromEntries(new URL(request.url).searchParams);
