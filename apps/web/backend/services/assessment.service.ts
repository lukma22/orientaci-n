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

function toResult(record: AssessmentRecord): AssessmentResult {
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
  const { answers: rawAnswers } = parseInput(SubmitAssessmentRequest, body);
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
      answers: answers.map(({ questionId, value }) => ({ questionId, value })),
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

  const result = toResult(record);
  const mail = await deliverResult(user, result);
  return { ...result, profile, mailSent: mail.sent };
}

/** Envía el perfil y guarda la fecha de envío. Nunca lanza. */
async function deliverResult(user: UserRecord, result: AssessmentResult): Promise<MailDeliveryResult> {
  const mail = await sendAssessmentResultMail({ participant: toSessionUser(user), result });
  if (mail.sent) {
    try {
      await getAssessmentRepository().markEmailSent(result.assessmentId, new Date().toISOString());
    } catch (error) {
      console.error('No se pudo guardar la fecha de envío del correo:', error);
    }
  }
  return mail;
}

/**
 * Reenvía el perfil a petición del participante, SOLO al correo de su cuenta:
 * aceptar cualquier destinatario permitiría usar Brújula para enviar spam.
 */
export async function emailMyAssessment(): Promise<{ email: string }> {
  const user = await requireCurrentUser();
  const record = await getAssessmentRepository().findByUserId(user.id);
  if (!record) throw new ConflictError('Completa el test para recibir tu perfil.', ASSESSMENT_ERROR_CODES.notCompleted);
  const last = record.emailSentAt ? Date.parse(record.emailSentAt) : 0;
  if (sendingEmail.has(user.id) || Date.now() - last < EMAIL_COOLDOWN_MS) {
    throw new TooManyRequestsError('Acabamos de enviarte tu perfil. Revisa también el correo no deseado o espera dos minutos para pedirlo otra vez.');
  }
  sendingEmail.add(user.id);
  try {
    const mail = await deliverResult(user, toResult(record));
    if (!mail.sent) {
      throw new MailUnavailableError(
        mail.reason === 'not_configured'
          ? 'El envío por correo aún no está disponible. Puedes descargar tu PDF.'
          : 'No pudimos enviar el correo. Inténtalo de nuevo en unos minutos o descarga tu PDF.'
      );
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
  return record ? toResult(record) : null;
}

export async function listAssessmentsForAdmin(query: unknown): Promise<{
  items: AssessmentRecord[];
  limit: number;
  offset: number;
}> {
  const { limit, offset } = parseInput(AdminAssessmentsQuery, query);
  return { items: await getAssessmentRepository().listAll(limit, offset), limit, offset };
}
