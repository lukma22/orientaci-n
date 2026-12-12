import type { RiasecDimension } from '@brujula/core';
import { supabaseRest } from '../client/supabase-rest';
import type { InstrumentRecord } from '../types';

export interface InstrumentRepository {
  /** Versión activa del instrumento, o null si no hay ninguna. */
  findActive(code: string): Promise<InstrumentRecord | null>;
}

interface SupabaseInstrumentRow {
  id: string;
  code: string;
  version: number;
  name: string;
  answer_options: { value: number; label: string; position: number }[];
  questions: {
    id: string;
    key: string;
    position: number;
    dimension: RiasecDimension;
    text: string;
    is_active: boolean;
  }[];
}

export class SupabaseInstrumentRepository implements InstrumentRepository {
  async findActive(code: string): Promise<InstrumentRecord | null> {
    const rows = await supabaseRest<SupabaseInstrumentRow[]>(
      `instruments?code=eq.${encodeURIComponent(code)}&is_active=is.true&limit=1` +
        '&select=id,code,version,name,' +
        'answer_options(value,label,position),' +
        'questions(id,key,position,dimension,text,is_active)'
    );
    const row = rows[0];
    if (!row) return null;
    return {
      id: row.id,
      code: row.code,
      version: row.version,
      name: row.name,
      options: [...row.answer_options].sort((a, b) => a.position - b.position),
      questions: row.questions
        .filter((q) => q.is_active)
        .sort((a, b) => a.position - b.position)
        .map(({ is_active: _active, ...q }) => q),
    };
  }
}
