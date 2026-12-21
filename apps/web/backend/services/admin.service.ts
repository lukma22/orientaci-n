import {
  ADMIN_PAGE_SIZE,
  AdminAccountsQuery,
  UpdateRoleRequest,
  type AdminAccountsResponse,
  AdminExportQuery,
  AdminPageQuery,
  AdminParticipantsQuery,
  AdminStatsFilters,
  RIASEC_DIMENSIONS,
  UpdateCareerProfileRequest,
  UpdateOptionRequest,
  UpdateQuestionRequest,
  type AdminCatalogCareers,
  type AdminCatalogQuestions,
  type AdminFeedbackResponse,
  type AdminOverview,
  type AdminParticipant,
  type AdminParticipantDetail,
  type AdminParticipantsResponse,
  type AdminQuestionStats,
  type AdminRiasecStats,
} from '../../contracts';
import { getAssessmentRepository, getUserRepository, type AdminRecord } from '../../db';
import { SupabaseRestError } from '../../db/client/supabase-rest';
import { adminRepository, type ParticipantRow } from '../../db/repositories/admin.repository';
import { ConflictError, ForbiddenRequestError, NotFoundError, ValidationError } from '../errors/app-errors';
import { parseInput } from '../validators/parse';
import { toCsv, toXlsx, type Cell, type Table } from './admin-export';
import { toPdf } from './admin-pdf';
import { filtersText } from './admin-report';
import { describeAssessment, sendAssessmentTo } from './assessment.service';
import { engineHollandCodes } from './career.service';
import { getActiveInstrument } from './questionnaire.service';

// Casos de uso del panel. Todos se llaman desde adminRoute, que ya exigió el rol.

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const EXPORT_BATCH = 500;

function toParticipant(row: ParticipantRow): AdminParticipant {
  return {
    id: row.id,
    name: row.full_name,
    email: row.email,
    academicStage: row.academic_stage,
    province: row.province ?? '',
    canton: row.canton ?? '',
    registeredAt: row.registered_at,
    status: row.status,
    completedAt: row.completed_at,
    riasecCode: row.riasec_code,
    scores:
      row.status === 'completed'
        ? { R: row.score_r!, I: row.score_i!, A: row.score_a!, S: row.score_s!, E: row.score_e!, C: row.score_c! }
        : null,
    emailStatus: row.email_status,
    emailSentAt: row.email_sent_at,
  };
}

export const getOverview = (): Promise<AdminOverview> => adminRepository.overview();

export const getRiasecStats = async (query: unknown): Promise<AdminRiasecStats> =>
  adminRepository.riasecStats(parseInput(AdminStatsFilters, query));

export const getQuestionStats = async (query: unknown): Promise<AdminQuestionStats> =>
  adminRepository.questionStats(parseInput(AdminStatsFilters, query));

export async function listParticipants(query: unknown): Promise<AdminParticipantsResponse> {
  const { page, ...filters } = parseInput(AdminParticipantsQuery, query);
  const { total, items } = await adminRepository.participants(filters, ADMIN_PAGE_SIZE, (page - 1) * ADMIN_PAGE_SIZE);
  return { total, page, items: items.map(toParticipant) };
}

export async function getParticipant(id: string): Promise<AdminParticipantDetail> {
  const row = UUID.test(id) ? await adminRepository.participant(id) : null;
  if (!row) throw new NotFoundError('No encontramos a este participante.');
  const base = { participant: toParticipant(row), durationSeconds: null, hasTopTie: row.has_top_tie, careers: [], options: [], answers: [] };
  if (row.status !== 'completed' || !row.assessment_id || !row.completed_at) return base;

  const [record, answers, revisions, instrument] = await Promise.all([
    getAssessmentRepository().findByUserId(id),
    adminRepository.answers(row.assessment_id),
    adminRepository.revisions(row.completed_at),
    getActiveInstrument(),
  ]);
  // Lo que vio el participante es la primera versión que caducó después de su test.
  // Llegan de la más reciente a la más antigua: la última que queda en el mapa es esa.
  const seen = new Map(revisions.map((r) => [r.question_id, r]));
  const seconds = row.started_at ? Math.round((Date.parse(row.completed_at) - Date.parse(row.started_at)) / 1000) : 0;
  return {
    ...base,
    durationSeconds: seconds > 0 ? seconds : null,
    careers: record ? describeAssessment(record).careers : [],
    options: instrument.options.map(({ value, label }) => ({ value, label })),
    answers: answers
      .map((a) => ({
        position: a.questions.position,
        dimension: seen.get(a.questions.id)?.dimension ?? a.questions.dimension,
        text: seen.get(a.questions.id)?.text ?? a.questions.text,
        value: a.value,
        corrected: Date.parse(a.updated_at) > Date.parse(a.answered_at),
      }))
      .sort((a, b) => a.position - b.position),
  };
}

