import { z } from 'zod';
import { CareerRecommendation } from './career';
import { ACADEMIC_STAGES, RIASEC_DIMENSIONS, RiasecDimension } from './common';

// Contratos del panel de administración (/api/admin/*). Todos exigen una sesión con rol «admin».

const Count = z.number().int().nonnegative();

/** Cuenta con rol administrador (no es participante: no tiene etapa ni test). */
export const AdminUser = z.object({ name: z.string(), email: z.string() });
export type AdminUser = z.infer<typeof AdminUser>;

export const ASSESSMENT_STATUSES = ['not_started', 'in_progress', 'abandoned', 'completed'] as const;
export const EMAIL_STATUSES = ['sent', 'failed', 'pending'] as const;

// -----------------------------------------------------------------------------
// Filtros (query string). Un valor vacío equivale a no filtrar.
// -----------------------------------------------------------------------------

const blank = <S extends z.ZodType>(schema: S) =>
  z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? undefined : v), schema.optional());
const Day = z.iso.date({ error: 'Fecha inválida.' });

/** Filtros demográficos: estadísticas RIASEC y análisis por pregunta. */
export const AdminStatsFilters = z.object({
  stage: blank(z.enum(ACADEMIC_STAGES, { error: 'Etapa académica inválida.' })),
  province: blank(z.string().max(80)),
  canton: blank(z.string().max(80)),
});
export type AdminStatsFilters = z.infer<typeof AdminStatsFilters>;

/** Filtros de la tabla de participantes y de la exportación. */
export const AdminParticipantFilters = AdminStatsFilters.extend({
  q: blank(z.string().trim().max(120)),
  code: blank(z.string().trim().toUpperCase().regex(/^[RIASEC]{1,3}$/, 'El código RIASEC tiene de una a tres letras: R, I, A, S, E, C.')),
  status: blank(z.enum(ASSESSMENT_STATUSES)),
  email: blank(z.enum([...EMAIL_STATUSES, 'unsent'])),
  from: blank(Day),
  to: blank(Day),
});
export type AdminParticipantFilters = z.infer<typeof AdminParticipantFilters>;

export const ADMIN_PAGE_SIZE = 25;
const Page = z.coerce.number().int().min(1).max(100_000).catch(1);
export const AdminParticipantsQuery = AdminParticipantFilters.extend({ page: Page });
export const AdminPageQuery = z.object({ page: Page });

export const AdminExportQuery = AdminParticipantFilters.extend({
  mode: z.enum(['operativo', 'analitico'], { error: 'Modo de exportación inválido.' }),
  format: z.enum(['csv', 'xlsx', 'pdf'], { error: 'Formato de exportación inválido.' }),
});

/** GET /api/admin/report: estadísticas del panel en PDF o Excel, con los filtros demográficos. */
export const AdminReportQuery = AdminStatsFilters.extend({
  format: z.enum(['pdf', 'xlsx'], { error: 'Formato de reporte inválido.' }),
});

// -----------------------------------------------------------------------------
// GET /api/admin/overview
// -----------------------------------------------------------------------------

const DateCount = z.object({ date: z.string(), count: Count });
export const AdminOverview = z.object({
  users: Count,
  notStarted: Count,
  inProgress: Count,
  abandoned: Count,
  completed: Count,
  /** Duración del test en segundos; null si aún no hay tests con inicio registrado. */
  avgSeconds: z.number().nullable(),
  medianSeconds: z.number().nullable(),
  timedTests: Count,
  emailsSent: Count,
  emailsFailed: Count,
  emailsPending: Count,
  /** Registros de los últimos 30 días y de las últimas 12 semanas (lunes), hora de Ecuador. */
  daily: z.array(DateCount),
  weekly: z.array(DateCount),
});
export type AdminOverview = z.infer<typeof AdminOverview>;

// -----------------------------------------------------------------------------
// GET /api/admin/riasec y GET /api/admin/questions
// -----------------------------------------------------------------------------

