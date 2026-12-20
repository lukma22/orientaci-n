'use client';
import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { RIASEC_LABELS } from '@brujula/core';
import {
  AdminCatalogCareers, AdminCatalogQuestions, AdminFeedbackResponse, RIASEC_DIMENSIONS, type CareerProfile,
} from '../../contracts';
import { adminGateway, formatDateTime, formatNumber, useAdminData } from '../../lib/admin';
import { Pager } from './Participants';
import { dimensionName, Load, PageHeading, Panel, Segmented } from './ui';

// -----------------------------------------------------------------------------
// Opiniones
// -----------------------------------------------------------------------------

export function FeedbackInbox() {
  const [page, setPage] = useState(1);
  const state = useAdminData(`feedback?page=${page}`, AdminFeedbackResponse);
  return <>
    <PageHeading title="Opiniones">Lo que los participantes escriben en «Dejar mi opinión».</PageHeading>
    <Load state={state}>{({ items, hasMore }) => items.length ? <section className="adm-panel">
      <ul className="adm-feedback">{items.map((f) => <li key={f.id}><p>{f.message}</p>
        <footer>{f.participant ? <><Link href={`/admin/participantes/${f.participant.id}`}>{f.participant.name}</Link>{f.participant.riasecCode ? <span>Perfil {f.participant.riasecCode}</span> : null}</> : <span>Cuenta eliminada</span>}
          <time dateTime={f.createdAt}>{formatDateTime(f.createdAt)}</time></footer></li>)}</ul>
      {page > 1 || hasMore ? <Pager page={page} last={hasMore ? undefined : page} onChange={setPage}/> : null}
    </section> : <div className="adm-panel adm-empty"><p>Todavía no hay opiniones.</p></div>}</Load>
  </>;
}

// -----------------------------------------------------------------------------
// Catálogo: preguntas, opciones y carreras
// -----------------------------------------------------------------------------

export function Catalog() {
  const [tab, setTab] = useState<'questions' | 'careers'>('questions');
  return <>
    <PageHeading title="Catálogo" actions={<Segmented label="Sección del catálogo" value={tab} onChange={setTab} options={[['questions', 'Preguntas y opciones'], ['careers', 'Perfiles de carreras']]}/>}>
      Los cambios del cuestionario se ven de inmediato en los tests nuevos.</PageHeading>
    {tab === 'questions' ? <QuestionsCatalog/> : <CareersCatalog/>}
  </>;
}

/** Guarda con un solo envío a la vez y deja el error junto al formulario. */
function useSave(onSaved: () => void) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  async function save(action: () => Promise<void>) {
    if (saving) return;
    setSaving(true);
    setError('');
    try { await action(); onSaved(); } catch (e) { setError(e instanceof Error ? e.message : 'No se pudieron guardar los cambios.'); } finally { setSaving(false); }
  }
  return { saving, error, save };
}

function QuestionsCatalog() {
  const state = useAdminData('catalog/questions', AdminCatalogQuestions);
  const [editing, setEditing] = useState<string | null>(null);
  const saved = () => { setEditing(null); state.reload(); };
  return <Load state={state}>{({ questions, options }) => <>
    <Panel title="Opciones de respuesta" hint="Se puede cambiar el texto. Los puntos son fijos para no alterar los puntajes ya calculados.">
      <ul className="adm-options">{options.map((o) => <li key={o.value}>{editing === `o${o.value}`
        ? <OptionForm option={o} onSaved={saved} onCancel={() => setEditing(null)}/>
        : <><span className="adm-muted">{o.value}</span><span>{o.label}</span><button className="adm-link" aria-label={`Editar la opción ${o.label}`} onClick={() => setEditing(`o${o.value}`)}>Editar</button></>}</li>)}</ul>
    </Panel>
    <Panel title="Preguntas" hint="Cada cambio guarda la versión anterior en el historial.">
      <ol className="adm-catalog">{questions.map((q) => <li key={q.id}>{editing === q.id
        ? <QuestionForm question={q} onSaved={saved} onCancel={() => setEditing(null)}/>
        : <div className="adm-catalog-row"><span className="adm-muted">{q.position}</span><div><p>{q.text}</p><small>{dimensionName(q.dimension)}</small>
          {q.revisions.length ? <details className="adm-details"><summary>{q.revisions.length === 1 ? '1 versión anterior' : `${q.revisions.length} versiones anteriores`}</summary>
            <ul className="adm-revisions">{q.revisions.map((r) => <li key={r.validTo}><p>{r.text}</p><small>{dimensionName(r.dimension)} · hasta el {formatDateTime(r.validTo)}</small></li>)}</ul></details> : null}</div>
          <button className="adm-link" aria-label={`Editar la pregunta ${q.position}`} onClick={() => setEditing(q.id)}>Editar</button></div>}</li>)}</ol>
    </Panel>
  </>}</Load>;
}