/** Reenvía el perfil al correo de la cuenta del participante. */
export async function resendParticipantMail(id: string): Promise<{ email: string }> {
  const user = UUID.test(id) ? await getUserRepository().findParticipantById(id) : null;
  if (!user) throw new NotFoundError('No encontramos a este participante.');
  return sendAssessmentTo(user);
}

// -----------------------------------------------------------------------------
// Exportación
// -----------------------------------------------------------------------------

async function allPages<T>(load: (limit: number, offset: number) => Promise<T[]>): Promise<T[]> {
  const all: T[] = [];
  for (;;) {
    const batch = await load(EXPORT_BATCH, all.length);
    all.push(...batch);
    if (batch.length < EXPORT_BATCH) return all;
  }
}

const STATUS_TEXT = { not_started: 'Sin empezar', in_progress: 'En curso', abandoned: 'Abandonado', completed: 'Completado' } as const;
const EMAIL_TEXT = { sent: 'Enviado', failed: 'Fallido', pending: 'Pendiente' } as const;

/** Fecha y hora de Ecuador: «2026-12-13 09:30». */
const localDate = (iso: string | null): Cell =>
  iso && new Date(iso).toLocaleString('sv-SE', { timeZone: 'America/Guayaquil', dateStyle: 'short', timeStyle: 'short' });

export async function exportParticipants(query: unknown): Promise<{ file: Buffer; filename: string; contentType: string }> {
  const { mode, format, ...filters } = parseInput(AdminExportQuery, query);
  if (format === 'pdf' && mode !== 'operativo') {
    throw new ValidationError('El PDF solo está disponible en el modo operativo: los datos anonimizados tienen demasiadas columnas para una página.');
  }
  let table: Table;
  let participants: ParticipantRow[] = [];
  if (mode === 'operativo') {
    const rows = participants = await allPages(async (limit, offset) => (await adminRepository.participants(filters, limit, offset)).items);
    table = {
      headers: ['Nombre', 'Correo', 'Etapa académica', 'Provincia', 'Cantón', 'Fecha de registro', 'Estado del test',
        'Test completado', 'Código RIASEC', ...RIASEC_DIMENSIONS, 'Estado del correo', 'Correo enviado'],
      rows: rows.map((p) => [p.full_name, p.email, p.academic_stage, p.province, p.canton, localDate(p.registered_at),
        STATUS_TEXT[p.status], localDate(p.completed_at), p.riasec_code,
        p.score_r, p.score_i, p.score_a, p.score_s, p.score_e, p.score_c,
        p.email_status && EMAIL_TEXT[p.email_status], localDate(p.email_sent_at)]),
    };
  } else {
    // Filtrar por nombre, correo o día de registro identificaría a quien sale en el archivo.
    const { stage, province, canton, code } = filters;
    const rows = await allPages((limit, offset) => adminRepository.anonymousTests({ stage, province, canton, code }, limit, offset));
    const keys = [...new Set(rows.flatMap((r) => Object.keys(r.answers ?? {})))].sort();
    table = {
      headers: ['id', 'etapa_academica', 'provincia', 'canton', 'mes_test', ...keys,
        'puntaje_r', 'puntaje_i', 'puntaje_a', 'puntaje_s', 'puntaje_e', 'puntaje_c', 'codigo_riasec', 'empate_top3'],
      rows: rows.map((r) => [r.id, r.academic_stage, r.province, r.canton, r.completed_month, ...keys.map((k) => r.answers?.[k] ?? null),
        r.score_r, r.score_i, r.score_a, r.score_s, r.score_e, r.score_c, r.riasec_code, r.has_top_tie ? 1 : 0]),
    };
  }
  const today = String(localDate(new Date().toISOString())).slice(0, 10);
  if (format === 'pdf') {
    const rows = participants;
    const extra = [filters.q && `Búsqueda: ${filters.q}`, filters.code && `Código: ${filters.code}`, filters.status && `Test: ${STATUS_TEXT[filters.status]}`,
      filters.email && `Correo: ${filters.email === 'unsent' ? 'Sin enviar' : EMAIL_TEXT[filters.email]}`,
      (filters.from || filters.to) && `Registro: ${filters.from ?? '…'} a ${filters.to ?? '…'}`].filter(Boolean);
    const file = await toPdf({
      title: 'Participantes · Brújula',
      meta: [
        `Generado: ${localDate(new Date().toISOString())}`,
        `${filtersText(filters)}${extra.length ? ` · ${extra.join(' · ')}` : ''}`,
        `${rows.length === 1 ? '1 participante' : `${rows.length} participantes`}. Contiene datos personales: compártelo solo con quien deba verlos.`,
      ],
      landscape: true,
      sections: [{
        heading: 'Participantes',
        table: {
          headers: ['Nombre', 'Correo', 'Etapa académica', 'Ubicación', 'Registro', 'Test', 'Completado', 'Código', 'Correo de resultados'],
          rows: rows.map((p) => [p.full_name, p.email, p.academic_stage, [p.canton, p.province].filter(Boolean).join(', ') || '—',
            localDate(p.registered_at), STATUS_TEXT[p.status], localDate(p.completed_at) ?? '—', p.riasec_code ?? '—',
            p.email_status ? EMAIL_TEXT[p.email_status] : '—']),
        },
        widths: [14, 18, 10, 12, 9, 8, 9, 5, 8],
      }],
    });
    return { file, filename: `brujula-participantes-${today}.pdf`, contentType: 'application/pdf' };
  }
  return {
    file: format === 'csv' ? toCsv(table) : toXlsx(table, mode === 'operativo' ? 'Participantes' : 'Datos anonimizados'),
    filename: `brujula-${mode}-${today}.${format}`,
    contentType: format === 'csv' ? 'text/csv; charset=utf-8' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  };
}

