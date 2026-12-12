import type { TestAnswers } from '@brujula/core';
import type { InstrumentRecord } from '../../db';
import { ValidationError } from '../errors/app-errors';

// La forma de las peticiones se valida con los contratos de Zod (apps/web/contracts).
// Aquí quedan solo las reglas que dependen de la base de datos.

/**
 * Comprueba las respuestas contra el cuestionario activo de la base:
 * una por cada pregunta activa, ninguna desconocida, y valores de la escala.
 */
export function validateAnswersAgainstInstrument(
  answers: TestAnswers | Record<string, string | number>,
  instrument: InstrumentRecord
): { questionId: string; key: string; value: number }[] {
  const allowed = new Set(instrument.options.map((o) => o.value));
  const known = new Set(instrument.questions.map((q) => q.key));
  if (Object.keys(answers).some((key) => !known.has(key))) {
    throw new ValidationError('Hay respuestas a preguntas que no existen. Recarga la página.');
  }
  return instrument.questions.map((q) => {
    const value = Number(answers[q.key]);
    if (!Number.isInteger(value) || !allowed.has(value)) {
      throw new ValidationError(`Falta la respuesta o no es válida (pregunta ${q.position}).`);
    }
    return { questionId: q.id, key: q.key, value };
  });
}
