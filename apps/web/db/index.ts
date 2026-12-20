import { SupabaseAssessmentRepository, type AssessmentRepository } from './repositories/assessment.repository';
import { SupabaseFeedbackRepository, type FeedbackRepository } from './repositories/feedback.repository';
import { SupabaseInstrumentRepository, type InstrumentRepository } from './repositories/instrument.repository';
import { SupabaseUserRepository, type UserRepository } from './repositories/user.repository';

// La base de datos es Supabase. No hay modo en memoria: sin credenciales, las
// llamadas lanzan DatabaseNotConfiguredError y la API responde 503.

export type {
  AcademicStage,
  AdminRecord,
  AnswerOptionRecord,
  AssessmentRecord,
  CreateCompletedAssessmentInput,
  CreateUserInput,
  FeedbackRecord,
  InstrumentRecord,
  QuestionRecord,
  UserRecord,
} from './types';
export type { AssessmentRepository } from './repositories/assessment.repository';
export type { FeedbackRepository } from './repositories/feedback.repository';
export type { InstrumentRepository } from './repositories/instrument.repository';
export type { UserRepository } from './repositories/user.repository';
export {
  AssessmentAlreadyExistsError,
  DatabaseNotConfiguredError,
  IncompleteAnswersError,
  ProfileAlreadyExistsError,
} from './errors';

export const getAssessmentRepository = (): AssessmentRepository => new SupabaseAssessmentRepository();
export const getFeedbackRepository = (): FeedbackRepository => new SupabaseFeedbackRepository();
export const getInstrumentRepository = (): InstrumentRepository => new SupabaseInstrumentRepository();
export const getUserRepository = (): UserRepository => new SupabaseUserRepository();
