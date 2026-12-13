import { NextResponse } from 'next/server';
import type { EmailMyAssessmentResponse } from '../../../../../contracts';
import { readJsonBody } from '../../../../../backend/http/request';
import { handleApiError } from '../../../../../backend/http/respond';
import { emailMyAssessment } from '../../../../../backend/services/assessment.service';

/** POST /api/assessments/me/email → envía el perfil en PDF al correo de la cuenta con sesión. */
export async function POST(request: Request) {
  try {
    await readJsonBody(request); // Solo por la protección CSRF: el cuerpo no se usa.
    return NextResponse.json<EmailMyAssessmentResponse>(await emailMyAssessment());
  } catch (error) {
    return handleApiError(error, 'POST /api/assessments/me/email');
  }
}