function OptionForm({ option, onSaved, onCancel }: { option: { value: number; label: string }; onSaved: () => void; onCancel: () => void }) {
  const [label, setLabel] = useState(option.label);
  const { saving, error, save } = useSave(onSaved);
  return <form className="adm-inline-form" onSubmit={(e) => { e.preventDefault(); void save(() => adminGateway.updateOption(option.value, label)); }}>
    <label>Texto de la opción {option.value}<input autoFocus required maxLength={80} value={label} onChange={(e) => setLabel(e.target.value)}/></label>
    <FormActions saving={saving} disabled={!label.trim() || label.trim() === option.label} onCancel={onCancel}/>{error ? <p className="adm-error" role="alert">{error}</p> : null}
  </form>;
}

function QuestionForm({ question, onSaved, onCancel }: { question: AdminCatalogQuestions['questions'][number]; onSaved: () => void; onCancel: () => void }) {
  const [text, setText] = useState(question.text);
  const [dimension, setDimension] = useState(question.dimension);
  const { saving, error, save } = useSave(onSaved);
  const unchanged = text.trim() === question.text && dimension === question.dimension;
  return <form className="adm-form" onSubmit={(e) => { e.preventDefault(); void save(() => adminGateway.updateQuestion(question.id, { text, dimension })); }}>
    <label>Pregunta {question.position}<textarea autoFocus required rows={3} maxLength={500} value={text} onChange={(e) => setText(e.target.value)}/></label>
    <label>Dimensión a la que suma<select value={dimension} onChange={(e) => setDimension(e.target.value as typeof dimension)}>{RIASEC_DIMENSIONS.map((d) => <option key={d} value={d}>{dimensionName(d)}</option>)}</select></label>
    {dimension !== question.dimension ? <p className="adm-notice">Cambiar la dimensión modifica el cálculo de los próximos tests. Los puntajes ya guardados no cambian.</p> : null}
    <FormActions saving={saving} disabled={!text.trim() || unchanged} onCancel={onCancel}/>{error ? <p className="adm-error" role="alert">{error}</p> : null}
  </form>;
}

function FormActions({ saving, disabled, onCancel }: { saving: boolean; disabled: boolean; onCancel: () => void }) {
  return <div className="adm-actions"><button className="adm-button adm-button-primary" disabled={saving || disabled}>{saving ? 'Guardando…' : 'Guardar'}</button>
    <button type="button" className="adm-button" onClick={onCancel}>Cancelar</button></div>;
}

