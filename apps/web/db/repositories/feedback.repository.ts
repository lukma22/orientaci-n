import { supabaseRest } from '../client/supabase-rest';
import type { FeedbackRecord } from '../types';

export interface FeedbackRepository {
  create(message: string, assessmentId?: string | null): Promise<FeedbackRecord>;
  listAll(limit?: number): Promise<FeedbackRecord[]>;
}

interface SupabaseFeedbackRow {
  id: string;
  assessment_id: string | null;
  message: string;
  created_at: string;
}

export class SupabaseFeedbackRepository implements FeedbackRepository {
  async create(message: string, assessmentId: string | null = null): Promise<FeedbackRecord> {
    const rows = await supabaseRest<SupabaseFeedbackRow[]>('feedback', {
      method: 'POST',
      prefer: 'return=representation',
      body: {
        message,
        assessment_id: assessmentId,
      },
    });
    const row = rows[0];
    if (!row) {
      throw new Error('No se pudo guardar la opinión en Supabase.');
    }
    return {
      id: row.id,
      assessmentId: row.assessment_id,
      message: row.message,
      createdAt: row.created_at,
    };
  }

  async listAll(limit = 100): Promise<FeedbackRecord[]> {
    const rows = await supabaseRest<SupabaseFeedbackRow[]>(
      `feedback?select=*&order=created_at.desc&limit=${limit}`
    );
    return rows.map((row) => ({
      id: row.id,
      assessmentId: row.assessment_id,
      message: row.message,
      createdAt: row.created_at,
    }));
  }
}
