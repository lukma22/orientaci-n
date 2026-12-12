import { NextResponse } from 'next/server';
import type { SessionResponse } from '../../../../contracts';
import { handleApiError } from '../../../../backend/http/respond';
import { readJsonBody } from '../../../../backend/http/request';
import { login } from '../../../../backend/services/auth.service';

/** POST /api/auth/login → abre sesión (cookies httpOnly). */
export async function POST(request: Request) {
  try {
    return NextResponse.json<SessionResponse>(await login(await readJsonBody(request)));
  } catch (error) {
    return handleApiError(error, 'POST /api/auth/login');
  }
}