/** Tramos de puntaje de `buckets`, en orden. */
export const SCORE_BUCKETS = ['0–19', '20–39', '40–59', '60–79', '80–100'] as const;

export const AdminRiasecStats = z.object({
  total: Count,
  ties: Count,
  topCodes: z.array(z.object({ code: z.string(), count: Count })),
  dimensions: z.array(z.object({
    dimension: RiasecDimension,
    average: z.number(),
    median: z.number(),
    min: z.number(),
    max: z.number(),
    buckets: z.array(Count).length(SCORE_BUCKETS.length),
  })),
});
export type AdminRiasecStats = z.infer<typeof AdminRiasecStats>;

const AnswerOption = z.object({ value: z.number().int(), label: z.string() });

export const AdminQuestionStats = z.object({
  total: Count,
  options: z.array(AnswerOption),
  questions: z.array(z.object({
    id: z.string(),
    position: z.number().int(),
    dimension: RiasecDimension,
    text: z.string(),
    answers: Count,
    average: z.number().nullable(),
    deviation: z.number().nullable(),
    /** Respuestas cambiadas antes de enviar el test. */
    corrected: Count,
    /** Respuestas por valor de la escala («1» → 12). */
    counts: z.record(z.string(), Count),
  })),
});
export type AdminQuestionStats = z.infer<typeof AdminQuestionStats>;

// -----------------------------------------------------------------------------
// Participantes
// -----------------------------------------------------------------------------

const Scores = z.object(Object.fromEntries(RIASEC_DIMENSIONS.map((d) => [d, z.number()])) as Record<(typeof RIASEC_DIMENSIONS)[number], z.ZodNumber>);

export const AdminParticipant = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  academicStage: z.string(),
  province: z.string(),
  canton: z.string(),
  registeredAt: z.string(),
  status: z.enum(ASSESSMENT_STATUSES),
  completedAt: z.string().nullable(),
  riasecCode: z.string().nullable(),
  scores: Scores.nullable(),
  /** null si todavía no completó el test. */
  emailStatus: z.enum(EMAIL_STATUSES).nullable(),
  emailSentAt: z.string().nullable(),
});
export type AdminParticipant = z.infer<typeof AdminParticipant>;

export const AdminParticipantsResponse = z.object({ total: Count, page: z.number().int(), items: z.array(AdminParticipant) });
export type AdminParticipantsResponse = z.infer<typeof AdminParticipantsResponse>;

export const AdminParticipantDetail = z.object({
  participant: AdminParticipant,
  /** Segundos que tardó en el test; null si no se registró el inicio. */
  durationSeconds: z.number().nullable(),
  hasTopTie: z.boolean().nullable(),
  careers: z.array(CareerRecommendation),
  options: z.array(AnswerOption),
  answers: z.array(z.object({
    position: z.number().int(),
    dimension: RiasecDimension,
    /** Texto que vio el participante, aunque la pregunta se haya editado después. */
    text: z.string(),
    value: z.number().int(),
    corrected: z.boolean(),
  })),
});
export type AdminParticipantDetail = z.infer<typeof AdminParticipantDetail>;

// -----------------------------------------------------------------------------
// Opiniones
// -----------------------------------------------------------------------------

export const AdminFeedbackResponse = z.object({
  page: z.number().int(),
  hasMore: z.boolean(),
  items: z.array(z.object({
    id: z.string(),
    message: z.string(),
    createdAt: z.string(),
    /** null si el participante borró su cuenta. */
    participant: z.object({ id: z.string(), name: z.string(), email: z.string(), riasecCode: z.string().nullable() }).nullable(),
  })),
});
export type AdminFeedbackResponse = z.infer<typeof AdminFeedbackResponse>;

// -----------------------------------------------------------------------------
// Catálogo: preguntas, opciones y perfiles de carreras
// -----------------------------------------------------------------------------

