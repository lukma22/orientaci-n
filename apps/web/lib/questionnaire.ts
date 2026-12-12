// Cuestionario activo servido por el backend (GET /api/questionnaire).
// Las preguntas y opciones viven en la base de datos y se pueden editar allí.
import { QuestionnaireResponse } from '../contracts';
import { readApiResponse } from './http';

export type Questionnaire = QuestionnaireResponse;

export async function fetchQuestionnaire(signal?: AbortSignal): Promise<Questionnaire> {
  const response = await fetch('/api/questionnaire', { cache: 'no-store', signal });
  return readApiResponse(response, QuestionnaireResponse, 'No se pudo cargar el cuestionario.');
}
