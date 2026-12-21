import {
  AUTH_ERROR_CODES,
  LoginRequest,
  RegisterRequest,
  type AdminUser,
  type RegisterResponse,
  type SessionResponse,
  type SessionUser,
} from '../../contracts';
import { getAssessmentRepository, getUserRepository, ProfileAlreadyExistsError, type AdminRecord, type UserRecord } from '../../db';
import {
  adminCreateUser,
  adminDeleteUser,
  signInWithPassword,
  signOut,
  SupabaseAuthError,
} from '../../db/client/supabase-auth';
import { loginAttemptRepository, type LoginAttemptLimits } from '../../db/repositories/login-attempt.repository';
import { clearSessionCookies, getAccessToken, getAuthUser, setSessionCookies } from '../auth/session';
import { ConflictError, ForbiddenRequestError, TooManyRequestsError, UnauthorizedError } from '../errors/app-errors';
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

const toAdminUser = (admin: AdminRecord): AdminUser => ({ name: admin.fullName, email: admin.email });

/** Cuenta con sesión (participante o administrador), o null. El rol se lee siempre de la base. */
async function getCurrentAccount(): Promise<UserRecord | AdminRecord | null> {
  const authUser = await getAuthUser();
  if (!authUser) return null;
  return getUserRepository().findByAuthUserId(authUser.id);
}

/** Perfil del participante con sesión, o null (un administrador no es participante). */
export async function getCurrentUser(): Promise<UserRecord | null> {
  const account = await getCurrentAccount();
  return account?.role === 'user' ? account : null;
}

/** Exige una sesión de administrador: 401 sin sesión, 403 si es un participante. */
export async function requireAdmin(): Promise<AdminRecord> {
  const account = await getCurrentAccount();
  if (!account) throw new UnauthorizedError();
  if (account.role !== 'admin') throw new ForbiddenRequestError('Esta sección es solo para administradores.', 403);
  return account;
}

/** Igual que getCurrentUser, pero exige sesión (401 si no la hay). */
export async function requireCurrentUser(): Promise<UserRecord> {
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError();
  return user;
}

export async function getSession(): Promise<SessionResponse> {
  const account = await getCurrentAccount();
  return account ? describeSession(account) : { user: null, admin: null, hasAssessment: false };
}

async function describeSession(account: UserRecord | AdminRecord): Promise<SessionResponse> {
  if (account.role === 'admin') return { user: null, admin: toAdminUser(account), hasAssessment: false };
  const assessment = await getAssessmentRepository().findByUserId(account.id);
  return { user: toSessionUser(account), admin: null, hasAssessment: assessment !== null };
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

/** Tres intentos fallidos seguidos bloquean el correo 10 minutos; los fallos se olvidan a los 15. */
export const LOGIN_LIMITS: LoginAttemptLimits = { max: 3, windowSeconds: 15 * 60, lockSeconds: 10 * 60 };

function lockedError(lockedUntil: string | null): TooManyRequestsError {
  const minutes = lockedUntil ? Math.max(1, Math.ceil((Date.parse(lockedUntil) - Date.now()) / 60_000)) : LOGIN_LIMITS.lockSeconds / 60;
  return new TooManyRequestsError(
    `Demasiados intentos fallidos. Espera ${minutes === 1 ? '1 minuto' : `${minutes} minutos`} antes de volver a intentarlo.`,
  );
}

/**
 * Inicio de sesión con límite de intentos: el intento se reserva en la base ANTES
 * de comprobar la contraseña, así que ni peticiones simultáneas pasan del máximo.
 * Un correo bloqueado no se comprueba contra Supabase aunque la contraseña sea buena.
 */
export async function login(body: unknown): Promise<SessionResponse> {
  const { email, password, remember } = parseInput(LoginRequest, body);
  const key = email.trim().toLowerCase();
  const attempt = await loginAttemptRepository.begin(key, LOGIN_LIMITS);
  if (!attempt.allowed) throw lockedError(attempt.locked_until);

  let session: Awaited<ReturnType<typeof signInWithPassword>>;
  try {
    session = await signInWithPassword(email, password);
  } catch (error) {
    if (error instanceof SupabaseAuthError && (error.status === 400 || error.code === 'invalid_credentials') && error.code !== 'email_not_confirmed') {
      const { remaining, locked_until } = await loginAttemptRepository.fail(key, LOGIN_LIMITS);
      if (locked_until) throw lockedError(locked_until);
      throw new UnauthorizedError(
        `Correo o contraseña incorrectos. Te ${remaining === 1 ? 'queda 1 intento' : `quedan ${remaining} intentos`} antes de esperar 10 minutos.`,
        AUTH_ERROR_CODES.invalidCredentials,
      );
    }
    if (error instanceof SupabaseAuthError && error.code === 'email_not_confirmed') {
      await loginAttemptRepository.success(key); // la contraseña era correcta
      throw new UnauthorizedError('Confirma tu correo con el enlace que te enviamos y vuelve a intentarlo.', AUTH_ERROR_CODES.emailNotConfirmed);
    }
    // No se pudo comprobar (límite de Supabase, red): no cuenta como intento fallido.
    await loginAttemptRepository.cancel(key).catch(() => undefined);
    if (error instanceof SupabaseAuthError && error.status === 429) throw new UnauthorizedError('Demasiados intentos. Espera unos minutos.', 'rate_limited');
    throw error;
  }
  await loginAttemptRepository.success(key);
  const account = await getUserRepository().findByAuthUserId(session.user.id);
  if (!account) throw new UnauthorizedError('Tu cuenta no tiene un perfil de Brújula. Regístrate de nuevo.');
  await setSessionCookies(session, { remember });
  return describeSession(account);
}

export async function logout(): Promise<void> {
  const token = await getAccessToken();
  if (token) await signOut(token).catch(() => undefined); // la sesión local se cierra igual
  await clearSessionCookies();
}