export const AdminCatalogQuestions = z.object({
  options: z.array(AnswerOption),
  questions: z.array(z.object({
    id: z.string(),
    position: z.number().int(),
    dimension: RiasecDimension,
    text: z.string(),
    /** Versiones anteriores, de la más reciente a la más antigua. */
    revisions: z.array(z.object({ text: z.string(), dimension: RiasecDimension, validFrom: z.string(), validTo: z.string() })),
  })),
});
export type AdminCatalogQuestions = z.infer<typeof AdminCatalogQuestions>;

export const UpdateQuestionRequest = z.object({
  text: z.string({ error: 'Escribe la pregunta.' }).trim().min(1, 'Escribe la pregunta.').max(500, 'La pregunta no puede superar 500 caracteres.'),
  dimension: RiasecDimension,
});
export type UpdateQuestionRequest = z.infer<typeof UpdateQuestionRequest>;

export const UpdateOptionRequest = z.object({
  label: z.string({ error: 'Escribe la etiqueta.' }).trim().min(1, 'Escribe la etiqueta.').max(80, 'La etiqueta no puede superar 80 caracteres.'),
});
export type UpdateOptionRequest = z.infer<typeof UpdateOptionRequest>;

const ProfileScore = z.number({ error: 'Cada puntaje debe ser un número entero de 0 a 100.' })
  .int('Cada puntaje debe ser un número entero de 0 a 100.')
  .min(0, 'Cada puntaje debe ser un número entero de 0 a 100.')
  .max(100, 'Cada puntaje debe ser un número entero de 0 a 100.');
/** Perfil RIASEC de una carrera: los seis puntajes o ninguno. */
export const CareerProfile = z.object({ R: ProfileScore, I: ProfileScore, A: ProfileScore, S: ProfileScore, E: ProfileScore, C: ProfileScore });
export type CareerProfile = z.infer<typeof CareerProfile>;

export const AdminCatalogCareers = z.object({
  careers: z.array(z.object({
    id: z.string(),
    name: z.string(),
    /** Código Holland que usa hoy el motor de recomendaciones. */
    engineCode: z.string().nullable(),
    profile: CareerProfile.nullable(),
  })),
});
export type AdminCatalogCareers = z.infer<typeof AdminCatalogCareers>;

export const UpdateCareerProfileRequest = z.object({ profile: CareerProfile.nullable() });
export type UpdateCareerProfileRequest = z.infer<typeof UpdateCareerProfileRequest>;

export const AdminOk = z.object({ ok: z.literal(true) });

// -----------------------------------------------------------------------------
// Roles: GET /api/admin/accounts y PATCH /api/admin/accounts/[id]/role
// -----------------------------------------------------------------------------

export const ROLES = ['user', 'admin'] as const;
export const Role = z.enum(ROLES, { error: 'Rol inválido.' });
export type Role = z.infer<typeof Role>;

export const AdminAccountsQuery = z.object({
  q: blank(z.string().trim().max(120)),
  role: blank(Role),
  page: Page,
});

export const AdminAccount = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role: Role,
  registeredAt: z.string(),
  /** Tiene etapa y consentimiento: puede volver a ser participante. */
  hasParticipantData: z.boolean(),
  /** Es la cuenta de quien consulta (no puede cambiar su propio rol). */
  isSelf: z.boolean(),
});
export type AdminAccount = z.infer<typeof AdminAccount>;

export const AdminAccountsResponse = z.object({
  total: Count,
  page: z.number().int(),
  admins: Count,
  items: z.array(AdminAccount),
  recent: z.array(z.object({
    userName: z.string(),
    userEmail: z.string(),
    byName: z.string().nullable(),
    fromRole: Role,
    toRole: Role,
    changedAt: z.string(),
  })),
});
export type AdminAccountsResponse = z.infer<typeof AdminAccountsResponse>;

export const UpdateRoleRequest = z.object({ role: Role });
export type UpdateRoleRequest = z.infer<typeof UpdateRoleRequest>;
