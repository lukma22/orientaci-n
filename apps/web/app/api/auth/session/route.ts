import { NextResponse } from 'next/server';
import type { SessionResponse } from '../../../../contracts';
import { handleApiError } from '../../../../backend/http/respond';
import { getSession } from '../../../../backend/services/auth.service';

/** GET /api/auth/session → participante con sesión (o null) y si ya hizo el test. */
export async function GET() {
  try {
    return NextResponse.json<SessionResponse>(await getSession(), { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return handleApiError(error, 'GET /api/auth/session');
  }
}
