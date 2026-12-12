import type { z } from 'zod';
import { ApiError } from '../contracts';

/** Error de la API con su estado HTTP y, si lo hay, su código (p. ej. 'already_completed'). */
export class ApiRequestError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

/**
 * Lee una respuesta de la API y la valida con su contrato.
 * Si el servidor responde con error o con una forma inesperada, lanza ApiRequestError.
 */
export async function readApiResponse<S extends z.ZodType>(
  response: Response,
  schema: S,
  fallbackMessage: string,
): Promise<z.output<S>> {
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const err = ApiError.safeParse(data);
    throw new ApiRequestError(err.success ? err.data.error : fallbackMessage, response.status, err.success ? err.data.code : undefined);
  }
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new ApiRequestError(fallbackMessage, response.status);
  return parsed.data;
}

/** POST con cuerpo JSON (el backend exige application/json como protección CSRF). */
export function postJson(url: string, body: unknown = {}): Promise<Response> {
  return fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify(body),
  });
}
