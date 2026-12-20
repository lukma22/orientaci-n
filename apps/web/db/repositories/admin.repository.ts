import type { RiasecDimension } from '@brujula/core';
import type {
  AdminOverview,
  AdminParticipantFilters,
  AdminQuestionStats,
  AdminRiasecStats,
  AdminStatsFilters,
  CareerProfile,
} from '../../contracts';
import { supabaseRest, supabaseRpc } from '../client/supabase-rest';

// Consultas del panel de administración. Los agregados se calculan en la base
// (funciones admin_* de 0005_admin_panel.sql): la Data API corta en 1000 filas.

/** Fila de la vista admin_participants. */
export interface ParticipantRow {
  id: string;
  full_name: string;
  email: string;
  registered_at: string;
  assessment_id: string | null;
  status: 'not_started' | 'in_progress' | 'abandoned' | 'completed';
  academic_stage: string;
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
  started_at: string | null;
  completed_at: string | null;
  email_sent_at: string | null;
  email_status: 'sent' | 'failed' | 'pending' | null;
}

export interface AnonymousRow {
  id: string;
  academic_stage: string;
  province: string | null;
  canton: string | null;
  completed_month: string;
  score_r: number;
  score_i: number;
  score_a: number;
  score_s: number;
  score_e: number;
  score_c: number;
  riasec_code: string;
  has_top_tie: boolean;
  /** Respuestas por clave de pregunta (riasec_01 → 4). */
  answers: Record<string, number> | null;
}

export interface AnswerDetailRow {
  value: number;
  answered_at: string;
  updated_at: string;
  questions: { id: string; position: number; dimension: RiasecDimension; text: string };
}

export interface RevisionRow {
  question_id: string;
  text: string;
  dimension: RiasecDimension;
  valid_from: string;
  valid_to: string;
}

export interface FeedbackDetailRow {
  id: string;
  message: string;
  created_at: string;
  assessments: { riasec_code: string | null; users: { id: string; full_name: string; email: string } } | null;
}

export interface CareerRow {
  id: string;
  slug: string;
  name: string;
  profile_r: number | null;
  profile_i: number | null;
  profile_a: number | null;
  profile_s: number | null;
  profile_e: number | null;
  profile_c: number | null;
}

export interface AccountRow {
  id: string;
  full_name: string;
  email: string;
  role: 'user' | 'admin';
  created_at: string;
  has_participant_data: boolean;
}

export interface RoleChangeRow {
  user_name: string;
  user_email: string;
  by_name: string | null;
  from_role: 'user' | 'admin';
  to_role: 'user' | 'admin';
  changed_at: string;
}

const eq = (value: string | number) => `eq.${encodeURIComponent(value)}`;

export const adminRepository = {
  overview: () => supabaseRpc<AdminOverview>('admin_overview', {}),
  riasecStats: (filters: AdminStatsFilters) => supabaseRpc<AdminRiasecStats>('admin_riasec_stats', { p_filters: filters }),
  questionStats: (filters: AdminStatsFilters) => supabaseRpc<AdminQuestionStats>('admin_question_stats', { p_filters: filters }),

  participants: (filters: AdminParticipantFilters, limit: number, offset: number) =>
    supabaseRpc<{ total: number; items: ParticipantRow[] }>('admin_list_participants', {
      p_filters: filters, p_limit: limit, p_offset: offset,
    }),
  anonymousTests: (filters: AdminParticipantFilters, limit: number, offset: number) =>
    supabaseRpc<AnonymousRow[]>('admin_export_anonymous', { p_filters: filters, p_limit: limit, p_offset: offset }),
  async participant(id: string): Promise<ParticipantRow | null> {
    return (await supabaseRest<ParticipantRow[]>(`admin_participants?id=${eq(id)}&limit=1`))[0] ?? null;
  },
  answers: (assessmentId: string) =>
    supabaseRest<AnswerDetailRow[]>(
      `answers?assessment_id=${eq(assessmentId)}&select=value,answered_at,updated_at,questions(id,position,dimension,text)`,
    ),

  /** Versiones anteriores de las preguntas, de la más reciente a la más antigua. */
  revisions: (after?: string) =>
    supabaseRest<RevisionRow[]>(
      'question_revisions?select=question_id,text,dimension,valid_from,valid_to&order=valid_to.desc,id.desc&limit=1000' +
        (after ? `&valid_to=gt.${encodeURIComponent(after)}` : ''),
    ),

  feedback: (limit: number, offset: number) =>
    supabaseRest<FeedbackDetailRow[]>(
      `feedback?select=id,message,created_at,assessments(riasec_code,users(id,full_name,email))&order=created_at.desc,id&limit=${limit}&offset=${offset}`,
    ),

  /** Las actualizaciones devuelven false si el registro no existe. */
  async updateQuestion(id: string, patch: { text: string; dimension: RiasecDimension }): Promise<boolean> {
    const rows = await supabaseRest<unknown[]>(`questions?id=${eq(id)}&select=id`, {
      method: 'PATCH', prefer: 'return=representation', body: patch,
    });
    return rows.length > 0;
  },
  async updateOption(instrumentId: string, value: number, label: string): Promise<boolean> {
    const rows = await supabaseRest<unknown[]>(`answer_options?instrument_id=${eq(instrumentId)}&value=${eq(value)}&select=value`, {
      method: 'PATCH', prefer: 'return=representation', body: { label },
    });
    return rows.length > 0;
  },

  accounts: (q: string, role: string, limit: number, offset: number) =>
    supabaseRpc<{ total: number; admins: number; items: AccountRow[]; recent: RoleChangeRow[] }>('admin_list_accounts', {
      p_q: q, p_role: role, p_limit: limit, p_offset: offset,
    }),
  /** Cambia el rol en una transacción (0006_admin_roles.sql). Lanza SupabaseRestError con el motivo. */
  setRole: (actorId: string, userId: string, role: 'user' | 'admin') =>
    supabaseRpc<{ changed: boolean; role: 'user' | 'admin' }>('admin_set_role', {
      p_actor_id: actorId, p_user_id: userId, p_role: role,
    }),

  careers: () =>
    supabaseRest<CareerRow[]>(
      'careers?select=id,slug,name,profile_r,profile_i,profile_a,profile_s,profile_e,profile_c&is_active=is.true&order=name&limit=1000',
    ),
  async updateCareerProfile(id: string, profile: CareerProfile | null): Promise<boolean> {
    const rows = await supabaseRest<unknown[]>(`careers?id=${eq(id)}&select=id`, {
      method: 'PATCH',
      prefer: 'return=representation',
      body: {
        profile_r: profile?.R ?? null, profile_i: profile?.I ?? null, profile_a: profile?.A ?? null,
        profile_s: profile?.S ?? null, profile_e: profile?.E ?? null, profile_c: profile?.C ?? null,
      },
    });
    return rows.length > 0;
  },
};
