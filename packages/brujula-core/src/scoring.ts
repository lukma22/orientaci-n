import { RIASEC_ORDER } from './labels';
import type { RiasecDimension, RiasecScores, TestResults } from './types';

// Cálculo puro del perfil RIASEC. Las preguntas, sus dimensiones y la escala de
// respuesta NO viven en el código: llegan de la base de datos.

/** Pregunta puntuable: su clave estable y la dimensión a la que suma. */
export interface ScoringItem {
  key: string;
  dimension: RiasecDimension;
}

/**
 * Perfil derivado de los seis puntajes (0–100): orden, código de tres letras y
 * empate. Sirve tanto al calcular como al reconstruir un resultado guardado.
 */
export function profileFromScores(riasec: RiasecScores): TestResults {
  // Orden estable R, I, A, S, E, C en empates; el empate se informa en la UI.
  const ranked = RIASEC_ORDER.map((key): [RiasecDimension, number] => [key, riasec[key]]).sort(
    (a, b) => b[1] - a[1],
  );
  return {
    riasec: { ...riasec },
    employability: {},
    context: {},
    ranked,
    code: ranked.slice(0, 3).map(([key]) => key).join(''),
    catalogKey: ranked.slice(0, 3).map(([key]) => key).sort().join(''),
    hasTopTie: ranked.slice(0, 3).some((entry, i) => entry[1] === ranked[i + 1][1]),
    employabilityAverage: 0,
  };
}

/**
 * Calcula el perfil RIASEC con las preguntas activas y la escala de la base.
 *
 * Cada dimensión se normaliza a 0–100 con (suma − n·mín) / (n·(máx − mín)),
 * que con la escala 1–5 equivale a la fórmula original (suma − 6) / 24 × 100.
 * Si falta una respuesta o está fuera de la escala se lanza un error.
 */
export function computeProfile(
  items: readonly ScoringItem[],
  answers: Readonly<Record<string, string | number>>,
  scaleValues: readonly number[],
): TestResults {
  const min = Math.min(...scaleValues);
  const max = Math.max(...scaleValues);
  if (!(max > min)) throw new Error('La escala de respuesta necesita al menos dos valores distintos.');

  const sums = Object.fromEntries(RIASEC_ORDER.map((d) => [d, 0])) as Record<RiasecDimension, number>;
  const counts = Object.fromEntries(RIASEC_ORDER.map((d) => [d, 0])) as Record<RiasecDimension, number>;
  for (const item of items) {
    const value = Number(answers[item.key]);
    if (!Number.isInteger(value) || !scaleValues.includes(value)) {
      throw new Error('Completa todas las preguntas antes de calcular resultados.');
    }
    sums[item.dimension] += value;
    counts[item.dimension] += 1;
  }

  const riasec = Object.fromEntries(
    RIASEC_ORDER.map((d) => {
      if (!counts[d]) throw new Error(`La dimensión ${d} no tiene preguntas.`);
      return [d, Math.round((100 * (sums[d] - counts[d] * min)) / (counts[d] * (max - min)))];
    }),
  ) as RiasecScores;
  return profileFromScores(riasec);
}
