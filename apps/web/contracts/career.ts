import { z } from 'zod';
import { RiasecDimension } from './common';

const Percent = z.number().int().min(0).max(100);

export const FAMILY_CODES = ['FP-01', 'FP-02', 'FP-03', 'FP-04', 'FP-05', 'FP-06', 'FP-07'] as const;

/** Oferta de referencia para la ubicación del participante, con ingresos del Excel (USD/mes). */
export const CareerOfferReference = z.object({
  university: z.string(),
  level: z.string(),
  province: z.string(),
  canton: z.string(),
  /** Alcance de los datos de ingresos: Cantón, Provincia o País. */
  incomeZone: z.string().nullable(),
  incomeP25: z.number().nullable(),
  incomeP50: z.number().nullable(),
  incomeP75: z.number().nullable(),
  /** Registros de ingresos usados para los percentiles. */
  incomeRecords: z.number().int().nonnegative().nullable(),
  source: z.string(),
});
export type CareerOfferReference = z.infer<typeof CareerOfferReference>;

/** Carrera recomendada por el backend con su afinidad y por qué encaja. */
export const CareerRecommendation = z.object({
  slug: z.string().min(1),
  name: z.string().min(1),
  /** Familia profesional BIOVOC-18 (FP-01 … FP-07). */
  family: z.object({ code: z.enum(FAMILY_CODES), name: z.string() }),
  /** Código Holland de la carrera (p. ej. «IRC»). */
  hollandCode: z.string().regex(/^[RIASEC]{3}$/),
  /** Profesión asociada (provisional según el Excel) y su código CIUO-08. */
  occupation: z.string(),
  ciuo: z.string(),
  description: z.string(),
  /** Afinidad total, 0–100. */
  matchScore: Percent,
  /** Afinidad por bloque; null si el cuestionario no incluye ese bloque. */
  components: z.object({
    interests: Percent,
    families: Percent.nullable(),
    aptitudes: Percent.nullable(),
    environments: Percent.nullable(),
  }),
  /** Dimensiones de la carrera que están entre las tres más altas del participante. */
  sharedDimensions: z.array(RiasecDimension),
  levels: z.array(z.string()),
  institutionCount: z.number().int().nonnegative(),
  /** Hasta 10 universidades; primero las de la ubicación del participante. */
  institutions: z.array(z.string()).max(10),
  /** Si se ofrece en la provincia del participante. */
  offeredInProvince: z.boolean(),
  reference: CareerOfferReference,
});
export type CareerRecommendation = z.infer<typeof CareerRecommendation>;

// -----------------------------------------------------------------------------
// GET /api/careers — carreras recomendadas en el test del participante con sesión
// -----------------------------------------------------------------------------

export const CareersResponse = z.object({ careers: z.array(CareerRecommendation) });
export type CareersResponse = z.infer<typeof CareersResponse>;
