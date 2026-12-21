'use client';
import { useState, type ReactNode } from 'react';
import { RIASEC_LABELS, type RiasecDimension } from '@brujula/core';
import places from '../../data/ecuador.json';
import { ACADEMIC_STAGES, type AdminParticipant } from '../../contracts';
import { adminGateway, formatNumber, toQuery, type Filters } from '../../lib/admin';

// Piezas comunes del panel de administración.

export function PageHeading({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return <header className="adm-heading"><div><h1>{title}</h1>{children ? <p>{children}</p> : null}</div>{actions}</header>;
}

/** Error con reintento, primera carga o el contenido (atenuado mientras se actualiza). */
export function Load<T>({ state, children }: {
  state: { data: T | null; error: string; loading: boolean; reload: () => void };
  children: (data: T) => ReactNode;
}) {
  if (state.error) return <div className="adm-panel adm-empty" role="alert"><p>{state.error}</p><button className="adm-button" onClick={state.reload}>Reintentar</button></div>;
  if (!state.data) return <p className="adm-loading" role="status">Cargando…</p>;
  return <div className={state.loading ? 'adm-busy' : undefined} aria-busy={state.loading}>{children(state.data)}</div>;
}

export function Panel({ title, hint, actions, children }: { title: string; hint?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return <section className="adm-panel"><div className="adm-panel-heading"><div><h2>{title}</h2>{hint ? <p>{hint}</p> : null}</div>{actions}</div>{children}</section>;
}

export function Tile({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return <div className="adm-tile"><dt>{label}</dt><dd>{value}</dd>{hint ? <dd className="adm-tile-hint">{hint}</dd> : null}</div>;
}

export function Segmented<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (value: T) => void;
}) {
  return <div className="adm-segmented" role="group" aria-label={label}>{options.map(([key, text]) =>
    <button key={key} type="button" aria-pressed={key === value} onClick={() => onChange(key)}>{text}</button>)}</div>;
}

/** Descarga el reporte de estadísticas (PDF o Excel) con los filtros de etapa y lugar aplicados. */
export function ReportButtons({ filters = {} }: { filters?: Filters }) {
  const { stage, province, canton } = filters;
  const href = (format: 'pdf' | 'xlsx') => `/api/admin/report${toQuery({ stage, province, canton, format })}`;
  return <div className="adm-actions">
    <a className="adm-button" href={href('pdf')} download>Reporte PDF</a>
    <a className="adm-button" href={href('xlsx')} download>Reporte Excel</a>
  </div>;
}

// -----------------------------------------------------------------------------
// Filtros
// -----------------------------------------------------------------------------

/** Etapa, provincia y cantón: combinables. Cambiar la provincia quita el cantón. */
export function PlaceFilters({ filters, onChange }: { filters: Filters; onChange: (patch: Filters) => void }) {
  const cantons = places.provinces.find((p) => p.name === filters.province)?.cantons ?? [];
  return <>
    <label>Etapa académica<select value={filters.stage ?? ''} onChange={(e) => onChange({ stage: e.target.value })}>
      <option value="">Todas</option>{ACADEMIC_STAGES.map((s) => <option key={s}>{s}</option>)}</select></label>
    <label>Provincia<select value={filters.province ?? ''} onChange={(e) => onChange({ province: e.target.value, canton: '' })}>
      <option value="">Todas</option>{places.provinces.map((p) => <option key={p.name}>{p.name}</option>)}</select></label>
    <label>Cantón<select value={filters.canton ?? ''} disabled={!filters.province} onChange={(e) => onChange({ canton: e.target.value })}>
      <option value="">Todos</option>{cantons.map((c) => <option key={c}>{c}</option>)}</select></label>
  </>;
}

/** Fila de filtros demográficos de las páginas de estadísticas. */
export function StatsFilters({ filters, onChange, total }: { filters: Filters; onChange: (filters: Filters) => void; total?: number }) {
  const active = Object.values(filters).some(Boolean);
  return <div className="adm-filters">
    <PlaceFilters filters={filters} onChange={(patch) => onChange({ ...filters, ...patch })}/>
    {active ? <button className="adm-link" onClick={() => onChange({})}>Quitar filtros</button> : null}
    {total !== undefined ? <p className="adm-count" role="status">{total === 1 ? '1 test completado' : `${formatNumber(total)} tests completados`}</p> : null}
  </div>;
}

// -----------------------------------------------------------------------------
// Estados y reenvío de correo
// -----------------------------------------------------------------------------

export const STATUS_LABELS: Record<AdminParticipant['status'], string> = {
  not_started: 'Sin empezar', in_progress: 'En curso', abandoned: 'Abandonado', completed: 'Completado',
};
export const EMAIL_LABELS = { sent: 'Enviado', failed: 'Fallido', pending: 'Pendiente' } as const;
const EMAIL_MARKS = { sent: '✓', failed: '!', pending: '…' } as const;

export function EmailStatus({ status }: { status: AdminParticipant['emailStatus'] }) {
  if (!status) return <span className="adm-muted">—</span>;
  return <span className={`adm-status adm-status-${status}`}><span aria-hidden="true">{EMAIL_MARKS[status]}</span>{EMAIL_LABELS[status]}</span>;
}

/** Reenvía el perfil a un participante y muestra el resultado junto al botón. */
export function ResendButton({ participant, onSent }: { participant: Pick<AdminParticipant, 'id' | 'name' | 'emailStatus'>; onSent?: () => void }) {
  const [state, setState] = useState<{ status: 'idle' | 'sending' | 'sent'; error: string }>({ status: 'idle', error: '' });
  async function send() {
    setState({ status: 'sending', error: '' });
    try {
      await adminGateway.resendMail(participant.id);
      setState({ status: 'sent', error: '' });
      onSent?.();
    } catch (error) {
      setState({ status: 'idle', error: error instanceof Error ? error.message : 'No se pudo reenviar el correo.' });
    }
  }
  if (state.status === 'sent') return <span className="adm-status adm-status-sent" role="status"><span aria-hidden="true">✓</span>Enviado</span>;
  return <span className="adm-resend">
    <button className="adm-button adm-button-small" onClick={send} disabled={state.status === 'sending'} aria-label={`Reenviar el correo a ${participant.name}`}>
      {state.status === 'sending' ? 'Enviando…' : participant.emailStatus === 'sent' ? 'Reenviar correo' : 'Enviar correo'}</button>
    {state.error ? <span className="adm-error" role="alert">{state.error}</span> : null}
  </span>;
}

// -----------------------------------------------------------------------------
// Gráficos (una sola serie en lima; el detalle aparece al pasar el cursor o enfocar)
// -----------------------------------------------------------------------------

/** Escala «redonda» para el eje: 0, mitad y máximo enteros. */
export function niceMax(value: number): number {
  if (value <= 2) return 2;
  const power = 10 ** Math.floor(Math.log10(value));
  for (const step of [1, 2, 4, 6, 8, 10]) if (value <= step * power) return Math.max(2, step * power);
  return value;
}

export interface Column { label: string; value: number; tip: string }

/** Columnas con eje Y de tres marcas. `every` indica cada cuántas columnas se rotula el eje X. */
export function Columns({ data, label, every = 1, max, unit = '' }: { data: Column[]; label: string; every?: number; max?: number; unit?: string }) {
  const top = max ?? niceMax(Math.max(0, ...data.map((d) => d.value)));
  return <div className="adm-columns" role="group" aria-label={label}>
    <div className="adm-axis" aria-hidden="true">{[top, top / 2, 0].map((t) => <span key={t}>{formatNumber(t)}{unit}</span>)}</div>
    <div className="adm-plot">{data.map((d, i) => <div key={d.label} className="adm-column" tabIndex={0} data-tip={d.tip} aria-label={d.tip} role="img"
      data-edge={i < data.length * 0.15 ? 'start' : i >= data.length * 0.85 ? 'end' : undefined}>
      <span className="adm-column-bar" style={{ height: `${(d.value / top) * 100}%` }}/>
      {/* Se rotula contando desde el final para que el último dato siempre tenga fecha. */}
      {(data.length - 1 - i) % every === 0 ? <span className="adm-column-label" aria-hidden="true">{d.label}</span> : null}
    </div>)}</div>
  </div>;
}

export const dimensionName = (d: RiasecDimension) => `${d} · ${RIASEC_LABELS[d]}`;
