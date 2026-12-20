'use client';
import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { AdminUser } from '../../contracts';
import { authGateway } from '../../lib/auth';

const SECTIONS = [
  ['/admin', 'Resumen general'],
  ['/admin/vocacional', 'Perfil vocacional'],
  ['/admin/preguntas', 'Análisis de preguntas'],
  ['/admin/participantes', 'Participantes'],
  ['/admin/opiniones', 'Opiniones'],
  ['/admin/catalogo', 'Catálogo'],
  ['/admin/roles', 'Roles'],
] as const;

/**
 * Cabecera con la navegación del panel. Comprueba la sesión solo para no mostrar
 * un panel vacío: quien protege los datos es el servidor, que exige el rol en
 * cada llamada a /api/admin/*.
 */
export default function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);

  useEffect(() => {
    authGateway.session()
      .then((session) => { if (session.admin) setAdmin(session.admin); else router.replace('/'); })
      .catch(() => setError('No se pudo comprobar tu sesión. Recarga la página.'));
  }, [router]);
  useEffect(() => setOpen(false), [pathname]);

  async function logout() {
    await authGateway.logout();
    router.replace('/');
  }

  if (!admin) return <main className="adm"><p className="adm-loading" role={error ? 'alert' : 'status'}>{error || 'Abriendo el panel…'}</p></main>;
  return <div className="adm">
    <header className="adm-navbar">
      <Link href="/admin" className="adm-wordmark" aria-label="Brújula, panel de administración">brújula<span>.</span><small>Administración</small></Link>
      <button className="adm-menu-button" aria-expanded={open} aria-controls="adm-nav" onClick={() => setOpen((v) => !v)}>{open ? 'Cerrar' : 'Menú'}</button>
      <nav id="adm-nav" className={open ? 'adm-nav is-open' : 'adm-nav'} aria-label="Secciones del panel">
        {SECTIONS.map(([href, label]) => {
          const current = href === '/admin' ? pathname === href : pathname.startsWith(href);
          return <Link key={href} href={href} aria-current={current ? 'page' : undefined}>{label}</Link>;
        })}
        <span className="adm-account"><span title={admin.email}>{admin.name}</span><button className="adm-button adm-button-small" onClick={() => void logout()}>Cerrar sesión</button></span>
      </nav>
    </header>
    <main className="adm-main">{children}</main>
  </div>;
}
