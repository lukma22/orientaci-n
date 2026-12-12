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
} from '../../db';
import { ConflictError, ValidationError } from '../errors/app-errors';
import { validateAnswersAgainstInstrument } from '../validators/assessment.validator';
import { parseInput } from '../validators/parse';
import { requireCurrentUser } from './auth.service';
import { describeRecommendedCareers, recommendCareersForProfile } from './career.service';
import { sendAssessmentResultMail } from './mail.service';
import { getActiveInstrument } from './questionnaire.service';

const ALREADY_COMPLETED = 'Ya completaste el test. Cada persona puede hacerlo una sola vez.';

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

  const mail = await sendAssessmentResultMail({ assessment: record });
  if (mail.sent) await repository.markEmailSent(record.id, new Date().toISOString());
  return { ...toResult(record), profile, mailSent: mail.sent };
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
