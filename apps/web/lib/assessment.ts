import type { TestAnswers, TestResults } from '@brujula/core';
import {
  ACADEMIC_STAGES,
  CareerRecommendation,
  EmailMyAssessmentResponse,
  FeedbackResponse,
  MyAssessmentResponse,
  RiasecProfile,
  SubmitAssessmentResponse,
  type AssessmentResult,
  type SessionUser,
} from '../contracts';
import type { AnswerTimings } from './answer-timing';
import { ApiRequestError, postJson, readApiResponse } from './http';

export { ACADEMIC_STAGES };
/** Error de la API; code 'already_completed' = la cuenta ya hizo el test. */
export { ApiRequestError as AssessmentRequestError };

/** Participante con sesión (datos de su perfil en la base). */
export type Participant = SessionUser;

export interface Assessment {
  assessmentId: string;
  participant: Participant;
  /** Perfil calculado y guardado por el servidor. */
  profile: TestResults;
  recommendedCareers: string[];
  /** Mejores carreras según las respuestas, calculadas por el servidor. */
  careers: CareerRecommendation[];
  completedAt: string;
}

// v3: incluye las carreras recomendadas; las copias anteriores se vuelven a pedir al servidor.
const KEY = 'brujula-assessment-v3';

/** Copia del resultado en la pestaña para abrir fichas y recargar sin esperar a la red. */
export const assessmentStore = {
  load(): Assessment | null {
    try {
      const value = JSON.parse(sessionStorage.getItem(KEY) || 'null') as Assessment | null;
      if (!value?.assessmentId || !value.participant?.name || !ACADEMIC_STAGES.includes(value.participant.academicStage)
        || !RiasecProfile.safeParse(value.profile).success
        || !CareerRecommendation.array().safeParse(value.careers).success) return null;
      return value;
    } catch { return null; }
  },
  save(value: Assessment) { try { sessionStorage.setItem(KEY, JSON.stringify(value)); } catch {} },
  clear() { try { sessionStorage.removeItem(KEY); } catch {} },
};

const toAssessment = (participant: Participant, result: AssessmentResult): Assessment => ({
  assessmentId: result.assessmentId,
  participant,
  profile: result.profile,
  recommendedCareers: result.recommendedCareers,
  careers: result.careers,
  completedAt: result.completedAt,
});

export const assessmentGateway = {
  /** Registra el inicio del test (estadística): si falla, el participante sigue sin enterarse. */
  async start(): Promise<void> {
    await postJson('/api/assessments/start').catch(() => undefined);
  },
  /** Envía las respuestas; el servidor calcula y guarda el perfil. Requiere sesión. */
  async submit(participant: Participant, answers: TestAnswers, timings?: AnswerTimings): Promise<Assessment> {
    const data = await readApiResponse(
      await postJson('/api/assessments', { answers, timings }),
      SubmitAssessmentResponse,
      'No se pudo guardar tu test. Inténtalo de nuevo.',
    );
    const assessment = toAssessment(participant, data);
    assessmentStore.save(assessment);
    return assessment;
  },
  /** Test guardado de la cuenta con sesión, o null si aún no lo hizo. */
  async mine(participant: Participant): Promise<Assessment | null> {
    const response = await fetch('/api/assessments/me', { cache: 'no-store', credentials: 'same-origin' });
    const { assessment } = await readApiResponse(response, MyAssessmentResponse, 'No se pudo cargar tu perfil.');
    if (!assessment) return null;
    const value = toAssessment(participant, assessment);
    assessmentStore.save(value);
    return value;
  },
  /** Envía el perfil en PDF al correo de la cuenta. Devuelve la dirección usada. */
  async emailMine(): Promise<string> {
    const { email } = await readApiResponse(
      await postJson('/api/assessments/me/email'),
      EmailMyAssessmentResponse,
      'No pudimos enviar el correo. Inténtalo de nuevo.',
    );
    return email;
  },
  /** Guarda la opinión del participante, asociada a su test. */
  async sendFeedback(message: string): Promise<void> {
    await readApiResponse(
      await postJson('/api/feedback', { message }),
      FeedbackResponse,
      'No pudimos guardar tu opinión. Inténtalo de nuevo.',
    );
  },
};
