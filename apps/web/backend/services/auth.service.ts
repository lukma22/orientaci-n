import {
  AUTH_ERROR_CODES,
  LoginRequest,
  RegisterRequest,
  type RegisterResponse,
  type SessionResponse,
  type SessionUser,
} from '../../contracts';
import { getAssessmentRepository, getUserRepository, ProfileAlreadyExistsError, type UserRecord } from '../../db';
import {
  adminCreateUser,
  adminDeleteUser,
  signInWithPassword,
  signOut,
  SupabaseAuthError,
} from '../../db/client/supabase-auth';
import { clearSessionCookies, getAccessToken, getAuthUser, setSessionCookies } from '../auth/session';
import { ConflictError, UnauthorizedError } from '../errors/app-errors';
import { parseInput } from '../validators/parse';

/** Mensaje único cuando un correo ya está registrado. */
export const EMAIL_IN_USE_MESSAGE = 'El correo ya se encuentra en uso.';
const emailInUse = () => new ConflictError(EMAIL_IN_USE_MESSAGE, AUTH_ERROR_CODES.emailTaken);

/**
 * Supabase Auth indica un correo repetido con email_exists / user_already_exists;
 * si dos registros llegan a la vez, responde con el error de PostgreSQL 23505
 * (clave única en auth.users). Todos significan «correo en uso».
 */
const isDuplicateAuthEmail = (error: unknown) =>
  error instanceof SupabaseAuthError &&
  (error.code === 'email_exists' ||
    error.code === 'user_already_exists' ||
    error.code === '23505' ||
    (error.status === 422 && /already/i.test(error.message)));

export const toSessionUser = (user: UserRecord): SessionUser => ({
  name: user.fullName,
  email: user.email,
  academicStage: user.academicStage,
  province: user.province,
  canton: user.canton,
});

/** Perfil del participante con sesión, o null. */
export async function getCurrentUser(): Promise<UserRecord | null> {
  const authUser = await getAuthUser();
  if (!authUser) return null;
  return getUserRepository().findByAuthUserId(authUser.id);
}

/** Igual que getCurrentUser, pero exige sesión (401 si no la hay). */
export async function requireCurrentUser(): Promise<UserRecord> {
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError();
  return user;
}

export async function getSession(): Promise<SessionResponse> {
  const user = await getCurrentUser();
  if (!user) return { user: null, hasAssessment: false };
  const assessment = await getAssessmentRepository().findByUserId(user.id);
  return { user: toSessionUser(user), hasAssessment: assessment !== null };
}

/**
 * Valida que un correo no esté registrado. Lanza «El correo ya se encuentra en
 * uso» (409) si ya existe un perfil con ese correo. El correo se compara
 * normalizado (minúsculas, sin espacios): «Ana@X.ec » y «ana@x.ec» son el mismo.
 *
 * Es la comprobación previa; además, la base de datos (users.email único) y
 * Supabase Auth impiden el duplicado aunque lleguen dos registros a la vez.
 */
export async function assertEmailAvailable(email: string): Promise<void> {
  if (await getUserRepository().existsByEmail(email)) throw emailInUse();
}

/**
 * Registro sin confirmación por correo: crea la cuenta ya confirmada, el perfil
 * con su consentimiento e inicia la sesión. Si el perfil no se puede crear, se
 * borra la cuenta para no dejarla huérfana.
 */
export async function register(body: unknown): Promise<RegisterResponse> {
  const input = parseInput(RegisterRequest, body);
  await assertEmailAvailable(input.email);

  let account: { id: string; email: string };
  try {
    account = await adminCreateUser(input.email, input.password, { full_name: input.name });
  } catch (error) {
    if (isDuplicateAuthEmail(error)) throw emailInUse();
    if (error instanceof SupabaseAuthError && error.code === 'weak_password') {
      throw new ConflictError('La contraseña es demasiado débil. Usa una más larga o variada.', 'weak_password');
    }
    throw error;
  }

  let profile: UserRecord;
  try {
    profile = await getUserRepository().create({
      authUserId: account.id,
      email: input.email,
      fullName: input.name,
      academicStage: input.academicStage,
      province: input.province,
      canton: input.canton,
      consentVersion: input.consentVersion,
    });
  } catch (error) {
    await adminDeleteUser(account.id).catch((cleanup) =>
      console.error('No se pudo borrar la cuenta huérfana', account.id, cleanup)
    );
    if (error instanceof ProfileAlreadyExistsError) throw emailInUse();
    throw error;
  }

  await setSessionCookies(await signInWithPassword(input.email, input.password));
  return { user: toSessionUser(profile) };
}

export async function login(body: unknown): Promise<SessionResponse> {
  const { email, password } = parseInput(LoginRequest, body);
  let session: Awaited<ReturnType<typeof signInWithPassword>>;
  try {
    session = await signInWithPassword(email, password);
  } catch (error) {
    if (error instanceof SupabaseAuthError) {
      if (error.code === 'email_not_confirmed') {
        throw new UnauthorizedError('Confirma tu correo con el enlace que te enviamos y vuelve a intentarlo.', AUTH_ERROR_CODES.emailNotConfirmed);
      }
      if (error.status === 400 || error.code === 'invalid_credentials') {
        throw new UnauthorizedError('Correo o contraseña incorrectos.', AUTH_ERROR_CODES.invalidCredentials);
      }
      if (error.status === 429) throw new UnauthorizedError('Demasiados intentos. Espera unos minutos.', 'rate_limited');
    }
    throw error;
  }
  const user = await getUserRepository().findByAuthUserId(session.user.id);
  if (!user) throw new UnauthorizedError('Tu cuenta no tiene un perfil de Brújula. Regístrate de nuevo.');
  await setSessionCookies(session);
  const assessment = await getAssessmentRepository().findByUserId(user.id);
  return { user: toSessionUser(user), hasAssessment: assessment !== null };
}

export async function logout(): Promise<void> {
  const token = await getAccessToken();
  if (token) await signOut(token).catch(() => undefined); // la sesión local se cierra igual
  await clearSessionCookies();
}
