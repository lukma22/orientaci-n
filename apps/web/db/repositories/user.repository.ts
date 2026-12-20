import { SupabaseRestError, supabaseRest } from '../client/supabase-rest';
import { ProfileAlreadyExistsError } from '../errors';
import type { AdminRecord, CreateUserInput, UserRecord } from '../types';

export interface UserRepository {
  /** Participante o administrador de una cuenta de Supabase Auth (se distinguen por `role`). */
  findByAuthUserId(authUserId: string): Promise<UserRecord | AdminRecord | null>;
  /** Participante por su id de perfil. */
  findParticipantById(id: string): Promise<UserRecord | null>;
  existsByEmail(email: string): Promise<boolean>;
  /** Crea el perfil con el consentimiento sellado con la hora del servidor. */
  create(input: CreateUserInput): Promise<UserRecord>;
}

interface UserRow {
  id: string;
  role: 'user' | 'admin';
  auth_user_id: string;
  email: string;
  full_name: string;
  academic_stage: UserRecord['academicStage'];
  province: string | null;
  canton: string | null;
  consent_at: string;
  consent_version: string;
  created_at: string;
}

const USER_SELECT =
  'id,role,auth_user_id,email,full_name,academic_stage,province,canton,consent_at,consent_version,created_at';

const mapRow = (row: UserRow): UserRecord => ({
  role: 'user',
  id: row.id,
  authUserId: row.auth_user_id,
  email: row.email,
  fullName: row.full_name,
  academicStage: row.academic_stage,
  province: row.province ?? '',
  canton: row.canton ?? '',
  consentAt: row.consent_at,
  consentVersion: row.consent_version,
  createdAt: row.created_at,
});

export class SupabaseUserRepository implements UserRepository {
  async findByAuthUserId(authUserId: string): Promise<UserRecord | AdminRecord | null> {
    const rows = await supabaseRest<UserRow[]>(
      `users?auth_user_id=eq.${encodeURIComponent(authUserId)}&select=${USER_SELECT}&limit=1`
    );
    const row = rows[0];
    if (!row) return null;
    return row.role === 'admin' ? { role: 'admin', id: row.id, email: row.email, fullName: row.full_name } : mapRow(row);
  }

  async findParticipantById(id: string): Promise<UserRecord | null> {
    const rows = await supabaseRest<UserRow[]>(
      `users?id=eq.${encodeURIComponent(id)}&role=eq.user&select=${USER_SELECT}&limit=1`
    );
    return rows[0] ? mapRow(rows[0]) : null;
  }

  async existsByEmail(email: string): Promise<boolean> {
    const rows = await supabaseRest<{ id: string }[]>(
      `users?email=eq.${encodeURIComponent(email.trim().toLowerCase())}&select=id&limit=1`
    );
    return rows.length > 0;
  }

  async create(input: CreateUserInput): Promise<UserRecord> {
    try {
      const rows = await supabaseRest<UserRow[]>(`users?select=${USER_SELECT}`, {
        method: 'POST',
        prefer: 'return=representation',
        body: {
          auth_user_id: input.authUserId,
          email: input.email.trim().toLowerCase(),
          full_name: input.fullName,
          academic_stage: input.academicStage,
          province: input.province || null,
          canton: input.canton || null,
          consent_at: new Date().toISOString(),
          consent_version: input.consentVersion,
        },
      });
      if (!rows[0]) throw new Error('No se pudo crear el perfil en Supabase.');
      return mapRow(rows[0]);
    } catch (error) {
      if (error instanceof SupabaseRestError && error.isUniqueViolation()) throw new ProfileAlreadyExistsError();
      throw error;
    }
  }
}
