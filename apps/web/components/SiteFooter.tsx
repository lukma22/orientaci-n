import { ENEMDU_PERIOD } from '../lib/employment';

/** Pie de las pantallas públicas (no se muestra durante el test). */
export function SiteFooter() {
  return <footer className="site-footer">
    <div className="site-footer-inner">
      <div className="site-footer-brand">
        <p className="wordmark" aria-label="Brújula">brújula<span>.</span></p>
        <p>Tu futuro, tu camino.</p>
      </div>
      <p className="site-footer-note">
        Brújula es una orientación para explorar, no una decisión: conversa tus resultados con un orientador.
      </p>
      <dl className="site-footer-facts">
        <div><dt>Test</dt><dd>Intereses vocacionales RIASEC-36</dd></div>
        <div><dt>Desempleo por carrera</dt><dd>ENEMDU (INEC), {ENEMDU_PERIOD}</dd></div>
      </dl>
    </div>
    <p className="site-footer-legal">© {new Date().getFullYear()} Brújula · Tus datos se tratan para calcular tu perfil vocacional y enviarte tus resultados, conforme a la Ley Orgánica de Protección de Datos Personales.</p>
  </footer>;
}
