import { getEnvConfig } from '../config/env';
import type { AssessmentRecord } from '../../db';

export interface SendResultMailInput {
  assessment: AssessmentRecord;
}

export interface MailDeliveryResult {
  sent: boolean;
  provider: 'smtp' | 'noop';
  reason?: string;
}

/**
 * Servicio de envío automático al correo institucional.
 * Pendiente de conectar el transporte SMTP (ej. nodemailer) cuando existan credenciales.
 */
export async function sendAssessmentResultMail(
  input: SendResultMailInput
): Promise<MailDeliveryResult> {
  const env = getEnvConfig();
  if (!env.smtpHost || !env.smtpUser || !env.smtpPass || !env.mailFrom) {
    return {
      sent: false,
      provider: 'noop',
      reason: `SMTP institucional no configurado aún (destinatario: ${input.assessment.email}).`,
    };
  }

  return {
    sent: false,
    provider: 'smtp',
    reason: 'Adaptador SMTP pendiente de conectar con librería de envío (ej. nodemailer).',
  };
}
