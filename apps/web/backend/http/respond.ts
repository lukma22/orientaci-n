import { NextResponse } from 'next/server';
import type { ApiError } from '../../contracts';
import { DatabaseNotConfiguredError } from '../../db';
import { SupabaseRestError } from '../../db/client/supabase-rest';
import {
  ConflictError,
  ForbiddenRequestError,
  MailUnavailableError,
  NotFoundError,
  QuestionnaireUnavailableError,
  TooManyRequestsError,
  UnauthorizedError,
  ValidationError,
} from '../errors/app-errors';

/** Respuesta JSON de error con el contrato ApiError. */
export function errorResponse(status: number, error: string, code?: string) {
  return NextResponse.json<ApiError>(code ? { error, code } : { error }, { status });
}

/**
 * Traduce cualquier error a una respuesta HTTP. Los errores no previstos se
 * registran en el servidor y el navegador solo recibe un mensaje genérico.
 */
export function handleApiError(error: unknown, context: string) {
  if (error instanceof ValidationError) return errorResponse(400, error.message);
  if (error instanceof UnauthorizedError) return errorResponse(401, error.message, error.code);
  if (error instanceof ForbiddenRequestError) return errorResponse(error.status, error.message);
  if (error instanceof NotFoundError) return errorResponse(404, error.message);
  if (error instanceof ConflictError) return errorResponse(409, error.message, error.code);
  if (error instanceof TooManyRequestsError) return errorResponse(429, error.message);
  if (error instanceof MailUnavailableError) return errorResponse(503, error.message);
  if (error instanceof QuestionnaireUnavailableError || error instanceof DatabaseNotConfiguredError) {
    console.error(`${context}: ${error.message}`);
    return errorResponse(503, 'El servicio no está disponible en este momento.');
  }
  if (error instanceof SupabaseRestError && (error.code === 'PGRST205' || error.code === 'PGRST202')) {
    // Tabla o función inexistente: faltan migraciones (node scripts/db-migrate.mjs).
    console.error(`${context}: la base de datos no tiene el esquema esperado (¿faltan migraciones?): ${error.message}`);
    return errorResponse(503, 'El servicio no está disponible en este momento.');
  }
  console.error(context, error);
  return errorResponse(500, 'Error interno. Inténtalo de nuevo en unos minutos.');
}