const CAREERS_PER_PAGE = 25;
const normalize = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function CareersCatalog() {
  const state = useAdminData('catalog/careers', AdminCatalogCareers);
  const [search, setSearch] = useState('');
  const [show, setShow] = useState<'all' | 'done' | 'missing'>('all');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<string | null>(null);
  return <Load state={state}>{({ careers }) => {
    const found = careers.filter((c) => normalize(c.name).includes(normalize(search.trim())) && (show === 'all' || (show === 'done') === !!c.profile));
    const last = Math.max(1, Math.ceil(found.length / CAREERS_PER_PAGE));
    const current = Math.min(page, last);
    return <Panel title="Perfiles RIASEC de las carreras" hint={`${formatNumber(careers.filter((c) => c.profile).length)} de ${formatNumber(careers.length)} carreras con perfil definido.`}
      actions={<Segmented label="Mostrar carreras" value={show} onChange={(v) => { setShow(v); setPage(1); }} options={[['all', 'Todas'], ['done', 'Con perfil'], ['missing', 'Sin perfil']]}/>}>
      <p className="adm-notice">Estos perfiles se guardan, pero todavía no cambian las recomendaciones: hoy salen del código Holland del motor, que se muestra como referencia.</p>
      <div className="adm-filters adm-filters-plain"><label>Buscar carrera<input type="search" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }}/></label></div>
      {found.length ? <ul className="adm-catalog">{found.slice((current - 1) * CAREERS_PER_PAGE, current * CAREERS_PER_PAGE).map((c) => <li key={c.id}>{editing === c.id
        ? <CareerForm career={c} onSaved={() => { setEditing(null); state.reload(); }} onCancel={() => setEditing(null)}/>
        : <div className="adm-catalog-row adm-career-row"><div><p>{c.name}</p><small>Motor actual: {c.engineCode ?? 'sin código'}</small></div>
          <span className="adm-profile">{c.profile ? RIASEC_DIMENSIONS.map((d) => <span key={d} title={RIASEC_LABELS[d]}><small>{d}</small>{c.profile![d]}</span>) : <span className="adm-muted">Sin perfil</span>}</span>
          <button className="adm-link" aria-label={`Editar el perfil de ${c.name}`} onClick={() => setEditing(c.id)}>Editar</button></div>}</li>)}</ul> : <p className="adm-empty">No hay carreras con esa búsqueda.</p>}
      {last > 1 ? <Pager page={current} last={last} onChange={setPage}/> : null}
    </Panel>;
  }}</Load>;
}

function CareerForm({ career, onSaved, onCancel }: { career: AdminCatalogCareers['careers'][number]; onSaved: () => void; onCancel: () => void }) {
  const [values, setValues] = useState(() => Object.fromEntries(RIASEC_DIMENSIONS.map((d) => [d, career.profile ? String(career.profile[d]) : ''])) as Record<keyof CareerProfile, string>);
  const { saving, error, save } = useSave(onSaved);
  const complete = RIASEC_DIMENSIONS.every((d) => values[d] !== '');
  function submit(e: FormEvent) {
    e.preventDefault();
    const profile = Object.fromEntries(RIASEC_DIMENSIONS.map((d) => [d, Number(values[d])])) as CareerProfile;
    void save(() => adminGateway.updateCareerProfile(career.id, { profile }));
  }
  return <form className="adm-form" onSubmit={submit}><p>{career.name}</p>
    <div className="adm-scores">{RIASEC_DIMENSIONS.map((d, i) => <label key={d}>{RIASEC_LABELS[d]}<input autoFocus={i === 0} type="number" inputMode="numeric" min={0} max={100} step={1} required
      value={values[d]} onChange={(e) => setValues((v) => ({ ...v, [d]: e.target.value }))}/></label>)}</div>
    <div className="adm-actions"><button className="adm-button adm-button-primary" disabled={saving || !complete}>{saving ? 'Guardando…' : 'Guardar'}</button>
      <button type="button" className="adm-button" onClick={onCancel}>Cancelar</button>
      {career.profile ? <button type="button" className="adm-link" disabled={saving} onClick={() => void save(() => adminGateway.updateCareerProfile(career.id, { profile: null }))}>Quitar perfil</button> : null}</div>
    {error ? <p className="adm-error" role="alert">{error}</p> : null}
  </form>;
}
