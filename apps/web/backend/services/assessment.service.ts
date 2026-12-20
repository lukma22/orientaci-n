import { computeProfile, profileFromScores, type TestResults } from '@brujula/core';
import {
  ASSESSMENT_ERROR_CODES,
  AdminAssessmentsQuery,
  SubmitAssessmentRequest,
  type AssessmentResult,
  type CareerRecommendation,
} from '../../contracts';
import {
  AssessmentAlreadyExistsError,
  getAssessmentRepository,
  IncompleteAnswersError,
  type AssessmentRecord,
  type UserRecord,
} from '../../db';
import { ConflictError, MailUnavailableError, TooManyRequestsError, ValidationError } from '../errors/app-errors';
import { validateAnswersAgainstInstrument } from '../validators/assessment.validator';
import { parseInput } from '../validators/parse';
import { requireCurrentUser, toSessionUser } from './auth.service';
import { describeRecommendedCareers, recommendCareersForProfile } from './career.service';
import { sendAssessmentResultMail, type MailDeliveryResult } from './mail.service';
import { getActiveInstrument } from './questionnaire.service';

const ALREADY_COMPLETED = 'Ya completaste el test. Cada persona puede hacerlo una sola vez.';
/** Espera mínima entre dos envíos del perfil a la misma cuenta. */
const EMAIL_COOLDOWN_MS = 2 * 60_000;
/** Envíos en curso en este proceso: un doble clic no manda dos correos. */
const sendingEmail = new Set<string>();

/** Test guardado con el detalle de sus carreras. */
export function describeAssessment(record: AssessmentRecord): AssessmentResult {
  if (!record.scores || !record.completedAt) throw new Error(`La evaluación ${record.id} no está completa.`);
  return {
    assessmentId: record.id,
    profile: profileFromScores(record.scores),
    recommendedCareers: record.recommendedCareers,
    careers: describeRecommendedCareers(record.recommendedCareers, {
      riasec: record.scores,
      province: record.province,
      canton: record.canton,
    }),
    completedAt: record.completedAt,
  };
}

/**
 * Guarda el único test del participante con sesión.
 * Los puntajes se recalculan aquí con las preguntas, dimensiones y escala de la
 * base; lo que calcule el navegador nunca se guarda.
 */
export async function submitAssessment(body: unknown): Promise<AssessmentResult & { mailSent: boolean; profile: TestResults }> {
  const user = await requireCurrentUser();
  const { answers: rawAnswers, timings } = parseInput(SubmitAssessmentRequest, body);
  const repository = getAssessmentRepository();
  if (await repository.findByUserId(user.id)) {
    throw new ConflictError(ALREADY_COMPLETED, ASSESSMENT_ERROR_CODES.alreadyCompleted);
  }

  const instrument = await getActiveInstrument();
  const answers = validateAnswersAgainstInstrument(rawAnswers, instrument);
  const profile = computeProfile(
    instrument.questions.map((q) => ({ key: q.key, dimension: q.dimension })),
    Object.fromEntries(answers.map((a) => [a.key, a.value])),
    instrument.options.map((o) => o.value)
  );
  // Las carreras salen del catálogo completo según el perfil (motor BIOVOC-18).
  const careers = recommendCareersForProfile({
    province: user.province,
    canton: user.canton,
    signals: { riasec: profile.riasec },
  });

  let record: AssessmentRecord;
  try {
    record = await repository.createCompleted({
      userId: user.id,
      instrumentId: instrument.id,
      answers: answers.map(({ questionId, key, value }) => {
        const timing = timings?.[key];
        // La última modificación nunca es anterior a la primera respuesta.
        return timing ? { questionId, value, firstMs: timing[0], lastMs: Math.min(timing[1], timing[0]) } : { questionId, value };
      }),
      scores: profile.riasec,
      riasecCode: profile.code,
      hasTopTie: profile.hasTopTie,
      recommendedSlugs: careers.map((c) => c.slug),
    });
  } catch (error) {
    // Dos envíos simultáneos: la base garantiza un solo test.
    if (error instanceof AssessmentAlreadyExistsError) {
      throw new ConflictError(ALREADY_COMPLETED, ASSESSMENT_ERROR_CODES.alreadyCompleted);
    }
    if (error instanceof IncompleteAnswersError) {
      throw new ValidationError('El cuestionario cambió mientras respondías. Recarga la página.');
    }
    throw error;
  }

  const result = describeAssessment(record);
  const mail = await deliverResult(user, result);
  return { ...result, profile, mailSent: mail.sent };
}

