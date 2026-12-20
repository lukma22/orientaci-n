'use client';
import { useEffect,useRef,useState,type FormEvent,type ReactNode } from 'react';
import Link from 'next/link';
import { RIASEC_LABELS } from '@brujula/core';
import { assessmentGateway,AssessmentRequestError,type Assessment } from '../lib/assessment';
import { levelLabel,money,sharedInterests,type Career } from '../lib/career-service';
import { employmentForCareer,ENEMDU_PERIOD,TITLE_ESTIMATE_UNAVAILABLE,titleScope,unemploymentRate } from '../lib/employment';
import { CareerEmployment,EmploymentExplorer } from './Employment';
import InterestRadar from './InterestRadar';
import { Icon } from './Icons';

function Modal({title,children,onClose}: {title:string;children:ReactNode;onClose:()=>void}) {
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{if(ref.current&&!ref.current.open)ref.current.showModal();},[]);
  return <dialog ref={ref} className="bdr-dialog" aria-labelledby="modal-title" onCancel={onClose} onClose={onClose} onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
    <button className="bdr-dialog-close" onClick={onClose} aria-label="Cerrar ventana"><Icon name="close"/></button>
    <h3 id="modal-title">{title}</h3>{children}
  </dialog>;
}
/** Envía el perfil al correo de la cuenta; el servidor no acepta otro destinatario. */
function EmailModal({email,onClose}: {email:string;onClose:()=>void}) {
  const [status,setStatus]=useState<'idle'|'sending'|'sent'>('idle');
  const [error,setError]=useState('');
  async function send() {
    if(status==='sending')return;
    setStatus('sending');setError('');
    try {await assessmentGateway.emailMine();setStatus('sent');}
    catch(e) {setError(e instanceof AssessmentRequestError?e.message:'No pudimos enviar el correo. Revisa tu conexión e inténtalo de nuevo.');setStatus('idle');}
  }
  return <Modal title="Tu perfil, a mano." onClose={onClose}>
    {status==='sent'?<p role="status">Enviamos tu perfil a <strong>{email}</strong>. Si no lo ves en unos minutos, revisa el correo no deseado.</p>:<>
      <p>Enviaremos tu perfil y tus carreras en PDF al correo de tu cuenta: <strong>{email}</strong></p>
      {error&&<p className="pdf-error" role="alert">{error}</p>}
      <div className="bdr-dialog-actions"><button className="bdr-action bdr-action-primary" onClick={send} disabled={status==='sending'}>{status==='sending'?'Enviando…':'Enviar mi perfil'}</button></div>
    </>}
  </Modal>;
}
function FeedbackModal({onClose}: {onClose:()=>void}) {
  const [message,setMessage]=useState('');
  const [status,setStatus]=useState<'idle'|'sending'|'sent'>('idle');
  const [error,setError]=useState('');
  async function send(e:FormEvent) {
    e.preventDefault();
    if(status==='sending')return;
    setStatus('sending');setError('');
    try {await assessmentGateway.sendFeedback(message);setStatus('sent');}
    catch(err) {setError(err instanceof AssessmentRequestError?err.message:'No pudimos guardar tu opinión. Revisa tu conexión e inténtalo de nuevo.');setStatus('idle');}
  }
  return <Modal title="Te escuchamos." onClose={onClose}>
    {status==='sent'?<p role="status">Gracias por ayudarnos a encontrar el rumbo. Recibimos tu opinión.</p>:<form onSubmit={send}>
      <label htmlFor="feedback">¿Qué mejorarías?</label><textarea id="feedback" required maxLength={1200} rows={4} value={message} onChange={e=>setMessage(e.target.value)}/>
      <p className="bdr-form-note">El equipo de Brújula verá tu opinión junto con tu nombre y tu perfil.</p>
      {error&&<p className="pdf-error" role="alert">{error}</p>}
      <button className="bdr-action bdr-action-primary" disabled={status==='sending'||!message.trim()}>{status==='sending'?'Enviando…':'Enviar mi opinión'}</button>
    </form>}
  </Modal>;
}
/** Tasa que se muestra en la lista: por título o campo de estudio; si no, por ocupación. */
function careerRate(c:Career) {
  const {title,occupation,occupationLabel}=employmentForCareer(c);
  if(title)return {value:unemploymentRate(title),label:titleScope(title).label};
  if(occupation)return {value:unemploymentRate(occupation),label:occupationLabel.toLowerCase()};
  return null;
}
export function CareerDetails({career,careers}: {career:Career;careers:Career[]}) {
  const r=career.reference;
  const rank=careers.findIndex(c=>c.slug===career.slug)+1;
  const shared=sharedInterests(career);
  return <section className="bdr-view enter-view" aria-label="Detalle de carrera">
    <Link href="/" className="bdr-back"><Icon name="back"/>Volver a mi dashboard</Link>
    <div className="bdr-career-hero"><p className="bdr-eyebrow">OPCIÓN {rank} DE {careers.length} · {career.matchScore} % DE AFINIDAD</p><h1 className="career-title">{career.name}</h1><p className="bdr-career-level">{levelLabel(r.level)} · {career.family.name}</p></div>
    <section className="bdr-panel bdr-description"><h2>Descripción de la carrera</h2><p>{career.description}</p>
      <div className="bdr-study"><span>Por qué aparece en tus resultados</span>
        <p>{shared?`Comparte tus intereses ${shared}. `:''}Su perfil es {career.hollandCode.split('').map(d=>RIASEC_LABELS[d as keyof typeof RIASEC_LABELS]).join(' · ')} y tu afinidad con ella es de {career.matchScore} sobre 100.</p>
      </div>
      <div className="bdr-study"><span>Universidades{career.offeredInProvince?' (primero las de tu provincia)':''}</span><ul className="institution-list">{career.institutions.map(n=><li key={n}>{n}</li>)}</ul>
        {career.institutionCount>career.institutions.length&&<p>Y {career.institutionCount-career.institutions.length} más en el país.</p>}
      </div>
    </section>
    <div className="bdr-career-facts"><section className="bdr-panel">
      <p className="bdr-eyebrow">INGRESO MENSUAL DE REFERENCIA</p><div className="bdr-salary"><strong>{money(r.incomeP50)}</strong><span>USD / mes · mediana</span></div>
      <p className="bdr-salary-range">P25–P75: {money(r.incomeP25)} – {money(r.incomeP75)}</p>
      <p className="bdr-data-note">El 50 % central de los ingresos está en ese rango.</p>
      <p className="bdr-data-note"><strong>Profesión asociada:</strong> {career.occupation}.</p>
      <p className="bdr-data-note"><strong>Referencia:</strong> {r.canton}, {r.province}.{r.incomeZone?` Alcance: ${r.incomeZone}.`:''}</p>
      <p className="bdr-data-note"><strong>Fuente:</strong> {r.source}.</p>
      <p className="bdr-data-note">Los ingresos son orientativos.</p>
    </section><CareerEmployment career={career}/></div>
    <section className="bdr-panel bdr-other-careers"><h2>Revisa tus otras opciones</h2><div className="bdr-related-list">{careers.filter(c=>c.slug!==career.slug).map(c=><Link key={c.slug} href={`/carreras/${c.slug}`} className="bdr-career-link"><span className="bdr-career-name">{c.name}</span><span className="bdr-detail-link">{c.matchScore} % · Ver detalles <Icon name="arrow"/></span></Link>)}</div></section>
  </section>;
}
export default function Dashboard({assessment,onRestart,selectedCareer}: {assessment:Assessment;onRestart?:()=>void;selectedCareer?:string}) {
  const careers=assessment.careers;
  const [modal,setModal]=useState<'email'|'repeat'|'feedback'|null>(null);
  const [downloading,setDownloading]=useState(false);
  const [error,setError]=useState('');
  const profile=assessment.profile;
  const career=careers.find(c=>c.slug===selectedCareer);
  async function download() {
    if(downloading)return;
    setDownloading(true);setError('');
    try {
      const {downloadProfilePdf}=await import('../lib/export-pdf');
      await downloadProfilePdf(assessment,careers);
    } catch {setError('No se pudo generar el PDF. Inténtalo de nuevo.');}
    finally {setDownloading(false);}
  }
  return <div id="brujula-dashboard-review"><div className="bdr-app">
    <header className="bdr-header"><Link href="/" className="bdr-wordmark">brújula<span>.</span></Link><span className="bdr-header-note">Tu futuro, tu camino</span></header>
    <div className="bdr-main">{career?<CareerDetails career={career} careers={careers}/>:<section className="bdr-view enter-view" aria-label="Dashboard de resultados">
      <div className="bdr-page-heading"><p className="bdr-eyebrow">TU PUNTO DE PARTIDA</p><h1>{assessment.participant.name}, tu rumbo toma forma.</h1><p>Tus intereses abren caminos. Explora los que más llaman tu atención.</p></div>
      <section className="bdr-panel bdr-recommendations" aria-labelledby="careers-heading"><div className="bdr-panel-heading"><h2 id="careers-heading">Tus {careers.length} mejores opciones</h2><span>Según tus respuestas</span></div>
        <p className="bdr-data-note">Ordenadas por afinidad con tu perfil · Desempleo en Ecuador · ENEMDU (INEC) · {ENEMDU_PERIOD}</p>
        {careers.length?<ol className="bdr-career-list">{careers.map((c,i)=>{
          const rate=careerRate(c);
          return <li key={c.slug}><Link href={`/carreras/${c.slug}`} className="bdr-career-link">
            <span className="bdr-rank">0{i+1}</span>
            <span className="bdr-career-preview">
              <span className="bdr-career-name">{c.name}</span>
              <span className="bdr-career-family">{c.family.name}</span>
              {rate ? <span className="bdr-career-missing"><strong className="bdr-career-rate">{rate.value}</strong> {rate.label}</span>
                : <span className="bdr-career-missing">{TITLE_ESTIMATE_UNAVAILABLE}</span>}
            </span>
            <span className="bdr-match" aria-label={`Afinidad ${c.matchScore} de 100`}><strong>{c.matchScore}%</strong><span>afinidad</span></span>
            <span className="bdr-detail-link">Ver detalles <Icon name="arrow"/></span>
          </Link></li>;
        })}</ol>:<p className="bdr-data-note">No pudimos calcular tus carreras. Vuelve a iniciar sesión para cargarlas.</p>}
      </section>
      <p className="catalog-notice">La afinidad compara tus intereses RIASEC con el perfil de cada carrera del catálogo (657 carreras de universidades e institutos de Ecuador). Es una orientación para explorar, no una decisión: conversa tus resultados con un orientador.</p>
      <div className="bdr-section-heading"><h2>Tu perfil</h2><span>RIASEC · <strong>{profile.code}</strong></span></div>
      <div className="bdr-profile-grid"><section className="bdr-panel" aria-labelledby="interests-heading"><div className="bdr-panel-heading"><h2 id="interests-heading">Lo que te mueve</h2></div><p className="bdr-panel-caption">Tus seis dimensiones de interés · escala 0–100.</p>
        <div className="bdr-bars">{profile.ranked.map(([k,v])=><div key={k}><div className="bdr-bar-label"><span>{RIASEC_LABELS[k]}</span><span>{v}</span></div><div className="bdr-bar" role="meter" aria-label={RIASEC_LABELS[k]} aria-valuemin={0} aria-valuemax={100} aria-valuenow={v}><span style={{width:`${v}%`}}/></div></div>)}</div>
      </section><section className="bdr-panel bdr-map-panel"><div className="bdr-panel-heading"><h2>Tu mapa de intereses</h2></div><p className="bdr-panel-caption">Una mirada al conjunto de tu perfil.</p><div className="bdr-radar"><InterestRadar scores={profile.riasec}/></div><p className="bdr-dominant">{profile.ranked.slice(0,3).map(([k])=>RIASEC_LABELS[k]).join(' · ')}</p></section></div>
      {profile.hasTopTie&&<p className="catalog-notice">Hay un empate entre tus intereses principales. El código usa el orden R, I, A, S, E, C para mostrarlo de forma consistente.</p>}
      <EmploymentExplorer/>
      <div className="bdr-actions"><button className="bdr-action" onClick={()=>setModal('repeat')}><Icon name="repeat"/>Cerrar sesión</button><button className="bdr-action bdr-action-primary" onClick={download} disabled={downloading}><Icon name="download"/>{downloading?'Preparando PDF…':'Descargar PDF'}</button><button className="bdr-action" onClick={()=>setModal('email')}><Icon name="mail"/>Enviar por correo</button></div>
      {error&&<p className="pdf-error" role="alert">{error}</p>}
    </section>}
    <section className="bdr-feedback"><div><h2>Ayúdanos a mejorar</h2><p>Tu experiencia nos ayuda a construir una mejor Brújula.</p></div><button className="bdr-text-button" onClick={()=>setModal('feedback')}>Dejar mi opinión <Icon name="arrow"/></button></section>
    </div>
    {modal==='email'&&<EmailModal email={assessment.participant.email} onClose={()=>setModal(null)}/>}
    {modal==='repeat'&&<Modal title="¿Cerrar sesión?" onClose={()=>setModal(null)}><p>Tu perfil queda guardado en tu cuenta. Podrás volver a verlo cuando inicies sesión de nuevo.</p><div className="bdr-dialog-actions"><button className="bdr-action" onClick={()=>setModal(null)}>Seguir aquí</button><button className="bdr-action bdr-action-primary" onClick={()=>{setModal(null);onRestart?.();}}>Sí, cerrar sesión</button></div></Modal>}
    {modal==='feedback'&&<FeedbackModal onClose={()=>setModal(null)}/>}
  </div></div>;
}