// -----------------------------------------------------------------------------
// Opiniones y catálogo
// -----------------------------------------------------------------------------

export async function listFeedback(query: unknown): Promise<AdminFeedbackResponse> {
  const { page } = parseInput(AdminPageQuery, query);
  const rows = await adminRepository.feedback(ADMIN_PAGE_SIZE + 1, (page - 1) * ADMIN_PAGE_SIZE);
  return {
    page,
    hasMore: rows.length > ADMIN_PAGE_SIZE,
    items: rows.slice(0, ADMIN_PAGE_SIZE).map((f) => ({
      id: f.id,
      message: f.message,
      createdAt: f.created_at,
      participant: f.assessments && {
        id: f.assessments.users.id,
        name: f.assessments.users.full_name,
        email: f.assessments.users.email,
        riasecCode: f.assessments.riasec_code,
      },
    })),
  };
}

export async function getCatalogQuestions(): Promise<AdminCatalogQuestions> {
  const [instrument, revisions] = await Promise.all([getActiveInstrument(), adminRepository.revisions()]);
  return {
    options: instrument.options.map(({ value, label }) => ({ value, label })),
    questions: instrument.questions.map((q) => ({
      id: q.id, position: q.position, dimension: q.dimension, text: q.text,
      revisions: revisions
        .filter((r) => r.question_id === q.id)
        .map((r) => ({ text: r.text, dimension: r.dimension, validFrom: r.valid_from, validTo: r.valid_to })),
    })),
  };
}

export async function updateQuestion(id: string, body: unknown): Promise<{ ok: true }> {
  const patch = parseInput(UpdateQuestionRequest, body);
  const { questions } = await getActiveInstrument();
  if (!questions.some((q) => q.id === id)) throw new NotFoundError('No encontramos esta pregunta.');
  // Sin preguntas de alguna dimensión, el cuestionario dejaría de estar disponible.
  const dimensions = new Set(questions.map((q) => (q.id === id ? patch.dimension : q.dimension)));
  if (dimensions.size < RIASEC_DIMENSIONS.length) {
    throw new ValidationError('Es la única pregunta de su dimensión: cada dimensión necesita al menos una.');
  }
  await adminRepository.updateQuestion(id, patch);
  return { ok: true };
}

