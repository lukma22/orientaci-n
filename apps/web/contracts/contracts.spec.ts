import { describe, expect, it } from 'vitest';
import { CONSENT_VERSION, profileFromScores } from '@brujula/core';
import {
  AdminAssessmentsQuery,
  CareerRecommendation,
  CareersResponse,
  FeedbackRequest,
  LoginRequest,
  MyAssessmentResponse,
  QuestionnaireResponse,
  RegisterRequest,
  SessionResponse,
  SubmitAssessmentRequest,
  SubmitAssessmentResponse,
  firstIssueMessage,
} from './index';

const register = {
  name: '  Ana ',
  email: '  Ana.Perez@Example.EC ',
  password: 'secreta123',
  academicStage: 'Bachillerato',
  province: 'PICHINCHA',
  canton: 'QUITO',
  consentAccepted: true,
  consentVersion: CONSENT_VERSION,
};
const message = (schema: { safeParse: (d: unknown) => { success: boolean; error?: unknown } }, data: unknown) => {
  const r = schema.safeParse(data) as ReturnType<typeof RegisterRequest.safeParse>;
  return r.success ? null : firstIssueMessage(r.error);
};
const profile = profileFromScores({ R: 100, I: 75, A: 0, S: 25, E: 50, C: 0 });

describe('RegisterRequest', () => {
  it('normaliza correo y nombre; provincia y cantón son opcionales', () => {
    const r = RegisterRequest.parse(register);
    expect([r.email, r.name]).toEqual(['ana.perez@example.ec', 'Ana']);
    const { province: _p, canton: _c, ...rest } = register;
    expect(RegisterRequest.parse(rest)).toMatchObject({ province: '', canton: '' });
  });
  it.each([
    [{ consentAccepted: false }, /aceptar el tratamiento/],
    [{ consentVersion: 'vieja' }, /consentimiento cambió/],
    [{ email: 'no-es-correo' }, /Correo electrónico inválido/],
    [{ password: 'corta' }, /al menos 8/],
    [{ password: 'x'.repeat(73) }, /72/],
    [{ name: '   ' }, /Nombre inválido/],
    [{ academicStage: 'Doctorado' }, /Etapa académica inválida/],
    [{ province: '', canton: 'QUITO' }, /provincia del cantón/],
  ])('rechaza %o', (patch, expected) => {
    expect(message(RegisterRequest, { ...register, ...patch })).toMatch(expected);
  });
});

describe('LoginRequest', () => {
  it('normaliza el correo y exige contraseña', () => {
    expect(LoginRequest.parse({ email: 'A@B.EC', password: 'x' }).email).toBe('a@b.ec');
    expect(LoginRequest.parse({ email: 'a@b.ec', password: 'x' }).remember).toBe(false);
    expect(LoginRequest.parse({ email: 'a@b.ec', password: 'x', remember: true }).remember).toBe(true);
    expect(message(LoginRequest, { email: 'a@b.ec', password: '' })).toMatch(/contraseña/);
  });
});

describe('SubmitAssessmentRequest', () => {
  it('solo acepta respuestas (los datos del participante salen de su perfil)', () => {
    expect(SubmitAssessmentRequest.parse({ answers: { riasec_01: '3' }, email: 'ignorado@x.ec' })).toEqual({ answers: { riasec_01: '3' } });
    expect(message(SubmitAssessmentRequest, { answers: 'texto' })).toMatch(/Respuestas inválidas/);
    expect(message(SubmitAssessmentRequest, null)).toBeTruthy();
  });
});

describe('respuestas del servidor', () => {
  const result = { assessmentId: 'a', profile, recommendedCareers: ['derecho'], completedAt: new Date().toISOString() };
  it('acepta el perfil de @brujula/core', () => {
    expect(SubmitAssessmentResponse.parse({ ...result, mailSent: false }).profile.code).toBe('RIE');
    expect(MyAssessmentResponse.parse({ assessment: result }).assessment?.assessmentId).toBe('a');
    expect(MyAssessmentResponse.parse({ assessment: null }).assessment).toBeNull();
  });
  it('rechaza puntajes fuera de rango', () => {
    const bad = { ...result, profile: { ...profile, riasec: { ...profile.riasec, R: 140 } }, mailSent: false };
    expect(SubmitAssessmentResponse.safeParse(bad).success).toBe(false);
  });
  it('el detalle de carreras es opcional y se valida cuando llega', () => {
    expect(MyAssessmentResponse.parse({ assessment: result }).assessment?.careers).toEqual([]);
    const career = {
      slug: 'derecho', name: 'Derecho', family: { code: 'FP-05', name: 'Ciencias Jurídicas, Sociales y Humanidades' },
      hollandCode: 'EIS', occupation: 'Abogado', ciuo: '2611', description: 'Texto.', matchScore: 82,
      components: { interests: 82, families: null, aptitudes: null, environments: null },
      sharedDimensions: ['E', 'S'], levels: ['TERCER NIVEL DE GRADO'], institutionCount: 8, institutions: ['U'], offeredInProvince: true,
      reference: { university: 'U', level: 'TERCER NIVEL DE GRADO', province: 'PICHINCHA', canton: 'QUITO',
        incomeZone: 'Cantón', incomeP25: 600, incomeP50: 900, incomeP75: 1300, incomeRecords: 120, source: 'IESS (marzo de 2025)' },
    };
    expect(CareersResponse.parse({ careers: [career] }).careers[0].family.code).toBe('FP-05');
    expect(CareerRecommendation.safeParse({ ...career, matchScore: 120 }).success).toBe(false);
    expect(CareerRecommendation.safeParse({ ...career, family: { code: 'FP-09', name: 'x' } }).success).toBe(false);
  });
  it('sesión con y sin usuario', () => {
    expect(SessionResponse.parse({ user: null, admin: null, hasAssessment: false }).user).toBeNull();
    const user = { name: 'Ana', email: 'a@b.ec', academicStage: 'Bachillerato', province: '', canton: '' };
    expect(SessionResponse.parse({ user, admin: null, hasAssessment: true }).user?.name).toBe('Ana');
  });
  it('cuestionario', () => {
    expect(QuestionnaireResponse.safeParse({ code: 'riasec36', version: 1, options: [{ value: 1, label: 'Nada' }], questions: [] }).success).toBe(false);
  });
});

describe('otros contratos', () => {
  it('opinión', () => {
    expect(FeedbackRequest.parse({ message: ' Muy útil ' })).toEqual({ message: 'Muy útil' });
    expect(FeedbackRequest.safeParse({ message: 'x'.repeat(1201) }).success).toBe(false);
  });
  it('paginación admin con límites', () => {
    expect(AdminAssessmentsQuery.parse({})).toEqual({ limit: 100, offset: 0 });
    expect(AdminAssessmentsQuery.parse({ limit: '9999', offset: '-5' })).toEqual({ limit: 500, offset: 0 });
  });
});
