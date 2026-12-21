'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { RIASEC_LABELS } from '@brujula/core';
import { ADMIN_PAGE_SIZE, AdminParticipantDetail, AdminParticipantsResponse, ASSESSMENT_STATUSES, EMAIL_STATUSES, RIASEC_DIMENSIONS } from '../../contracts';
import { formatDate, formatDateTime, formatDuration, formatNumber, toQuery, useAdminData, type Filters } from '../../lib/admin';
import { EMAIL_LABELS, EmailStatus, Load, PageHeading, Panel, PlaceFilters, ResendButton, Segmented, STATUS_LABELS } from './ui';

// -----------------------------------------------------------------------------
// Tabla con filtros (guardados en la URL: se conservan al volver de una ficha)
// -----------------------------------------------------------------------------

export function Participants() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const query = params.toString();
  const filters: Filters = Object.fromEntries(params);
  const page = Math.max(1, Number(filters.page) || 1);
  const state = useAdminData(`participants${query ? `?${query}` : ''}`, AdminParticipantsResponse);
  const [exporting, setExporting] = useState(false);

  // Parte de la URL real: dos cambios seguidos no se pisan aunque React no haya vuelto a pintar.
  const update = useCallback((patch: Filters) => {
    const current = Object.fromEntries(new URLSearchParams(window.location.search));
    const next = toQuery({ ...current, page: undefined, ...patch });
    window.history.replaceState(null, '', `${pathname}${next}`);
  }, [pathname]);

  const active = Object.entries(filters).some(([key, value]) => key !== 'page' && value);
  return <>
    <PageHeading title="Participantes" actions={<button className="adm-button" aria-expanded={exporting} onClick={() => setExporting((v) => !v)}>Exportar</button>}>
      Busca, revisa cada perfil y exporta los datos.</PageHeading>
    {exporting ? <ExportPanel filters={filters}/> : null}
    <div className="adm-filters">
      <DebouncedInput label="Nombre o correo" value={filters.q ?? ''} onChange={(q) => update({ q })} maxLength={120}/>
      <PlaceFilters filters={filters} onChange={update}/>
      <DebouncedInput label="Código RIASEC" value={filters.code ?? ''} onChange={(code) => update({ code })} maxLength={3} placeholder="SIA o S" short
        clean={(v) => v.toUpperCase().replace(/[^RIASEC]/g, '')}/>
      <label>Test<select value={filters.status ?? ''} onChange={(e) => update({ status: e.target.value })}><option value="">Todos</option>
        {ASSESSMENT_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}</select></label>
      <label>Correo<select value={filters.email ?? ''} onChange={(e) => update({ email: e.target.value })}><option value="">Todos</option><option value="unsent">Sin enviar</option>
        {EMAIL_STATUSES.map((s) => <option key={s} value={s}>{EMAIL_LABELS[s]}</option>)}</select></label>
      <label>Registro desde<input type="date" value={filters.from ?? ''} max={filters.to} onChange={(e) => update({ from: e.target.value })}/></label>
      <label>Registro hasta<input type="date" value={filters.to ?? ''} min={filters.from} onChange={(e) => update({ to: e.target.value })}/></label>
      {active ? <button className="adm-link" onClick={() => router.replace(pathname)}>Quitar filtros</button> : null}
    </div>
    <Load state={state}>{({ items, total }) => {
      const pages = Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE));
      return <section className="adm-panel">
        <p className="adm-count" role="status">{total === 1 ? '1 participante' : `${formatNumber(total)} participantes`}</p>
        {items.length ? <div className="adm-table-scroll"><table className="adm-table">
          <thead><tr><th>Participante</th><th>Etapa</th><th>Ubicación</th><th>Registro</th><th>Test</th><th>Código</th><th>Correo</th></tr></thead>
          <tbody>{items.map((p) => <tr key={p.id}>
            <td><Link href={`/admin/participantes/${p.id}`}>{p.name}</Link><small>{p.email}</small></td><td>{p.academicStage}</td>
            <td>{p.province ? <>{p.canton || p.province}{p.canton ? <small>{p.province}</small> : null}</> : <span className="adm-muted">—</span>}</td>
            <td className="adm-nowrap">{formatDate(p.registeredAt)}</td><td>{STATUS_LABELS[p.status]}</td><td>{p.riasecCode ?? <span className="adm-muted">—</span>}</td><td><EmailStatus status={p.emailStatus}/></td></tr>)}</tbody>
        </table></div> : <p className="adm-empty">{active ? 'Nadie cumple estos filtros.' : 'Todavía no hay participantes registrados.'}</p>}
        {pages > 1 ? <Pager page={page} last={pages} onChange={(n) => { update({ page: n > 1 ? String(n) : undefined }); window.scrollTo(0, 0); }}/> : null}
      </section>;
    }}</Load>
  </>;
}

export function Pager({ page, last, onChange }: { page: number; last?: number; onChange: (page: number) => void }) {
  return <nav className="adm-pager" aria-label="Páginas"><button className="adm-button adm-button-small" disabled={page <= 1} onClick={() => onChange(page - 1)}>Anterior</button>
    <span>Página {page}{last ? ` de ${last}` : ''}</span><button className="adm-button adm-button-small" disabled={last !== undefined && page >= last} onClick={() => onChange(page + 1)}>Siguiente</button></nav>;
}

