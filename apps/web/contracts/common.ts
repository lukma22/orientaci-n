import { z } from 'zod';

// Piezas compartidas por los contratos de la API.
// Cada contrato es la ÚNICA definición de un endpoint: el servidor lo usa para
// validar lo que recibe y el navegador para construir y leer las peticiones.

export const RIASEC_DIMENSIONS = ['R', 'I', 'A', 'S', 'E', 'C'] as const;
export const RiasecDimension = z.enum(RIASEC_DIMENSIONS);

export const ACADEMIC_STAGES = ['Bachillerato', 'Educación superior', 'Reorientación profesional'] as const;
export const AcademicStage = z.enum(ACADEMIC_STAGES, { error: 'Etapa académica inválida.' });

export const Email = z
  .string({ error: 'Correo electrónico inválido.' })
  .trim()
  .toLowerCase()
  .max(254, 'Correo electrónico inválido.')
  .pipe(z.email({ error: 'Correo electrónico inválido.' }));

/** Cuerpo de error de cualquier endpoint. `code` identifica casos que la UI trata aparte. */
export const ApiError = z.object({
  error: z.string(),
  code: z.string().optional(),
});
export type ApiError = z.infer<typeof ApiError>;

/** Primer mensaje legible de un error de validación de Zod. */
export function firstIssueMessage(error: z.ZodError, fallback = 'Solicitud inválida.'): string {
  return error.issues[0]?.message || fallback;
}
