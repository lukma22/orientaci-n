import type { RiasecDimension, RiasecScores } from '@brujula/core';

export type AcademicStage =
  | 'Bachillerato'
  | 'Educación superior'
  | 'Reorientación profesional';

// -----------------------------------------------------------------------------
// Cuestionario (instruments + answer_options + questions)
// -----------------------------------------------------------------------------

export interface AnswerOptionRecord {
  value: number;
  label: string;
  position: number;
}

export interface QuestionRecord {
  id: string;
  key: string;
  position: number;
  dimension: RiasecDimension;
  text: string;
}

/** Versión activa de un instrumento con sus opciones y preguntas activas, en orden. */
export interface InstrumentRecord {
  id: string;
  code: string;
  version: number;
  name: string;
  options: AnswerOptionRecord[];
  questions: QuestionRecord[];
}

// -----------------------------------------------------------------------------
// Participantes (perfil vinculado a una cuenta de Supabase Auth)
// -----------------------------------------------------------------------------

export interface UserRecord {
  role: 'user';
  id: string;
  authUserId: string;
  email: string;
  fullName: string;
  academicStage: AcademicStage;
  province: string;
  canton: string;
  consentAt: string;
  consentVersion: string;
  createdAt: string;
}

/** Cuenta administradora: no es participante, no tiene etapa, consentimiento ni test. */
export interface AdminRecord {
  role: 'admin';
  id: string;
  email: string;
  fullName: string;
}

export interface CreateUserInput {
  authUserId: string;
  email: string;
  fullName: string;
  academicStage: AcademicStage;
  province: string;
  canton: string;
  consentVersion: string;
}

// -----------------------------------------------------------------------------
// Evaluaciones
// -----------------------------------------------------------------------------

/** Datos ya validados y calculados por el backend para guardar un test completo. */
export interface CreateCompletedAssessmentInput {
  userId: string;
  instrumentId: string;
  /** firstMs/lastMs: milisegundos antes del envío en que se respondió y se cambió por última vez. */
  answers: { questionId: string; value: number; firstMs?: number; lastMs?: number }[];
  scores: RiasecScores;
  riasecCode: string;
  hasTopTie: boolean;
  recommendedSlugs: string[];
}

export interface AssessmentRecord {
  id: string;
  userId: string;
  email: string;
  fullName: string;
  academicStage: AcademicStage;
  province: string;
  canton: string;
  consentAt: string;
  consentVersion: string;
  instrumentId: string;
  status: 'in_progress' | 'completed' | 'abandoned';
  scores: RiasecScores | null;
  riasecCode: string | null;
  hasTopTie: boolean | null;
  recommendedCareers: string[];
  completedAt: string | null;
  emailSentAt: string | null;
  createdAt: string;
}

// -----------------------------------------------------------------------------
// Opiniones
// -----------------------------------------------------------------------------

export interface FeedbackRecord {
  id: string;
  assessmentId: string | null;
  message: string;
  createdAt: string;
}
