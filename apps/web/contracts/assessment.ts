import { z } from 'zod';
import { CareerRecommendation } from './career';
import { RiasecDimension } from './common';

// -----------------------------------------------------------------------------
// POST /api/assessments — requiere sesión; los datos del participante salen de su perfil
// -----------------------------------------------------------------------------

const MAX_TIMING_MS = 30 * 24 * 60 * 60_000;

export const SubmitAssessmentRequest = z.object({
  /** Respuestas por clave de pregunta (riasec_01 → "4"). Se comprueban luego contra la base. */
  answers: z
    .record(z.string().max(40), z.union([z.string().max(10), z.number()]), { error: 'Respuestas inválidas.' })
    .refine((a) => Object.keys(a).length <= 200, 'Respuestas inválidas.'),
  /**
   * Cuándo se respondió y se cambió por última vez cada pregunta, en milisegundos
   * antes del envío. Solo alimenta estadísticas: si llega mal, se ignora.
   */
  timings: z
    .record(z.string().max(40), z.tuple([z.number().int().min(0).max(MAX_TIMING_MS), z.number().int().min(0).max(MAX_TIMING_MS)]))
    .optional()
    .catch(undefined),
});
export type SubmitAssessmentRequest = z.infer<typeof SubmitAssessmentRequest>;

const Score = z.number().int().min(0).max(100);

/** Perfil RIASEC calculado por el servidor (misma forma que TestResults de @brujula/core). */
export const RiasecProfile = z.object({
  riasec: z.object({ R: Score, I: Score, A: Score, S: Score, E: Score, C: Score }),
  ranked: z.array(z.tuple([RiasecDimension, Score])).length(6),
  code: z.string().regex(/^[RIASEC]{3}$/),
  catalogKey: z.string(),
  hasTopTie: z.boolean(),
  employability: z.record(z.string(), z.number()),
  context: z.record(z.string(), z.string()),
  employabilityAverage: z.number(),
});
export type RiasecProfile = z.infer<typeof RiasecProfile>;

/** Test guardado de un participante. */
export const AssessmentResult = z.object({
  assessmentId: z.string().min(1),
  profile: RiasecProfile,
  /** Slugs de las carreras recomendadas, de mayor a menor afinidad. */
  recommendedCareers: z.array(z.string()),
  /** Detalle de esas carreras (familia, afinidad, oferta e ingresos de referencia). */
  careers: z.array(CareerRecommendation).default([]),
  completedAt: z.string(),
});
export type AssessmentResult = z.infer<typeof AssessmentResult>;

export const SubmitAssessmentResponse = AssessmentResult.extend({ mailSent: z.boolean() });
export type SubmitAssessmentResponse = z.infer<typeof SubmitAssessmentResponse>;

// -----------------------------------------------------------------------------
// GET /api/assessments/me — el test del participante con sesión (null si no lo hizo)
// -----------------------------------------------------------------------------

export const MyAssessmentResponse = z.object({ assessment: AssessmentResult.nullable() });
export type MyAssessmentResponse = z.infer<typeof MyAssessmentResponse>;

// -----------------------------------------------------------------------------
// POST /api/assessments/me/email — envía el perfil al correo de la cuenta (cuerpo vacío: {})
// -----------------------------------------------------------------------------

export const EmailMyAssessmentResponse = z.object({ email: z.string() });
export type EmailMyAssessmentResponse = z.infer<typeof EmailMyAssessmentResponse>;

/** Códigos de error que la interfaz trata de forma especial. */
export const ASSESSMENT_ERROR_CODES = { alreadyCompleted: 'already_completed', notCompleted: 'not_completed' } as const;

// -----------------------------------------------------------------------------
// GET /api/admin/assessments?limit=&offset=
// -----------------------------------------------------------------------------

export const AdminAssessmentsQuery = z.object({
  limit: z.coerce.number().int().catch(100).transform((n) => Math.min(Math.max(n, 1), 500)),
  offset: z.coerce.number().int().catch(0).transform((n) => Math.max(n, 0)),
});
export type AdminAssessmentsQuery = z.infer<typeof AdminAssessmentsQuery>;
