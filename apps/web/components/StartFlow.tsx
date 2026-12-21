'use client';
import { useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react';
import { CONSENT_TEXT, CONSENT_VERSION } from '@brujula/core';
import places from '../data/ecuador.json';
import { ACADEMIC_STAGES, type Participant } from '../lib/assessment';
import { authGateway } from '../lib/auth';
import type { RegisterResponse, SessionResponse } from '../contracts';
import { Compass } from './StageProgress';
import { Icon } from './Icons';

/** Campo de contraseña con botón para mostrarla u ocultarla. */
function PasswordInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const [visible, setVisible] = useState(false);
  return <div className="password-field">
    <input {...props} type={visible ? 'text' : 'password'} autoCapitalize="none" autoCorrect="off" spellCheck={false}/>
    <button type="button" className="password-toggle" onClick={() => setVisible((v) => !v)}
      aria-controls={props.id} aria-pressed={visible} aria-label={visible ? 'Ocultar la contraseña' : 'Mostrar la contraseña'}>
      {visible ? 'Ocultar' : 'Mostrar'}
    </button>
  </div>;
}

// -----------------------------------------------------------------------------
// Cabecera y botones de sesión
// -----------------------------------------------------------------------------

export function BrandHeader({ actions }: { actions?: ReactNode }) {
  return <header className="site-header">
    <a href="/" className="wordmark" aria-label="Brújula, inicio">brújula<span>.</span></a>
    {actions ?? <span>Tu futuro, tu camino</span>}
  </header>;
}

/** Botones de la cabecera: «Iniciar sesión» y «Registrarse», o el nombre y «Cerrar sesión». */
export function AuthActions({ user, onLogin, onRegister, onLogout }: {
  user: Participant | null;
  onLogin: () => void;
  onRegister: () => void;
  onLogout: () => void;
}) {
  if (user) {
    return <nav className="header-actions" aria-label="Tu cuenta">
      <span className="header-user">Hola, {user.name}</span>
      <button className="header-button" onClick={onLogout}>Cerrar sesión</button>
    </nav>;
  }
  return <nav className="header-actions" aria-label="Tu cuenta">
    <button className="header-button" onClick={onLogin}>Iniciar sesión</button>
    <button className="header-button header-button-primary" onClick={onRegister}>Registrarse</button>
  </nav>;
}

// -----------------------------------------------------------------------------
// Portada
// -----------------------------------------------------------------------------

export function Welcome({ onStart, header, questionCount }: { onStart: () => void; header: ReactNode; questionCount: number | null }) {
  return <>{header}<div className="welcome enter-view">
    <div className="welcome-copy"><p className="eyebrow">ENCUENTRA TU NORTE</p>
      <h1>Tu próximo paso<br/>empieza por <em>ti.</em></h1>
      <p className="hero-description">Hay muchos caminos. El tuyo comienza por descubrir lo que te mueve.</p>
      <p className="hero-support">Brújula te acompaña a reconocer tus intereses y explorar posibilidades para tu futuro.</p>
      <button className="primary-button" onClick={onStart}>Encontrar mi rumbo <Icon name="arrow"/></button>
      <div className="welcome-meta">{questionCount ? <span>{questionCount} preguntas</span> : null}<span>3 etapas</span><span>A tu ritmo</span></div>
    </div>
    <div className="welcome-compass"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><Compass/><span className="compass-caption">Tu dirección la descubres tú.</span></div>
    <div className="welcome-bottom">{[
      ['01','Escúchate','Responde pensando en lo que te gustaría hacer.'],
      ['02','Descúbrete','Conoce tus seis dimensiones de interés.'],
      ['03','Explora','Llévate tu perfil y abre nuevos caminos.'],
    ].map(([n,t,d])=><div key={n}><span>{n}</span><div><h2>{t}</h2><p>{d}</p></div></div>)}</div>
  </div></>;
}

// -----------------------------------------------------------------------------
// Registro: crea la cuenta y el perfil (con consentimiento)
// -----------------------------------------------------------------------------

