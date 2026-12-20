import { NextResponse } from 'next/server';
import { handleApiError } from '../../../../backend/http/respond';
import { readJsonBody } from '../../../../backend/http/request';
import { startAssessment } from '../../../../backend/services/assessment.service';

/** POST /api/assessments/start → registra que el participante empezó el test. */
export async function POST(request: Request) {
  try {
    await readJsonBody(request);
    await startAssessment();
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return handleApiError(error, 'POST /api/assessments/start');
  }
}
