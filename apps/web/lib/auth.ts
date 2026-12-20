// Sesión del participante. Las cookies son httpOnly: el navegador no ve los
// tokens; solo pregunta al backend quién es y si ya hizo el test.
import {
  RegisterResponse,
  SessionResponse,
  type LoginRequestInput,
  type RegisterRequestInput,
  type SessionUser,
} from '../contracts';
import { postJson, readApiResponse } from './http';

export type { SessionUser };

export const authGateway = {
  async session(): Promise<SessionResponse> {
    const response = await fetch('/api/auth/session', { cache: 'no-store', credentials: 'same-origin' });
    return readApiResponse(response, SessionResponse, 'No se pudo comprobar tu sesión.');
  },
  async register(input: RegisterRequestInput): Promise<RegisterResponse> {
    return readApiResponse(await postJson('/api/auth/register', input), RegisterResponse, 'No se pudo crear tu cuenta.');
  },
  async login(input: LoginRequestInput): Promise<SessionResponse> {
    return readApiResponse(await postJson('/api/auth/login', input), SessionResponse, 'No se pudo iniciar sesión.');
  },
  async logout(): Promise<void> {
    await postJson('/api/auth/logout').catch(() => undefined);
  },
};
