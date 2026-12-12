import { RIASEC_LABELS, type RiasecDimension } from '@brujula/core';
import type { CareerRecommendation } from '../contracts';

/**
 * Carrera recomendada tal como la entrega el backend (POST /api/assessments,
 * GET /api/assessments/me): afinidad, familia, oferta cercana e ingresos.
 */
export type Career = CareerRecommendation;

export function money(value: number | null | undefined) {
  return value == null ? 'Sin dato' : new Intl.NumberFormat('es-EC',{style:'currency',currency:'USD',minimumFractionDigits:2,maximumFractionDigits:2}).format(value);
}

/** «Investigativo y Realista»: intereses del participante que comparte la carrera. */
export function sharedInterests(career: Career): string {
  const names = career.sharedDimensions.map((d: RiasecDimension) => RIASEC_LABELS[d]);
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`;
}

/** Nivel principal de la oferta de referencia, en minúsculas legibles. */
export function levelLabel(level: string): string {
  const s = level.toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}
