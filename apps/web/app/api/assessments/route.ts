import { NextResponse } from 'next/server';
import type { SubmitAssessmentResponse } from '../../../contracts';
import { handleApiError } from '../../../backend/http/respond';
import { readJsonBody } from '../../../backend/http/request';
import { submitAssessment } from '../../../backend/services/assessment.service';

/** POST /api/assessments → guarda el único test del participante con sesión. */
export async function POST(request: Request) {
  try {
    const result = await submitAssessment(await readJsonBody(request));
    return NextResponse.json<SubmitAssessmentResponse>(result, { status: 201 });
  } catch (error) {
    return handleApiError(error, 'POST /api/assessments');
  }
}