/**
 * Registra que el participante con sesión abrió el test. Permite medir cuántos lo
 * terminan y cuánto tardan. No hace nada si ya lo completó.
 */
export async function startAssessment(): Promise<void> {
  const user = await requireCurrentUser();
  const instrument = await getActiveInstrument();
  await getAssessmentRepository().start(user.id, instrument.id);
}

/** Envía el perfil y guarda si salió o falló. Nunca lanza. */
async function deliverResult(user: UserRecord, result: AssessmentResult): Promise<MailDeliveryResult> {
  const mail = await sendAssessmentResultMail({ participant: toSessionUser(user), result });
  try {
    const repository = getAssessmentRepository();
    if (mail.sent) await repository.markEmailSent(result.assessmentId, new Date().toISOString());
    else await repository.markEmailFailed(result.assessmentId, mail.reason);
  } catch (error) {
    console.error('No se pudo guardar el estado del correo:', error);
  }
  return mail;
}

/**
 * Reenvía el perfil a petición del participante, SOLO al correo de su cuenta:
 * aceptar cualquier destinatario permitiría usar Brújula para enviar spam.
 */
export async function emailMyAssessment(): Promise<{ email: string }> {
  return sendAssessmentTo(await requireCurrentUser(), {
    notCompleted: 'Completa el test para recibir tu perfil.',
    tooSoon: 'Acabamos de enviarte tu perfil. Revisa también el correo no deseado o espera dos minutos para pedirlo otra vez.',
    notConfigured: 'El envío por correo aún no está disponible. Puedes descargar tu PDF.',
    failed: 'No pudimos enviar el correo. Inténtalo de nuevo en unos minutos o descarga tu PDF.',
  });
}

const ADMIN_MAIL_MESSAGES = {
  notCompleted: 'Este participante aún no completó el test.',
  tooSoon: 'El correo se envió hace menos de dos minutos. Espera para reenviarlo.',
  notConfigured: 'El servidor de correo no está configurado (variables SMTP).',
  failed: 'No se pudo enviar el correo. Revisa la configuración SMTP e inténtalo de nuevo.',
};

/** Envía el perfil guardado al correo de la cuenta de un participante (lo usa también el panel). */
export async function sendAssessmentTo(user: UserRecord, messages = ADMIN_MAIL_MESSAGES): Promise<{ email: string }> {
  const record = await getAssessmentRepository().findByUserId(user.id);
  if (!record) throw new ConflictError(messages.notCompleted, ASSESSMENT_ERROR_CODES.notCompleted);
  const last = record.emailSentAt ? Date.parse(record.emailSentAt) : 0;
  if (sendingEmail.has(user.id) || Date.now() - last < EMAIL_COOLDOWN_MS) throw new TooManyRequestsError(messages.tooSoon);
  sendingEmail.add(user.id);
  try {
    const mail = await deliverResult(user, describeAssessment(record));
    if (!mail.sent) {
      throw new MailUnavailableError(mail.reason === 'not_configured' ? messages.notConfigured : messages.failed);
    }
    return { email: user.email };
  } finally {
    sendingEmail.delete(user.id);
  }
}

/** Carreras recomendadas en el test del participante con sesión (vacío si aún no lo hizo). */
export async function getMyRecommendedCareers(): Promise<CareerRecommendation[]> {
  return (await getMyAssessment())?.careers ?? [];
}

/** Test guardado del participante con sesión, o null si aún no lo hizo. */
export async function getMyAssessment(): Promise<AssessmentResult | null> {
  const user = await requireCurrentUser();
  const record = await getAssessmentRepository().findByUserId(user.id);
  return record ? describeAssessment(record) : null;
}

export async function listAssessmentsForAdmin(query: unknown): Promise<{
  items: AssessmentRecord[];
  limit: number;
  offset: number;
}> {
  const { limit, offset } = parseInput(AdminAssessmentsQuery, query);
  return { items: await getAssessmentRepository().listAll(limit, offset), limit, offset };
}
