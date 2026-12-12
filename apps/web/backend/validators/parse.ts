import type { z } from 'zod';
import { firstIssueMessage } from '../../contracts';
import { ValidationError } from '../errors/app-errors';

/**
 * Valida datos externos (cuerpo, query) con un contrato de Zod.
 * Devuelve el valor normalizado o lanza ValidationError con un mensaje legible.
 */
export function parseInput<S extends z.ZodType>(schema: S, data: unknown): z.output<S> {
  const result = schema.safeParse(data);
  if (!result.success) throw new ValidationError(firstIssueMessage(result.error));
  return result.data;
}
