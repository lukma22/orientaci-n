import { NextResponse } from 'next/server';
import type { RegisterResponse } from '../../../../contracts';
import { handleApiError } from '../../../../backend/http/respond';
import { readJsonBody } from '../../../../backend/http/request';
import { register } from '../../../../backend/services/auth.service';

/** POST /api/auth/register → crea cuenta + perfil; inicia sesión si no hace falta confirmar el correo. */
export async function POST(request: Request) {
  try {
    const result = await register(await readJsonBody(request));
    return NextResponse.json<RegisterResponse>(result, { status: 201 });
  } catch (error) {
    return handleApiError(error, 'POST /api/auth/register');
  }
}
