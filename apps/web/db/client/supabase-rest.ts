import { getEnvConfig } from '../../backend/config/env';
import { DatabaseNotConfiguredError } from '../errors';

/**
 * Error devuelto por la Data API (PostgREST) de Supabase.
 * `code` es el código SQLSTATE de PostgreSQL cuando existe (p. ej. 23505).
 */
export class SupabaseRestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | null,
    message: string,
    readonly details: string | null,
  ) {
    super(message);
    this.name = 'SupabaseRestError';
  }

  /** true si es una violación de unicidad sobre la restricción indicada. */
  isUniqueViolation(constraint?: string): boolean {
    if (this.code !== '23505') return false;
    return !constraint || `${this.message} ${this.details ?? ''}`.includes(constraint);
  }
}

/**
 * Cliente HTTP ligero para PostgREST de Supabase.
 * Centraliza autenticación con service role y manejo de errores de red/API.
 */
export async function supabaseRest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
    prefer?: string;
  } = {}
): Promise<T> {
  const { supabaseUrl, supabaseServiceRoleKey } = getEnvConfig();
  if (!supabaseUrl || !supabaseServiceRoleKey) throw new DatabaseNotConfiguredError();

  const baseUrl = supabaseUrl.replace(/\/+$/, '');
  const response = await fetch(`${baseUrl}/rest/v1/${path}`, {
    method: options.method ?? 'GET',
    headers: {
      apikey: supabaseServiceRoleKey,
      // Las claves nuevas (sb_secret_…) no son JWT: basta con el header apikey.
      // La service_role antigua sí es un JWT y se envía también como Bearer.
      ...(supabaseServiceRoleKey.startsWith('sb_')
        ? {}
        : { Authorization: `Bearer ${supabaseServiceRoleKey}` }),
      'Content-Type': 'application/json',
      ...(options.prefer ? { Prefer: options.prefer } : {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    cache: 'no-store',
  });

  if (!response.ok) {
    const raw = await response.text().catch(() => '');
    let parsed: { code?: string; message?: string; details?: string } = {};
    try {
      parsed = JSON.parse(raw);
    } catch {
      // Respuesta no JSON: se conserva el texto tal cual.
    }
    throw new SupabaseRestError(
      response.status,
      parsed.code ?? null,
      parsed.message || raw || response.statusText,
      parsed.details ?? null,
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

/** Llama a una función SQL expuesta por la Data API (POST /rest/v1/rpc/<name>). */
export function supabaseRpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  return supabaseRest<T>(`rpc/${name}`, { method: 'POST', body: args });
}
