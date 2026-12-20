'use client';
import { useState } from 'react';
import { AdminAccountsResponse, ADMIN_PAGE_SIZE, type AdminAccount, type Role } from '../../contracts';
import { adminGateway, formatDate, formatDateTime, formatNumber, toQuery, useAdminData } from '../../lib/admin';
import { DebouncedInput, Pager } from './Participants';
import { Load, PageHeading, Panel } from './ui';

// Roles: quien se registra en la web es participante; aquí un administrador le da
// (o le quita) el rol de administrador. El servidor vuelve a comprobar cada regla.

const ROLE_LABELS: Record<Role, string> = { user: 'Participante', admin: 'Administrador' };

export function Accounts() {
  const [q, setQ] = useState('');
  const [role, setRole] = useState<'' | Role>('');
  const [page, setPage] = useState(1);
  const state = useAdminData(`accounts${toQuery({ q, role, page: page > 1 ? String(page) : undefined })}`, AdminAccountsResponse);

  return <>
    <PageHeading title="Roles">Quien se registra en la web entra como participante. Busca su cuenta y dale el rol de administrador.</PageHeading>
    <p className="adm-notice">Un administrador ve los datos personales de todos los participantes y puede exportarlos. Da este rol solo a quien lo necesite.
      Al pasar a administrador, la cuenta deja de contar en las estadísticas; si vuelve a participante, reaparece con su test.</p>
    <div className="adm-filters">
      <DebouncedInput label="Nombre o correo" value={q} onChange={(v) => { setQ(v); setPage(1); }} maxLength={120}/>
      <label>Rol<select value={role} onChange={(e) => { setRole(e.target.value as '' | Role); setPage(1); }}>
        <option value="">Todos</option><option value="admin">Administradores</option><option value="user">Participantes</option></select></label>
    </div>
    <Load state={state}>{({ items, total, admins, recent }) => {
      const pages = Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE));
      return <>
        <section className="adm-panel">
          <p className="adm-count" role="status">{total === 1 ? '1 cuenta' : `${formatNumber(total)} cuentas`} · {admins === 1 ? '1 administrador' : `${formatNumber(admins)} administradores`}</p>
          {items.length ? <div className="adm-table-scroll"><table className="adm-table">
            <thead><tr><th>Cuenta</th><th>Rol</th><th>Registro</th><th>Permisos</th></tr></thead>
            <tbody>{items.map((a) => <tr key={a.id}>
              <td>{a.name}{a.isSelf ? ' (tú)' : ''}<small>{a.email}</small></td>
              <td>{ROLE_LABELS[a.role]}</td>
              <td className="adm-nowrap">{formatDate(a.registeredAt)}</td>
              <td><RoleAction account={a} admins={admins} onChanged={state.reload}/></td>
            </tr>)}</tbody>
          </table></div> : <p className="adm-empty">{q || role ? 'Ninguna cuenta cumple estos filtros.' : 'Todavía no hay cuentas.'}</p>}
          {pages > 1 ? <Pager page={page} last={pages} onChange={(n) => { setPage(n); window.scrollTo(0, 0); }}/> : null}
        </section>
        {recent.length ? <Panel title="Últimos cambios de rol">
          <div className="adm-table-scroll"><table className="adm-table">
            <thead><tr><th>Cuenta</th><th>Cambio</th><th>Hecho por</th><th>Fecha</th></tr></thead>
            <tbody>{recent.map((c) => <tr key={`${c.userEmail}-${c.changedAt}`}>
              <td>{c.userName}<small>{c.userEmail}</small></td>
              <td className="adm-nowrap">{ROLE_LABELS[c.fromRole]} → {ROLE_LABELS[c.toRole]}</td>
              <td>{c.byName ?? <span className="adm-muted">Cuenta eliminada</span>}</td>
              <td className="adm-nowrap">{formatDateTime(c.changedAt)}</td>
            </tr>)}</tbody>
          </table></div>
        </Panel> : null}
      </>;
    }}</Load>
  </>;
}

/** Botón de cambio de rol con confirmación en dos pasos. */
function RoleAction({ account, admins, onChanged }: { account: AdminAccount; admins: number; onChanged: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const next: Role = account.role === 'admin' ? 'user' : 'admin';

  if (account.isSelf) return <span className="adm-muted">Otro administrador puede cambiar tu rol</span>;
  if (next === 'user' && !account.hasParticipantData) return <span className="adm-muted">Cuenta solo de administración</span>;
  if (next === 'user' && admins <= 1) return <span className="adm-muted">Único administrador</span>;

  async function apply() {
    setSaving(true);
    setError('');
    try {
      await adminGateway.setRole(account.id, next);
      setConfirming(false);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cambiar el rol.');
    } finally {
      setSaving(false);
    }
  }

  const label = next === 'admin' ? 'Hacer administrador' : 'Quitar administrador';
  return <span className="adm-resend">
    {confirming ? <>
      <span>{next === 'admin' ? `¿Dar acceso al panel a ${account.name}?` : `¿Quitar el acceso al panel a ${account.name}?`}</span>
      <button className="adm-button adm-button-small adm-button-primary" disabled={saving} onClick={() => void apply()}>{saving ? 'Guardando…' : 'Confirmar'}</button>
      <button className="adm-button adm-button-small" disabled={saving} onClick={() => { setConfirming(false); setError(''); }}>Cancelar</button>
    </> : <button className="adm-button adm-button-small" onClick={() => setConfirming(true)} aria-label={`${label}: ${account.name}`}>{label}</button>}
    {error ? <span className="adm-error" role="alert">{error}</span> : null}
  </span>;
}
