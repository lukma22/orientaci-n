import { z } from 'zod';
import { CONSENT_VERSION } from '@brujula/core';
import { AdminUser } from './admin';
import { AcademicStage, Email } from './common';

const optionalPlace = (field: string) =>
  z.string({ error: `${field} inválido.` }).trim().max(80, `${field} inválido.`).optional().default('');

const Password = z
  .string({ error: 'La contraseña es obligatoria.' })
  .min(8, 'La contraseña debe tener al menos 8 caracteres.')
  .max(72, 'La contraseña no puede superar 72 caracteres.');

// -----------------------------------------------------------------------------
// POST /api/auth/register — crea la cuenta (Supabase Auth) y el perfil del participante
// -----------------------------------------------------------------------------

export const RegisterRequest = z
  .object({
    name: z.string({ error: 'Nombre inválido.' }).trim().min(1, 'Nombre inválido.').max(64, 'Nombre inválido.'),
    email: Email,
    password: Password,
    academicStage: AcademicStage,
    province: optionalPlace('Provincia'),
    canton: optionalPlace('Cantón'),
    consentAccepted: z.literal(true, {
      error: 'Debes aceptar el tratamiento de tus datos para crear tu cuenta.',
    }),
    consentVersion: z.literal(CONSENT_VERSION, {
      error: 'El texto de consentimiento cambió. Recarga la página y vuelve a aceptarlo.',
    }),
  })
  .refine((v) => !v.canton || v.province, { message: 'Indica la provincia del cantón.', path: ['province'] });
export type RegisterRequestInput = z.input<typeof RegisterRequest>;
export type RegisterRequest = z.output<typeof RegisterRequest>;

// -----------------------------------------------------------------------------
// POST /api/auth/login
// -----------------------------------------------------------------------------

export const LoginRequest = z.object({
  email: Email,
  password: z.string({ error: 'Escribe tu contraseña.' }).min(1, 'Escribe tu contraseña.').max(72),
  /** «Recuérdame»: la sesión dura 30 días en vez de 2. */
  remember: z.boolean({ error: 'Valor de «Recuérdame» inválido.' }).optional().default(false),
});
export type LoginRequestInput = z.input<typeof LoginRequest>;
export type LoginRequest = z.output<typeof LoginRequest>;

// -----------------------------------------------------------------------------
// Respuestas
// -----------------------------------------------------------------------------

/** Datos del participante que ve la interfaz (sin ids internos). */
export const SessionUser = z.object({
  name: z.string(),
  email: z.string(),
  academicStage: AcademicStage,
  province: z.string(),
  canton: z.string(),
});
export type SessionUser = z.infer<typeof SessionUser>;

/**
 * GET /api/auth/session y respuesta de login. `user` es el participante y `admin`
 * la cuenta administradora; sin sesión, los dos son null.
 */
export const SessionResponse = z.object({
  user: SessionUser.nullable(),
  admin: AdminUser.nullable(),
  hasAssessment: z.boolean(),
});
export type SessionResponse = z.infer<typeof SessionResponse>;

/** Respuesta del registro: la cuenta queda creada y con la sesión iniciada. */
export const RegisterResponse = z.object({ user: SessionUser });
export type RegisterResponse = z.infer<typeof RegisterResponse>;

/** Códigos de error de autenticación que la interfaz trata de forma especial. */
export const AUTH_ERROR_CODES = {
  unauthorized: 'unauthorized',
  emailTaken: 'email_taken',
  invalidCredentials: 'invalid_credentials',
  emailNotConfirmed: 'email_not_confirmed',
} as const;
