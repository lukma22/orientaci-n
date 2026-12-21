import { describe, expect, it, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';

const repo = vi.hoisted(() => ({
  overview: vi.fn(async () => ({
    users: 10, notStarted: 2, inProgress: 1, abandoned: 1, completed: 6, avgSeconds: 754, medianSeconds: 700, timedTests: 4,
    emailsSent: 5, emailsFailed: 1, emailsPending: 0, daily: [], weekly: [],
  })),
  riasecStats: vi.fn(async () => ({
    total: 6, ties: 1, topCodes: [{ code: 'SIA', count: 3 }],
    dimensions: (['R', 'I', 'A', 'S', 'E', 'C'] as const).map((dimension) => ({ dimension, average: 50.5, median: 50, min: 10, max: 90, buckets: [1, 1, 2, 1, 1] })),
  })),
  questionStats: vi.fn(async () => ({
    total: 6, options: [{ value: 1, label: 'Nada' }, { value: 2, label: 'Poco' }, { value: 3, label: 'Mucho' }],
    questions: Array.from({ length: 36 }, (_, i) => ({
      id: `q${i}`, position: i + 1, dimension: 'S' as const, text: `Pregunta número ${i + 1} con un texto bastante largo para comprobar que se parte en varias líneas dentro de su columna`,
      answers: 6, average: 2.1, deviation: 0.7, corrected: 1, counts: { 1: 1, 2: 3, 3: 2 },
    })),
  })),
  participants: vi.fn(async () => ({ total: 1, items: [{
    id: 'p1', full_name: 'Ana Pérez', email: 'ana@x.ec', registered_at: '2026-12-10T15:00:00Z', assessment_id: 'a1', status: 'completed',
    academic_stage: 'Bachillerato', province: 'Pichincha', canton: 'Quito', score_r: 1, score_i: 2, score_a: 3, score_s: 4, score_e: 5, score_c: 6,
    riasec_code: 'CES', has_top_tie: false, started_at: null, completed_at: '2026-12-10T15:20:00Z', email_sent_at: null, email_status: 'sent',
  }] })),
}));
vi.mock('../../db/repositories/admin.repository', () => ({ adminRepository: repo }));
const { exportStatsReport, durationText } = await import('./admin-report');
const { exportParticipants } = await import('./admin.service');

/** Nombres de las hojas de un XLSX sin comprimir (zip método 0). */
const sheetNames = (file: Buffer) => [...file.toString('utf8').matchAll(/<sheet name="([^"]+)"/g)].map((m) => m[1]);

describe('reporte de estadísticas', () => {
  it('Excel: una hoja por sección', async () => {
    const { file, filename, contentType } = await exportStatsReport({ format: 'xlsx', stage: 'Bachillerato' });
    expect(filename).toMatch(/^brujula-reporte-\d{4}-\d{2}-\d{2}\.xlsx$/);
    expect(contentType).toContain('spreadsheetml');
    expect(sheetNames(file)).toEqual(['Reporte', 'Resumen general', 'Perfil RIASEC', 'Códigos frecuentes', 'Preguntas']);
    expect(file.toString('utf8')).toContain('Etapa: Bachillerato');
    expect(repo.riasecStats).toHaveBeenLastCalledWith({ stage: 'Bachillerato' });
  });

  it('PDF: válido, con varias páginas cuando no cabe', async () => {
    const { file, contentType } = await exportStatsReport({ format: 'pdf' });
    expect(contentType).toBe('application/pdf');
    const pdf = await PDFDocument.load(file);
    expect(pdf.getPageCount()).toBeGreaterThan(1);
    expect(pdf.getTitle()).toContain('Reporte de estadísticas');
  });

  it('rechaza formatos desconocidos', async () => {
    await expect(exportStatsReport({ format: 'docx' })).rejects.toThrow();
  });

  it('formatea el tiempo del test', () => {
    expect([durationText(null), durationText(42), durationText(754), durationText(3900)]).toEqual(['—', '42 s', '13 min', '1 h 5 min']);
  });
});

describe('participantes en PDF', () => {
  it('modo operativo: PDF válido', async () => {
    const { file, filename } = await exportParticipants({ mode: 'operativo', format: 'pdf' });
    expect(filename).toMatch(/\.pdf$/);
    expect((await PDFDocument.load(file)).getPageCount()).toBe(1);
  });
  it('modo anonimizado: no se ofrece en PDF', async () => {
    await expect(exportParticipants({ mode: 'analitico', format: 'pdf' })).rejects.toMatchObject({ name: 'ValidationError' });
  });
});
