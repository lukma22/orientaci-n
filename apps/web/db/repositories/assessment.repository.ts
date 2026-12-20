import type { RiasecScores } from '@brujula/core';
import { SupabaseRestError, supabaseRest, supabaseRpc } from '../client/supabase-rest';
import { AssessmentAlreadyExistsError, IncompleteAnswersError } from '../errors';
import type { AssessmentRecord, CreateCompletedAssessmentInput } from '../types';

export interface AssessmentRepository {
  /** El test completado del participante, o null si aún no lo terminó. */
  findByUserId(userId: string): Promise<AssessmentRecord | null>;
  /** Guarda evaluación + respuestas + recomendaciones en una transacción. */
  createCompleted(input: CreateCompletedAssessmentInput): Promise<AssessmentRecord>;
  /** Registra que el participante abrió el test (no afecta a uno ya completado). */
  start(userId: string, instrumentId: string): Promise<void>;
  markEmailSent(id: string, sentAt: string): Promise<void>;
  markEmailFailed(id: string, reason: 'not_configured' | 'failed'): Promise<void>;
  listAll(limit: number, offset: number): Promise<AssessmentRecord[]>;
}

interface AssessmentRow {
  id: string;
  user_id: string;
  instrument_id: string;
  status: AssessmentRecord['status'];
  academic_stage: AssessmentRecord['academicStage'];
  province: string | null;
  canton: string | null;
  score_r: number | null;
  score_i: number | null;
  score_a: number | null;
  score_s: number | null;
  score_e: number | null;
  score_c: number | null;
  riasec_code: string | null;
  has_top_tie: boolean | null;
  completed_at: string | null;
  email_sent_at: string | null;
  created_at: string;
  users: { email: string; full_name: string; consent_at: string; consent_version: string };
  assessment_recommendations: { rank: number; careers: { slug: string } }[];
}

const ASSESSMENT_SELECT =
  'id,user_id,instrument_id,status,academic_stage,province,canton,' +
  'score_r,score_i,score_a,score_s,score_e,score_c,riasec_code,has_top_tie,' +
  'completed_at,email_sent_at,created_at,' +
  'users(email,full_name,consent_at,consent_version),' +
  'assessment_recommendations(rank,careers(slug))';

function mapRow(row: AssessmentRow): AssessmentRecord {
  const s = [row.score_r, row.score_i, row.score_a, row.score_s, row.score_e, row.score_c];
  const scores: RiasecScores | null = s.every((v) => v !== null)
    ? { R: s[0]!, I: s[1]!, A: s[2]!, S: s[3]!, E: s[4]!, C: s[5]! }
    : null;
  return {
    id: row.id,
    userId: row.user_id,
    email: row.users.email,
    fullName: row.users.full_name,
    academicStage: row.academic_stage,
    province: row.province ?? '',
    canton: row.canton ?? '',
    consentAt: row.users.consent_at,
    consentVersion: row.users.consent_version,
    instrumentId: row.instrument_id,
    status: row.status,
    scores,
    riasecCode: row.riasec_code,
    hasTopTie: row.has_top_tie,
    recommendedCareers: [...(row.assessment_recommendations ?? [])]
      .sort((a, b) => a.rank - b.rank)
      .map((r) => r.careers.slug),
    completedAt: row.completed_at,
    emailSentAt: row.email_sent_at,
    createdAt: row.created_at,
  };
}

export class SupabaseAssessmentRepository implements AssessmentRepository {
  async findByUserId(userId: string): Promise<AssessmentRecord | null> {
    const rows = await supabaseRest<AssessmentRow[]>(
      `assessments?user_id=eq.${encodeURIComponent(userId)}&status=eq.completed&select=${ASSESSMENT_SELECT}&limit=1`
    );
    return rows[0] ? mapRow(rows[0]) : null;
  }

  async createCompleted(input: CreateCompletedAssessmentInput): Promise<AssessmentRecord> {
    try {
      const result = await supabaseRpc<{ assessment_id: string }>('submit_assessment', {
        payload: {
          user_id: input.userId,
          instrument_id: input.instrumentId,
          answers: input.answers.map((a) => ({
            question_id: a.questionId, value: a.value, first_ms: a.firstMs, last_ms: a.lastMs,
          })),
          scores: input.scores,
          riasec_code: input.riasecCode,
          has_top_tie: input.hasTopTie,
          recommended_slugs: input.recommendedSlugs,
        },
      });
      const saved = await this.findByUserId(input.userId);
      if (!saved || saved.id !== result.assessment_id) throw new Error('No se pudo leer el test recién guardado.');
      return saved;
    } catch (error) {
      if (error instanceof SupabaseRestError) {
        if (error.isUniqueViolation('assessments_user_key')) throw new AssessmentAlreadyExistsError();
        if (error.message === 'incomplete_answers') throw new IncompleteAnswersError(error.details);
      }
      throw error;
    }
  }

  async markEmailSent(id: string, sentAt: string): Promise<void> {
    await supabaseRest<void>(`assessments?id=eq.${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: { email_sent_at: sentAt, email_error: null },
    });
  }

  async markEmailFailed(id: string, reason: 'not_configured' | 'failed'): Promise<void> {
    await supabaseRest<void>(`assessments?id=eq.${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: { email_error: reason },
    });
  }

  async start(userId: string, instrumentId: string): Promise<void> {
    await supabaseRpc<void>('start_assessment', { p_user_id: userId, p_instrument_id: instrumentId });
  }

  async listAll(limit: number, offset: number): Promise<AssessmentRecord[]> {
    const rows = await supabaseRest<AssessmentRow[]>(
      `assessments?select=${ASSESSMENT_SELECT}&order=created_at.desc&limit=${limit}&offset=${offset}`
    );
    return rows.map(mapRow);
  }
}
