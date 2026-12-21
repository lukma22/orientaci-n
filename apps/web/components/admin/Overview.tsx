'use client';
import { useState } from 'react';
import Link from 'next/link';
import { AdminOverview, AdminParticipantsResponse } from '../../contracts';
import { adminGateway, formatDate, formatDay, formatDuration, formatNumber, formatPercent, useAdminData } from '../../lib/admin';
import { Columns, EmailStatus, Load, PageHeading, Panel, ReportButtons, ResendButton, Segmented, Tile } from './ui';

export default function Overview() {
  const state = useAdminData('overview', AdminOverview);
  return <>
    <PageHeading title="Resumen general" actions={<ReportButtons/>}>Participación, finalización del test y entrega de correos.</PageHeading>
    <Load state={state}>{(o) => <>
      <dl className="adm-tiles">
        <Tile label="Usuarios registrados" value={formatNumber(o.users)} hint={o.notStarted ? `${formatNumber(o.notStarted)} sin empezar el test` : 'Todos empezaron el test'}/>
        <Tile label="Tasa de finalización" value={formatPercent(o.completed, o.users - o.notStarted)} hint="De quienes empezaron el test"/>
        <Tile label="Tiempo promedio del test" value={formatDuration(o.avgSeconds)}
          hint={o.timedTests ? `Mediana: ${formatDuration(o.medianSeconds)} · ${o.timedTests === 1 ? '1 test medido' : `${formatNumber(o.timedTests)} tests medidos`}` : 'Aún sin tests medidos: se mide en los tests hechos desde la actualización del 20 de diciembre'}/>
      </dl>
      <div className="adm-grid">
        <Panel title="Evaluaciones por estado" hint="Abandonada: más de 24 horas sin terminar.">
          <Meter rows={[['Completadas', o.completed], ['En curso', o.inProgress], ['Abandonadas', o.abandoned]]}/>
        </Panel>
        <Panel title="Correos con el perfil" hint="Uno por cada test completado."
          actions={o.emailsFailed + o.emailsPending > 0 ? <Link className="adm-link" href="/admin/participantes?email=unsent">Ver sin enviar</Link> : null}>
          <Meter rows={[['Enviados', o.emailsSent], ['Fallidos', o.emailsFailed], ['Pendientes', o.emailsPending]]}/>
        </Panel>
      </div>
      <Registrations data={o}/>
      {o.emailsFailed + o.emailsPending > 0 ? <UnsentMails onChange={state.reload}/> : null}
    </>}</Load>
  </>;
}

/** Barras de un total repartido en estados, con su cantidad y porcentaje. */
function Meter({ rows }: { rows: [string, number][] }) {
  const total = rows.reduce((sum, [, n]) => sum + n, 0);
  return <ul className="adm-bars">{rows.map(([label, n]) => <li key={label}>
    <span>{label}</span><span className="adm-bar"><span style={{ width: total ? `${(n / total) * 100}%` : 0 }}/></span>
    <strong>{formatNumber(n)}</strong><span className="adm-muted">{formatPercent(n, total)}</span>
  </li>)}</ul>;
}

function Registrations({ data }: { data: AdminOverview }) {
  const [by, setBy] = useState<'daily' | 'weekly'>('daily');
  const rows = data[by];
  const total = rows.reduce((sum, r) => sum + r.count, 0);
  const people = (n: number) => `${formatNumber(n)} ${n === 1 ? 'registro' : 'registros'}`;
  const when = (date: string) => (by === 'daily' ? formatDay(date) : `Semana del ${formatDay(date)}`);
  return <Panel title="Registros" hint={`${people(total)} en ${by === 'daily' ? 'los últimos 30 días' : 'las últimas 12 semanas'}`}
    actions={<Segmented label="Agrupar registros" value={by} onChange={setBy} options={[['daily', 'Por día'], ['weekly', 'Por semana']]}/>}>
    <Columns label="Registros" every={by === 'daily' ? 7 : 3} data={rows.map((r) => ({ label: formatDay(r.date), value: r.count, tip: `${when(r.date)}: ${people(r.count)}` }))}/>
    <details className="adm-details"><summary>Ver como tabla</summary>
      <div className="adm-table-scroll"><table className="adm-table"><thead><tr><th>{by === 'daily' ? 'Día' : 'Semana'}</th><th className="adm-num">Registros</th></tr></thead>
        <tbody>{[...rows].reverse().map((r) => <tr key={r.date}><td>{when(r.date)}</td><td className="adm-num">{formatNumber(r.count)}</td></tr>)}</tbody></table></div>
    </details>
  </Panel>;
}

/** Los más recientes sin enviar, con reenvío individual o de todos los que se ven. */
function UnsentMails({ onChange }: { onChange: () => void }) {
  const list = useAdminData('participants?email=unsent', AdminParticipantsResponse);
  const [bulk, setBulk] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState('');
  const refresh = () => { list.reload(); onChange(); };

  async function resendAll(items: AdminParticipantsResponse['items']) {
    setResult('');
    let sent = 0;
    let problem = '';
    // De uno en uno: los servidores SMTP limitan los envíos simultáneos.
    for (const [i, p] of items.entries()) {
      setBulk({ done: i, total: items.length });
      try { await adminGateway.resendMail(p.id); sent++; } catch (error) { problem = error instanceof Error ? error.message : ''; }
      // Si el primero falla, el problema es del servidor de correo: no se insiste con el resto.
      if (!sent && problem) break;
    }
    setBulk(null);
    setResult(problem ? `Se enviaron ${sent} de ${items.length}. ${problem}` : `Se enviaron ${sent} correos.`);
    refresh();
  }

  return <Panel title="Correos sin enviar" hint="Reenvía el perfil y el PDF al correo de cada participante."
    actions={list.data && list.data.items.length > 1 ? <button className="adm-button adm-button-primary" disabled={!!bulk} onClick={() => void resendAll(list.data!.items)}>
      {bulk ? `Enviando ${bulk.done + 1} de ${bulk.total}…` : `Reenviar los ${list.data.items.length}`}</button> : null}>
    {result ? <p className="adm-notice" role="status">{result}</p> : null}
    <Load state={list}>{({ items, total }) => <>
      <div className="adm-table-scroll"><table className="adm-table"><thead><tr><th>Participante</th><th>Test completado</th><th>Estado</th><th>Correo</th></tr></thead>
        <tbody>{items.map((p) => <tr key={p.id}>
          <td><Link href={`/admin/participantes/${p.id}`}>{p.name}</Link><small>{p.email}</small></td><td>{formatDate(p.completedAt)}</td>
          <td><EmailStatus status={p.emailStatus}/></td><td><ResendButton participant={p} onSent={refresh}/></td></tr>)}</tbody></table></div>
      {total > items.length ? <p className="adm-more">Se muestran {items.length} de {formatNumber(total)}. <Link className="adm-link" href="/admin/participantes?email=unsent">Ver todos</Link></p> : null}
    </>}</Load>
  </Panel>;
}