export async function updateOption(value: string, body: unknown): Promise<{ ok: true }> {
  const { label } = parseInput(UpdateOptionRequest, body);
  const instrument = await getActiveInstrument();
  if (!/^\d{1,2}$/.test(value) || !(await adminRepository.updateOption(instrument.id, Number(value), label))) {
    throw new NotFoundError('No encontramos esta opción.');
  }
  return { ok: true };
}

export async function getCatalogCareers(): Promise<AdminCatalogCareers> {
  const engine = engineHollandCodes();
  return {
    careers: (await adminRepository.careers()).map((c) => ({
      id: c.id,
      name: c.name,
      engineCode: engine.get(c.slug) ?? null,
      profile:
        c.profile_r === null || c.profile_i === null || c.profile_a === null ||
        c.profile_s === null || c.profile_e === null || c.profile_c === null
          ? null
          : { R: c.profile_r, I: c.profile_i, A: c.profile_a, S: c.profile_s, E: c.profile_e, C: c.profile_c },
    })),
  };
}

export async function updateCareerProfile(id: string, body: unknown): Promise<{ ok: true }> {
  const { profile } = parseInput(UpdateCareerProfileRequest, body);
  if (!UUID.test(id) || !(await adminRepository.updateCareerProfile(id, profile))) {
    throw new NotFoundError('No encontramos esta carrera.');
  }
  return { ok: true };
}

// -----------------------------------------------------------------------------
// Roles
// -----------------------------------------------------------------------------

export async function listAccounts(query: unknown, admin: AdminRecord): Promise<AdminAccountsResponse> {
  const { page, q, role } = parseInput(AdminAccountsQuery, query);
  const result = await adminRepository.accounts(q ?? '', role ?? '', ADMIN_PAGE_SIZE, (page - 1) * ADMIN_PAGE_SIZE);
  return {
    total: result.total,
    page,
    admins: result.admins,
    items: result.items.map((a) => ({
      id: a.id,
      name: a.full_name,
      email: a.email,
      role: a.role,
      registeredAt: a.created_at,
      hasParticipantData: a.has_participant_data,
      isSelf: a.id === admin.id,
    })),
    recent: result.recent.map((c) => ({
      userName: c.user_name,
      userEmail: c.user_email,
      byName: c.by_name,
      fromRole: c.from_role,
      toRole: c.to_role,
      changedAt: c.changed_at,
    })),
  };
}

/** Motivos con los que admin_set_role rechaza un cambio (ver 0006_admin_roles.sql). */
const ROLE_ERRORS: Record<string, () => Error> = {
  not_admin: () => new ForbiddenRequestError('Esta sección es solo para administradores.', 403),
  self_change: () => new ConflictError('No puedes cambiar tu propio rol. Pídeselo a otro administrador.', 'self_change'),
  user_not_found: () => new NotFoundError('No encontramos esta cuenta.'),
  no_participant_data: () => new ConflictError(
    'Esta cuenta se creó solo como administradora y no tiene datos de participante: no puede pasar a participante.',
    'no_participant_data',
  ),
  last_admin: () => new ConflictError('Debe quedar al menos un administrador.', 'last_admin'),
};

/**
 * Da o quita el rol de administrador. Las reglas (quien cambia es admin, no a sí
 * mismo, nunca cero administradores) se comprueban en la base, en la misma
 * transacción que el cambio. El rol se lee de la base en cada petición, así que
 * el cambio vale desde la siguiente petición de esa cuenta, sin cerrar su sesión.
 */
export async function changeRole(id: string, body: unknown, admin: AdminRecord): Promise<{ ok: true }> {
  const { role } = parseInput(UpdateRoleRequest, body);
  if (!UUID.test(id)) throw new NotFoundError('No encontramos esta cuenta.');
  if (id === admin.id) throw ROLE_ERRORS.self_change();
  try {
    await adminRepository.setRole(admin.id, id, role);
  } catch (error) {
    const reason = error instanceof SupabaseRestError ? ROLE_ERRORS[error.message] : undefined;
    throw reason ? reason() : error;
  }
  return { ok: true };
}
