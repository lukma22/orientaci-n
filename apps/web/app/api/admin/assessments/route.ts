import { NextResponse } from 'next/server';
import { verifyAdminRequest } from '../../../../backend/auth/admin-guard';
import { errorResponse, handleApiError } from '../../../../backend/http/respond';
import { listAssessmentsForAdmin } from '../../../../backend/services/assessment.service';

export async function GET(request: Request) {
  const auth = verifyAdminRequest(request);
  if (!auth.authorized) return errorResponse(401, auth.reason ?? 'No autorizado.');
  try {
    const { searchParams } = new URL(request.url);
    return NextResponse.json(await listAssessmentsForAdmin(Object.fromEntries(searchParams)));
  } catch (error) {
    return handleApiError(error, 'GET /api/admin/assessments');
  }
}
