'use client';
import { useState } from 'react';
import { AdminQuestionStats, AdminRiasecStats, SCORE_BUCKETS } from '../../contracts';
import { formatNumber, formatPercent, toQuery, useAdminData, type Filters } from '../../lib/admin';
import { Columns, dimensionName, Load, PageHeading, Panel, ReportButtons, Segmented, StatsFilters, Tile } from './ui';

const NoData = () => <div className="adm-panel adm-empty"><p>No hay tests completados con estos filtros.</p></div>;

// -----------------------------------------------------------------------------
// Perfil vocacional (RIASEC)
// -----------------------------------------------------------------------------

export function RiasecStats() {
  const [filters, setFilters] = useState<Filters>({});
  const state = useAdminData(`riasec${toQuery(filters)}`, AdminRiasecStats);
  return <>
    <PageHeading title="Perfil vocacional" actions={<ReportButtons filters={filters}/>}>Códigos RIASEC y puntajes de los tests completados. Los filtros se combinan.</PageHeading>
    <StatsFilters filters={filters} onChange={setFilters} total={state.data?.total}/>
    <Load state={state}>{(s) => {
      if (!s.total) return <NoData/>;
      const highest = [...s.dimensions].sort((a, b) => b.average - a.average)[0];
      const topCount = s.topCodes[0]?.count ?? 1;
      // La misma escala en las seis dimensiones, para poder compararlas.
      const top = Math.max(20, Math.ceil(Math.max(...s.dimensions.flatMap((d) => d.buckets)) / s.total * 5) * 20);
      return <>
        <dl className="adm-tiles">
          <Tile label="Código más común" value={s.topCodes[0].code} hint={`${formatPercent(s.topCodes[0].count, s.total)} de los participantes`}/>
          <Tile label="Dimensión con mayor promedio" value={`${formatNumber(highest.average, 1)}`} hint={dimensionName(highest.dimension)}/>
          <Tile label="Empates en las 3 principales" value={formatPercent(s.ties, s.total)} hint={`${formatNumber(s.ties)} de ${formatNumber(s.total)} tests`}/>
        </dl>
        <div className="adm-grid">
          <Panel title="Códigos más comunes" hint="Los 10 códigos de tres letras más frecuentes.">
            <ol className="adm-bars adm-bars-code">{s.topCodes.map((c) => <li key={c.code}>
              <span>{c.code}</span><span className="adm-bar"><span style={{ width: `${(c.count / topCount) * 100}%` }}/></span>
              <strong>{formatNumber(c.count)}</strong><span className="adm-muted">{formatPercent(c.count, s.total)}</span></li>)}</ol>
          </Panel>
          <Panel title="Promedio por dimensión" hint="Puntaje de 0 a 100.">
            <div className="adm-table-scroll"><table className="adm-table adm-table-averages"><thead><tr><th>Dimensión</th><th/><th className="adm-num">Promedio</th><th className="adm-num">Mediana</th><th className="adm-num">Rango</th></tr></thead>
              <tbody>{s.dimensions.map((d) => <tr key={d.dimension}><td>{dimensionName(d.dimension)}</td><td className="adm-bar-cell"><span className="adm-bar"><span style={{ width: `${d.average}%` }}/></span></td>
                <td className="adm-num">{formatNumber(d.average, 1)}</td><td className="adm-num">{formatNumber(d.median, 1)}</td><td className="adm-num">{d.min}–{d.max}</td></tr>)}</tbody></table></div>
          </Panel>
        </div>
        <Panel title="Distribución de puntajes" hint="Porcentaje de participantes en cada tramo de puntaje.">
          <div className="adm-multiples">{s.dimensions.map((d) => <figure key={d.dimension}><figcaption>{dimensionName(d.dimension)}</figcaption>
            <Columns label={`Distribución de ${dimensionName(d.dimension)}`} max={top} unit=" %" data={d.buckets.map((n, i) => ({
              label: SCORE_BUCKETS[i], value: (n / s.total) * 100, tip: `Puntaje ${SCORE_BUCKETS[i]}: ${formatNumber(n)} (${formatPercent(n, s.total)})`,
            }))}/></figure>)}</div>
        </Panel>
      </>;
    }}</Load>
  </>;
}

// -----------------------------------------------------------------------------
// Análisis por pregunta
// -----------------------------------------------------------------------------

type Question = AdminQuestionStats['questions'][number];
/** Con menos respuestas, un porcentaje alto puede ser casualidad. */
const MIN_ANSWERS = 10;
const SAME_ANSWER = 0.7;
const LOW_DEVIATION = 0.75;

