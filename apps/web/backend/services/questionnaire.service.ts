import type { QuestionnaireResponse } from '../../contracts';
import { getInstrumentRepository, type InstrumentRecord } from '../../db';
import { QuestionnaireUnavailableError } from '../errors/app-errors';

export const ACTIVE_INSTRUMENT_CODE = 'riasec36';

/**
 * La interfaz muestra 3 etapas de 12 preguntas (StageProgress, hitos 12/24/36).
 * Se pueden editar textos, orden, dimensiones y etiquetas de opciones en la
 * base, pero el número de preguntas activas debe seguir siendo 36.
 */
export const REQUIRED_QUESTION_COUNT = 36;


/** Instrumento activo, validado. Lo usan el endpoint público y el cálculo de puntajes. */
export async function getActiveInstrument(): Promise<InstrumentRecord> {
  const instrument = await getInstrumentRepository().findActive(ACTIVE_INSTRUMENT_CODE);
  if (!instrument) {
    throw new QuestionnaireUnavailableError(`no hay una versión activa de "${ACTIVE_INSTRUMENT_CODE}".`);
  }
  if (instrument.questions.length !== REQUIRED_QUESTION_COUNT) {
    throw new QuestionnaireUnavailableError(
      `hay ${instrument.questions.length} preguntas activas y se necesitan ${REQUIRED_QUESTION_COUNT}.`
    );
  }
  if (instrument.options.length < 2) {
    throw new QuestionnaireUnavailableError('la escala necesita al menos dos opciones de respuesta.');
  }
  for (const dimension of ['R', 'I', 'A', 'S', 'E', 'C'] as const) {
    if (!instrument.questions.some((q) => q.dimension === dimension)) {
      throw new QuestionnaireUnavailableError(`la dimensión ${dimension} no tiene preguntas activas.`);
    }
  }
  return instrument;
}

/** Cuestionario tal como lo recibe el navegador: sin ids internos ni dimensiones. */
export async function getPublicQuestionnaire(): Promise<QuestionnaireResponse> {
  const instrument = await getActiveInstrument();
  return {
    code: instrument.code,
    version: instrument.version,
    options: instrument.options.map(({ value, label }) => ({ value, label })),
    questions: instrument.questions.map(({ key, text }) => ({ key, text })),
  };
}
