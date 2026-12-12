import { NextResponse } from 'next/server';
import type { QuestionnaireResponse } from '../../../contracts';
import { handleApiError } from '../../../backend/http/respond';
import { getPublicQuestionnaire } from '../../../backend/services/questionnaire.service';

/** GET /api/questionnaire → preguntas y opciones activas, leídas de la base de datos. */
export async function GET() {
  try {
    return NextResponse.json<QuestionnaireResponse>(await getPublicQuestionnaire(), {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    return handleApiError(error, 'GET /api/questionnaire');
  }
}