function warning(q: Question): string | null {
  if (q.answers < MIN_ANSWERS || q.deviation === null) return null;
  const share = Math.max(...Object.values(q.counts)) / q.answers;
  if (share >= SAME_ANSWER) return `${formatPercent(share, 1)} contesta lo mismo`;
  return q.deviation < LOW_DEVIATION ? 'Poco contraste' : null;
}

export function QuestionStats() {
  const [filters, setFilters] = useState<Filters>({});
  const [order, setOrder] = useState<'position' | 'contrast' | 'corrected'>('position');
  const state = useAdminData(`questions${toQuery(filters)}`, AdminQuestionStats);
  return <>
    <PageHeading title="Análisis de preguntas" actions={<ReportButtons filters={filters}/>}>Detecta preguntas en las que casi todos contestan igual o que muchos corrigen.</PageHeading>
    <StatsFilters filters={filters} onChange={setFilters} total={state.data?.total}/>
    <Load state={state}>{(s) => {
      if (!s.total) return <NoData/>;
      const flagged = s.questions.filter(warning).length;
      const corrected = s.questions.reduce((sum, q) => sum + q.corrected, 0);
      const answers = s.questions.reduce((sum, q) => sum + q.answers, 0);
      const sorted = [...s.questions].sort((a, b) =>
        order === 'contrast' ? (a.deviation ?? 9) - (b.deviation ?? 9) : order === 'corrected' ? b.corrected - a.corrected : 0);
      return <>
        <dl className="adm-tiles">
          <Tile label="Preguntas por revisar" value={formatNumber(flagged)} hint={s.total < MIN_ANSWERS ? `Hacen falta al menos ${MIN_ANSWERS} tests` : `De ${s.questions.length}: respuesta casi única o poco contraste`}/>
          <Tile label="Respuestas corregidas" value={formatNumber(corrected)} hint={`${formatPercent(corrected, answers)} de ${formatNumber(answers)} respuestas`}/>
        </dl>
        <Panel title="Distribución de respuestas" actions={<Segmented label="Ordenar preguntas" value={order} onChange={setOrder}
          options={[['position', 'Por número'], ['contrast', 'Menor contraste'], ['corrected', 'Más corregidas']]}/>}>
          <ul className="adm-legend">{s.options.map((o, i) => <li key={o.value}><span className={`adm-scale-${scaleStep(i, s.options.length)}`}/>{o.value} · {o.label}</li>)}</ul>
          <ol className="adm-questions">{sorted.map((q) => {
            const note = warning(q);
            return <li key={q.id}>
              <div className="adm-question-text"><span className="adm-muted">{q.position} · {q.dimension}</span><p>{q.text}</p></div>
              <div className="adm-stack" role="group" aria-label={`Respuestas de la pregunta ${q.position}`}>{s.options.map((o, i) => {
                const n = q.counts[o.value] ?? 0;
                const tip = `${o.label}: ${formatNumber(n)} (${formatPercent(n, q.answers)})`;
                return n ? <span key={o.value} className={`adm-scale-${scaleStep(i, s.options.length)}`} style={{ flexGrow: n }} tabIndex={0} role="img" aria-label={tip} data-tip={tip}
                  data-edge={i === 0 ? 'start' : i === s.options.length - 1 ? 'end' : undefined}/> : null;
              })}</div>
              <p className="adm-question-meta"><span>Promedio {q.average === null ? '—' : formatNumber(q.average, 2)}</span><span>Desviación {q.deviation === null ? '—' : formatNumber(q.deviation, 2)}</span>
                <span>{q.corrected === 1 ? '1 corregida' : `${formatNumber(q.corrected)} corregidas`}</span>{note ? <strong className="adm-status adm-status-failed"><span aria-hidden="true">!</span>{note}</strong> : null}</p>
            </li>;
          })}</ol>
          <details className="adm-details"><summary>Ver como tabla</summary><div className="adm-table-scroll"><table className="adm-table">
            <thead><tr><th>Pregunta</th>{s.options.map((o) => <th key={o.value} className="adm-num">{o.label}</th>)}<th className="adm-num">Promedio</th><th className="adm-num">Corregidas</th></tr></thead>
            <tbody>{sorted.map((q) => <tr key={q.id}><td>{q.position} · {q.dimension}</td>{s.options.map((o) => <td key={o.value} className="adm-num">{formatNumber(q.counts[o.value] ?? 0)}</td>)}
              <td className="adm-num">{q.average === null ? '—' : formatNumber(q.average, 2)}</td><td className="adm-num">{formatNumber(q.corrected)}</td></tr>)}</tbody></table></div></details>
        </Panel>
      </>;
    }}</Load>
  </>;
}

/** Paso de color 1–5 (de «nada» a «totalmente») aunque la escala tenga otro número de opciones. */
const scaleStep = (index: number, count: number) => Math.round((index / Math.max(1, count - 1)) * 4) + 1;
