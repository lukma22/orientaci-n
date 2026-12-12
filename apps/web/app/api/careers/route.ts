import { NextResponse } from 'next/server';
import type { CareersResponse } from '../../../contracts';
import { handleApiError } from '../../../backend/http/respond';
import { getMyRecommendedCareers } from '../../../backend/services/assessment.service';

/**
 * GET /api/careers → carreras recomendadas en el test del participante con sesión,
 * con su familia profesional, afinidad, oferta cercana e ingresos de referencia.
 * Requiere sesión (401); devuelve una lista vacía si aún no hizo el test.
 */
export async function GET() {
  try {
    return NextResponse.json<CareersResponse>(
      { careers: await getMyRecommendedCareers() },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return handleApiError(error, 'GET /api/careers');
  }
}
