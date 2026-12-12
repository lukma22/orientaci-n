import { NextResponse } from 'next/server';
import type { MyAssessmentResponse } from '../../../../contracts';
import { handleApiError } from '../../../../backend/http/respond';
import { getMyAssessment } from '../../../../backend/services/assessment.service';

/** GET /api/assessments/me → test guardado del participante con sesión (o null). */
export async function GET() {
  try {
    return NextResponse.json<MyAssessmentResponse>(
      { assessment: await getMyAssessment() },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return handleApiError(error, 'GET /api/assessments/me');
  }
}
