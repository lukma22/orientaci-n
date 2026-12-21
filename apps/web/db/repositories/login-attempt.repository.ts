import { supabaseRpc } from '../client/supabase-rest';

// Límite de intentos de inicio de sesión por correo (0007_login_attempts.sql).

export interface LoginAttemptLimits {
  max: number;
  windowSeconds: number;
  lockSeconds: number;
}

export const loginAttemptRepository = {
  /** Reserva un intento antes de comprobar la contraseña. */
  begin: (email: string, limits: LoginAttemptLimits) =>
    supabaseRpc<{ allowed: boolean; attempt: number; locked_until: string | null }>('login_attempt_begin', {
      p_email: email, p_max: limits.max, p_window_seconds: limits.windowSeconds, p_lock_seconds: limits.lockSeconds,
    }),
  fail: (email: string, limits: LoginAttemptLimits) =>
    supabaseRpc<{ remaining: number; locked_until: string | null }>('login_attempt_fail', {
      p_email: email, p_max: limits.max, p_lock_seconds: limits.lockSeconds,
    }),
  cancel: (email: string) => supabaseRpc<void>('login_attempt_cancel', { p_email: email }),
  success: (email: string) => supabaseRpc<void>('login_attempt_success', { p_email: email }),
};