export function Registration({ header, onRegistered, onBack, onGoLogin }: {
  header: ReactNode;
  onRegistered: (result: RegisterResponse) => void;
  onBack: () => void;
  onGoLogin: () => void;
}) {
  const [name,setName] = useState('');
  const [email,setEmail] = useState('');
  const [password,setPassword] = useState('');
  const [academicStage,setStage] = useState('');
  const [province,setProvince] = useState('');
  const [canton,setCanton] = useState('');
  const [consent,setConsent] = useState(false);
  const [sending,setSending] = useState(false);
  const [error,setError] = useState('');
  const cantons = places.provinces.find(p=>p.name===province)?.cantons ?? [];

  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sending || !consent || !ACADEMIC_STAGES.includes(academicStage as Participant['academicStage'])) return;
    setError(''); setSending(true);
    try {
      onRegistered(await authGateway.register({
        name, email, password, province, canton,
        academicStage: academicStage as Participant['academicStage'],
        consentAccepted: true, consentVersion: CONSENT_VERSION,
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear tu cuenta. Inténtalo de nuevo.');
    } finally { setSending(false); }
  }

  return <>{header}<div className="registration enter-view">
    <button className="back-link" onClick={onBack}><Icon name="back"/>Volver al inicio</button>
    <p className="eyebrow">CREA TU CUENTA</p><h1>Vamos a conocerte<br/>un poquito.</h1>
    <p className="registration-description">Con tu cuenta guardamos tu perfil y puedes volver a verlo cuando quieras.</p>
    <form onSubmit={submit} className="registration-form">
      <label htmlFor="participant-name">¿Cómo te llamas?</label>
      <input id="participant-name" name="name" autoComplete="given-name" placeholder="Tu nombre" required maxLength={64} value={name} onChange={e=>setName(e.target.value)} pattern=".*\S.*"/>
      <label htmlFor="participant-email">Correo electrónico</label>
      <input id="participant-email" name="email" type="email" autoComplete="email" placeholder="tucorreo@ejemplo.com" required maxLength={254} value={email} onChange={e=>{setEmail(e.target.value);setError('');}}/>
      <label htmlFor="participant-password">Contraseña</label>
      <PasswordInput id="participant-password" name="password" autoComplete="new-password" placeholder="Mínimo 8 caracteres" required minLength={8} maxLength={72} value={password} onChange={e=>setPassword(e.target.value)}/>
      <label htmlFor="academic-stage">¿En qué etapa estás?</label>
      <select id="academic-stage" required value={academicStage} onChange={e=>setStage(e.target.value)}>
        <option value="" disabled>Selecciona tu etapa académica</option>
        {ACADEMIC_STAGES.map(stage=><option key={stage}>{stage}</option>)}
      </select>
      <div className="location-heading"><h2>¿Dónde te gustaría estudiar?</h2><span>Opcional</span></div>
      <div className="location-fields"><div><label htmlFor="province">Provincia</label>
        <select id="province" value={province} onChange={e=>{setProvince(e.target.value);setCanton('');}}>
          <option value="">Sin preferencia</option>{places.provinces.map(p=><option key={p.name}>{p.name}</option>)}
        </select></div><div><label htmlFor="canton">Cantón</label>
        <select id="canton" value={canton} disabled={!province} onChange={e=>setCanton(e.target.value)}>
          <option value="">Sin preferencia</option>{cantons.map(c=><option key={c}>{c}</option>)}
        </select></div></div>
      <p className="form-hint">No hay respuestas correctas o incorrectas. Piensa en cuánto te entusiasma cada actividad, aunque todavía no la domines.</p>
      <label className="consent-field" htmlFor="consent">
        <input id="consent" name="consent" type="checkbox" required checked={consent} onChange={e=>setConsent(e.target.checked)}/>
        <span>{CONSENT_TEXT}</span>
      </label>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <button className="primary-button" type="submit" disabled={sending}>{sending ? 'Creando tu cuenta…' : <>Crear cuenta y empezar <Icon name="arrow"/></>}</button>
      <p className="form-switch">¿Ya tienes cuenta? <button type="button" className="link-button" onClick={onGoLogin}>Inicia sesión</button></p>
    </form>
  </div></>;
}

// -----------------------------------------------------------------------------
// Inicio de sesión
// -----------------------------------------------------------------------------

export function Login({ header, onLoggedIn, onBack, onGoRegister, notice }: {
  header: ReactNode;
  onLoggedIn: (session: SessionResponse) => void;
  onBack: () => void;
  onGoRegister: () => void;
  notice?: string;
}) {
  const [email,setEmail] = useState('');
  const [password,setPassword] = useState('');
  const [remember,setRemember] = useState(false);
  const [sending,setSending] = useState(false);
  const [error,setError] = useState('');

  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sending) return;
    setError(''); setSending(true);
    try {
      onLoggedIn(await authGateway.login({ email, password, remember }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar sesión.');
    } finally { setSending(false); }
  }

  return <>{header}<div className="registration enter-view">
    <button className="back-link" onClick={onBack}><Icon name="back"/>Volver al inicio</button>
    <p className="eyebrow">BIENVENIDA DE NUEVO</p><h1>Inicia sesión.</h1>
    <p className="registration-description">Entra para hacer tu test o volver a ver tu perfil.</p>
    {notice ? <p className="form-notice" role="status">{notice}</p> : null}
    <form onSubmit={submit} className="registration-form">
      <label htmlFor="login-email">Correo electrónico</label>
      <input id="login-email" name="email" type="email" autoComplete="email" placeholder="tucorreo@ejemplo.com" required maxLength={254} value={email} onChange={e=>{setEmail(e.target.value);setError('');}}/>
      <label htmlFor="login-password">Contraseña</label>
      <PasswordInput id="login-password" name="password" autoComplete="current-password" required maxLength={72} value={password} onChange={e=>{setPassword(e.target.value);setError('');}}/>
      <label className="consent-field" htmlFor="login-remember">
        <input id="login-remember" name="remember" type="checkbox" checked={remember} onChange={e=>setRemember(e.target.checked)}/>
        <span>Recuérdame (mantener la sesión abierta 30 días)</span>
      </label>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <button className="primary-button" type="submit" disabled={sending}>{sending ? 'Entrando…' : <>Iniciar sesión <Icon name="arrow"/></>}</button>
      <p className="form-switch">¿No tienes cuenta? <button type="button" className="link-button" onClick={onGoRegister}>Regístrate</button></p>
    </form>
  </div></>;
}
