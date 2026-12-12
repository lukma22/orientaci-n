import { NextResponse } from 'next/server';
import { handleApiError } from '../../../../backend/http/respond';
import { readJsonBody } from '../../../../backend/http/request';
import { logout } from '../../../../backend/services/auth.service';

/** POST /api/auth/logout → revoca la sesión y borra las cookies. */
export async function POST(request: Request) {
  try {
    await readJsonBody(request);
    await logout();
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return handleApiError(error, 'POST /api/auth/logout');
  }
}
