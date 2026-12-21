import { RIASEC_LABELS } from '@brujula/core';
import { AdminReportQuery, SCORE_BUCKETS, type AdminStatsFilters } from '../../contracts';
import { adminRepository } from '../../db/repositories/admin.repository';
import { parseInput } from '../validators/parse';
import { toXlsxBook, type Cell, type Table } from './admin-export';
import { toPdf, type PdfSection } from './admin-pdf';

// Reporte de estadísticas del panel (Resumen, Perfil vocacional y Análisis de
// preguntas) en PDF o Excel, con los filtros de etapa, provincia y cantón.

const ZONE = 'America/Guayaquil';
const number = (value: number, digits = 0) => new Intl.NumberFormat('es-EC', { maximumFractionDigits: digits }).format(value);
const percent = (part: number, total: number) => (total ? `${number((part / total) * 100, 1)} %` : '—');

/** «12 min», «1 h 5 min», «45 s» o «—» si no hay datos. */
export function durationText(seconds: number | null): string {
  if (seconds === null) return '—';
  if (seconds < 60) return `${Math.round(seconds)} s`;
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

export function filtersText({ stage, province, canton }: AdminStatsFilters): string {
  const parts = [stage && `Etapa: ${stage}`, province && `Provincia: ${province}`, canton && `Cantón: ${canton}`].filter(Boolean);
  return parts.length ? `Filtros: ${parts.join(' · ')}` : 'Filtros: ninguno (todos los participantes)';
}

const now = () => new Date().toLocaleString('es-EC', { timeZone: ZONE, dateStyle: 'long', timeStyle: 'short' });
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: ZONE });

export async function exportStatsReport(query: unknown): Promise<{ file: Buffer; filename: string; contentType: string }> {
  const { format, ...filters } = parseInput(AdminReportQuery, query);
  const [overview, riasec, questions] = await Promise.all([
    adminRepository.overview(),
    adminRepository.riasecStats(filters),
    adminRepository.questionStats(filters),
  ]);
  const filterLine = filtersText(filters);
  const filtered = filterLine !== filtersText({});

  const started = overview.users - overview.notStarted;
  const summary: Table = {
    headers: ['Indicador', 'Valor'],
    rows: [
      ['Usuarios registrados', overview.users],
      ['Sin empezar el test', overview.notStarted],
      ['Test en curso', overview.inProgress],
      ['Test abandonado (más de 24 h sin terminar)', overview.abandoned],
      ['Tests completados', overview.completed],
      ['Tasa de finalización (de quienes empezaron)', percent(overview.completed, started)],
      ['Tiempo promedio del test', durationText(overview.avgSeconds)],
      ['Mediana del tiempo del test', durationText(overview.medianSeconds)],
      ['Tests con tiempo medido', overview.timedTests],
      ['Correos enviados', overview.emailsSent],
      ['Correos fallidos', overview.emailsFailed],
      ['Correos pendientes', overview.emailsPending],
    ],
  };
  const dimensions: Table = {
    headers: ['Dimensión', 'Promedio', 'Mediana', 'Mínimo', 'Máximo', ...SCORE_BUCKETS.map((b) => `Tramo ${b}`)],
    rows: riasec.dimensions.map((d) => [`${d.dimension} · ${RIASEC_LABELS[d.dimension]}`, d.average, d.median, d.min, d.max, ...d.buckets]),
  };
  const codes: Table = {
    headers: ['Código RIASEC', 'Tests', '% de los tests'],
    rows: riasec.topCodes.map((c) => [c.code, c.count, percent(c.count, riasec.total)]),
  };
  const options = questions.options;
  const questionTable: Table = {
    headers: ['N.º', 'Pregunta', 'Dimensión', 'Respuestas', 'Promedio', 'Desv. estándar', 'Corregidas',
      ...options.map((o) => `${o.value} · ${o.label}`)],
    rows: questions.questions.map((q): Cell[] => [q.position, q.text, RIASEC_LABELS[q.dimension], q.answers, q.average, q.deviation, q.corrected,
      ...options.map((o) => q.counts[String(o.value)] ?? 0)]),
  };

  const title = 'Reporte de estadísticas · Brújula';
  const scopeNote = filtered ? 'El resumen general cuenta a todos los participantes; los filtros se aplican al perfil vocacional y a las preguntas.' : undefined;

  if (format === 'xlsx') {
    const info: Table = { headers: ['Reporte', title], rows: [['Generado', now()], ['Filtros', filterLine.replace(/^Filtros: /, '')], ['Tests en el análisis', riasec.total], ...(scopeNote ? [['Nota', scopeNote] as Cell[]] : [])] };
    return {
      file: toXlsxBook([
        { name: 'Reporte', table: info },
        { name: 'Resumen general', table: summary },
        { name: 'Perfil RIASEC', table: dimensions },
        { name: 'Códigos frecuentes', table: codes },
        { name: 'Preguntas', table: questionTable },
      ]),
      filename: `brujula-reporte-${today()}.xlsx`,
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    };
  }

  const sections: PdfSection[] = [
    { heading: 'Resumen general', note: scopeNote, table: summary, widths: [3, 1], numeric: [1] },
    { heading: 'Perfil vocacional por dimensión', note: `Puntajes de 0 a 100 en ${number(riasec.total)} tests completados; los tramos cuentan tests.`, table: dimensions, numeric: [1, 2, 3, 4, 5, 6, 7, 8, 9] },
    { heading: 'Códigos RIASEC más frecuentes', note: riasec.ties ? `${riasec.ties === 1 ? '1 test tiene' : `${number(riasec.ties)} tests tienen`} empate entre sus dimensiones principales.` : undefined, table: codes, widths: [2, 1, 1], numeric: [1, 2] },
    { heading: 'Análisis por pregunta', note: 'Respuestas por valor de la escala. «Corregidas» son respuestas cambiadas antes de enviar el test.', table: questionTable,
      widths: [2.2, 22, 6, 5, 4.5, 5, 5, ...options.map(() => 4.5)], numeric: [0, 3, 4, 5, 6, ...options.map((_, i) => 7 + i)] },
  ];
  return {
    file: await toPdf({ title, meta: [`Generado: ${now()}`, filterLine, `Tests completados en el análisis: ${number(riasec.total)}`], sections, landscape: true }),
    filename: `brujula-reporte-${today()}.pdf`,
    contentType: 'application/pdf',
  };
}