/** Campo que espera a que se deje de escribir antes de buscar. */
export function DebouncedInput({ label, value, onChange, clean = (v) => v, short, ...input }: {
  label: string; value: string; onChange: (value: string) => void; clean?: (value: string) => string; short?: boolean; maxLength: number; placeholder?: string;
}) {
  const [text, setText] = useState(value);
  const sent = useRef(value);
  useEffect(() => { if (value !== sent.current) { sent.current = value; setText(value); } }, [value]);
  useEffect(() => {
    if (text.trim() === sent.current) return;
    const id = setTimeout(() => { sent.current = text.trim(); onChange(sent.current); }, 300);
    return () => clearTimeout(id);
  }, [text, onChange]);
  return <label className={short ? 'adm-short' : undefined}>{label}<input type="search" value={text} onChange={(e) => setText(clean(e.target.value))} {...input}/></label>;
}

function ExportPanel({ filters }: { filters: Filters }) {
  const [mode, setMode] = useState<'operativo' | 'analitico'>('operativo');
  const { page: _page, ...applied } = filters;
  const ignored = mode === 'analitico' && (['q', 'status', 'email', 'from', 'to'] as const).some((key) => applied[key]);
  const href = (format: string) => `/api/admin/export${toQuery({ ...applied, mode, format })}`;
  return <Panel title="Exportar datos" actions={<Segmented label="Modo de exportación" value={mode} onChange={setMode} options={[['operativo', 'Operativo'], ['analitico', 'Anonimizado']]}/>}>
    <p className="adm-text">{mode === 'operativo'
      ? 'Incluye nombre y correo, para dar seguimiento. Contiene datos personales: compártelo solo con quien deba verlos. Usa los filtros aplicados abajo.'
      : 'Sin nombre, correo ni fecha exacta: un ID, etapa, ubicación, mes, las 36 respuestas y los puntajes. Solo incluye tests completados y usa los filtros de etapa, provincia, cantón y código.'}</p>
    {mode === 'analitico' ? <p className="adm-text">En cantones con muy pocos participantes, la combinación de etapa y lugar podría identificar a alguien. Revísalo antes de compartir el archivo.</p> : null}
    {ignored ? <p className="adm-notice">Los demás filtros aplicados no se usan en este modo, para no identificar a quienes salen en el archivo.</p> : null}
    <div className="adm-actions"><a className="adm-button adm-button-primary" href={href('xlsx')} download>Descargar Excel</a><a className="adm-button" href={href('csv')} download>Descargar CSV</a>
      {mode === 'operativo' ? <a className="adm-button" href={href('pdf')} download>Descargar PDF</a> : null}</div>
  </Panel>;
}

// -----------------------------------------------------------------------------
// Ficha de un participante
// -----------------------------------------------------------------------------

export function ParticipantDetail({ id }: { id: string }) {
  const router = useRouter();
  const state = useAdminData(`participants/${id}`, AdminParticipantDetail);
  return <>
    <button className="adm-link adm-back" onClick={() => (window.history.length > 1 ? router.back() : router.push('/admin/participantes'))}>← Volver</button>
    <Load state={state}>{({ participant: p, durationSeconds, hasTopTie, careers, options, answers }) => <>
      <PageHeading title={p.name} actions={p.status === 'completed' ? <ResendButton participant={p} onSent={state.reload}/> : null}>{p.email}</PageHeading>
      <dl className="adm-facts">
        <div><dt>Etapa académica</dt><dd>{p.academicStage}</dd></div>
        <div><dt>Ubicación</dt><dd>{[p.canton, p.province].filter(Boolean).join(', ') || 'Sin preferencia'}</dd></div>
        <div><dt>Registro</dt><dd>{formatDateTime(p.registeredAt)}</dd></div>
        <div><dt>Test</dt><dd>{STATUS_LABELS[p.status]}{p.completedAt ? ` · ${formatDateTime(p.completedAt)}` : ''}</dd></div>
        {p.status === 'completed' ? <><div><dt>Duración</dt><dd>{durationSeconds === null ? 'Sin registro' : formatDuration(durationSeconds)}</dd></div>
          <div><dt>Correo</dt><dd><EmailStatus status={p.emailStatus}/>{p.emailSentAt ? ` ${formatDateTime(p.emailSentAt)}` : ''}</dd></div></> : null}
      </dl>
      {p.scores ? <>
        <div className="adm-grid">
          <Panel title={`Perfil ${p.riasecCode}`} hint={hasTopTie ? 'Hay empate entre sus dimensiones principales.' : 'Puntaje de 0 a 100.'}>
            <ul className="adm-bars">{RIASEC_DIMENSIONS.map((d) => <li key={d}><span>{d} · {RIASEC_LABELS[d]}</span><span className="adm-bar"><span style={{ width: `${p.scores![d]}%` }}/></span><strong>{p.scores![d]}</strong></li>)}</ul>
          </Panel>
          <Panel title="Carreras recomendadas" hint="De mayor a menor afinidad.">
            <ol className="adm-careers">{careers.map((c) => <li key={c.slug}><span>{c.name}<small>{c.family.name}</small></span><strong>{c.matchScore} %</strong></li>)}</ol>
          </Panel>
        </div>
        <Panel title="Respuestas" hint="Con el texto que vio el participante al hacer el test.">
          <div className="adm-table-scroll"><table className="adm-table"><thead><tr><th className="adm-num">N.º</th><th>Pregunta</th><th>Dimensión</th><th>Respuesta</th></tr></thead>
            <tbody>{answers.map((a) => <tr key={a.position}><td className="adm-num">{a.position}</td><td className="adm-wide">{a.text}</td><td>{RIASEC_LABELS[a.dimension]}</td>
              <td className="adm-nowrap">{a.value} · {options.find((o) => o.value === a.value)?.label}{a.corrected ? <small>Corregida</small> : null}</td></tr>)}</tbody></table></div>
        </Panel>
      </> : <div className="adm-panel adm-empty"><p>Todavía no completó el test, así que no hay puntajes ni respuestas.</p></div>}
    </>}</Load>
  </>;
}
