import type { RiasecDimension } from './types';

/** Orden canónico de las dimensiones; también decide los empates. */
export const RIASEC_ORDER: readonly RiasecDimension[] = ['R', 'I', 'A', 'S', 'E', 'C'];

/** Nombres de las dimensiones para la interfaz (no son preguntas). */
export const RIASEC_LABELS: Record<RiasecDimension, string> = {
  R: 'Realista',
  I: 'Investigativo',
  A: 'Artístico',
  S: 'Social',
  E: 'Emprendedor',
  C: 'Convencional',
};
