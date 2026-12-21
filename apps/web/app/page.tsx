'use client';
import {useCallback,useEffect,useMemo,useState} from 'react';
import {useRouter} from 'next/navigation';
import type {Answers} from '@quill/engine/browser';
import type {TestAnswers} from '@brujula/core';
import {FormRenderer} from '../dapta/form-renderer';
import {AuthActions,BrandHeader,Login,Registration,Welcome} from '../components/StartFlow';
import Dashboard from '../components/Dashboard';
import {buildNativeConfig} from '../lib/brujula-config';
import {fetchQuestionnaire,type Questionnaire} from '../lib/questionnaire';
import {authGateway} from '../lib/auth';
import {createAnswerTimer} from '../lib/answer-timing';
import {SiteFooter} from '../components/SiteFooter';
import {ASSESSMENT_ERROR_CODES,type RegisterResponse,type SessionResponse} from '../contracts';
import {AssessmentRequestError,assessmentGateway,assessmentStore,type Assessment,type Participant} from '../lib/assessment';

type View='welcome'|'register'|'login'|'test'|'saving'|'save-error'|'results';

export default function Page() {
  const router=useRouter();
  const [timer]=useState(()=>createAnswerTimer());
  const [view,setView]=useState<View>('welcome');
  const [ready,setReady]=useState(false);
  const [user,setUser]=useState<Participant|null>(null);
  const [assessment,setAssessment]=useState<Assessment|null>(null);
  const [questionnaire,setQuestionnaire]=useState<Questionnaire|null>(null);
  const [loadError,setLoadError]=useState('');
  const [loginNotice,setLoginNotice]=useState('');
  const [pendingAnswers,setPendingAnswers]=useState<TestAnswers|null>(null);
  const [saveError,setSaveError]=useState<{message:string;alreadyDone:boolean}|null>(null);
  const [attempt,setAttempt]=useState(0);

  const go=useCallback((next:View)=>{setView(next);window.scrollTo(0,0);},[]);

  // Preguntas y opciones: siempre desde la base de datos (GET /api/questionnaire).
  const loadQuestionnaire=useCallback((signal?:AbortSignal)=>{
    setLoadError('');
    fetchQuestionnaire(signal).then(setQuestionnaire).catch(err=>{
      if(signal?.aborted)return;
      setLoadError(err instanceof Error?err.message:'No se pudo cargar el cuestionario.');
    });
  },[]);
  useEffect(()=>{const c=new AbortController();loadQuestionnaire(c.signal);return()=>c.abort();},[loadQuestionnaire]);
  const config=useMemo(()=>questionnaire?buildNativeConfig(questionnaire):null,[questionnaire]);

  /** Tras iniciar sesión (o al abrir la página con sesión): perfil guardado o test. */
  const enter=useCallback(async(session:SessionResponse,{showWelcome=false}={})=>{
    if(session.admin){router.replace('/admin');return;}
    if(!session.user){setUser(null);return;}
    setUser(session.user);
    if(session.hasAssessment){
      const saved=await assessmentGateway.mine(session.user);
      if(saved){setAssessment(saved);go('results');return;}
    }
    if(!showWelcome)go('test');
  },[go,router]);

  useEffect(()=>{
    authGateway.session()
      .then(session=>enter(session,{showWelcome:true}))
      .catch(()=>setUser(null))
      .finally(()=>setReady(true));
  },[enter]);

  // El test empieza cuando se ven las preguntas (para medir duración y finalización).
  const testing=view==='test'&&!!user&&!!config;
  useEffect(()=>{if(testing){timer.reset();void assessmentGateway.start();}},[testing,attempt,timer]);

  const save=useCallback(async(who:Participant,answers:TestAnswers)=>{
    go('saving');setSaveError(null);
    try {
      const result=await assessmentGateway.submit(who,answers,timer.timings());
      setPendingAnswers(null);setAssessment(result);go('results');
    } catch(err) {
      if(err instanceof AssessmentRequestError&&err.status===401){
        // Sesión caducada: se conservan las respuestas y se envían al volver a entrar.
        setUser(null);setLoginNotice('Tu sesión caducó. Inicia sesión y guardaremos tus respuestas.');go('login');return;
      }
      const alreadyDone=err instanceof AssessmentRequestError&&err.code===ASSESSMENT_ERROR_CODES.alreadyCompleted;
      setSaveError({message:err instanceof Error?err.message:'No se pudo guardar tu test.',alreadyDone});
      go('save-error');
    }
  },[go,timer]);

  const complete=useCallback((value:Answers)=>{
    if(!user)return;
    const answers=Object.fromEntries(Object.entries(value).filter((p):p is [string,string]=>typeof p[1]==='string'));
    setPendingAnswers(answers);
    void save(user,answers);
  },[user,save]);

  function start(){
    if(!user){go('register');return;}
    go(assessment?'results':'test');
  }
  function onRegistered(result:RegisterResponse){
    // Registro sin confirmación por correo: la cuenta queda con la sesión iniciada.
    setUser(result.user);go('test');
  }
  async function onLoggedIn(session:SessionResponse){
    setLoginNotice('');
    if(session.user&&pendingAnswers&&!session.hasAssessment){setUser(session.user);await save(session.user,pendingAnswers);return;}
    await enter(session);
  }
  async function logout(){
    await authGateway.logout();
    assessmentStore.clear();
    setUser(null);setAssessment(null);setPendingAnswers(null);setSaveError(null);setAttempt(n=>n+1);go('welcome');
  }
  async function showSavedProfile(){
    if(!user)return;
    const saved=await assessmentGateway.mine(user).catch(()=>null);
    if(saved){setAssessment(saved);go('results');}
  }

  const header=<BrandHeader actions={<AuthActions user={user}
    onLogin={()=>{setLoginNotice('');go('login');}} onRegister={()=>go('register')} onLogout={()=>void logout()}/>}/>;

  function body(){
    if(!ready)return <div className="app-loading" role="status">Preparando tu Brújula…</div>;
    if(view==='results'&&assessment)return <Dashboard assessment={assessment} onRestart={()=>void logout()}/>;
    if(view==='saving')return <div className="app-loading" role="status">Guardando tu perfil…</div>;
    if(view==='save-error'&&saveError)return <>{header}<div className="registration enter-view" role="alert">
      <p className="eyebrow">NO SE PUDO GUARDAR</p><h1>{saveError.alreadyDone?'Ya hiciste tu test.':'Tu test no se guardó.'}</h1>
      <p className="registration-description">{saveError.message}</p>
      {saveError.alreadyDone
        ?<button className="primary-button" onClick={()=>void showSavedProfile()}>Ver mi perfil</button>
        :user&&pendingAnswers?<button className="primary-button" onClick={()=>void save(user,pendingAnswers)}>Reintentar</button>
        :<button className="primary-button" onClick={()=>go('welcome')}>Volver al inicio</button>}
    </div></>;
    if(view==='test'&&user){
      if(config)return <FormRenderer key={attempt} accountCode="brujula" slug="riasec36" name="Brújula" config={config} locale="es" onComplete={complete} onAnswersChange={timer.track} manualAdvance={false} brujulaStages/>;
      if(loadError)return <>{header}<div className="registration enter-view" role="alert">
        <p className="eyebrow">CUESTIONARIO NO DISPONIBLE</p><h1>No pudimos cargar las preguntas.</h1>
        <p className="registration-description">{loadError}</p>
        <button className="primary-button" onClick={()=>loadQuestionnaire()}>Reintentar</button>
      </div></>;
      return <div className="app-loading" role="status">Cargando preguntas…</div>;
    }
    if(view==='register')return <Registration header={header} onRegistered={onRegistered} onBack={()=>go('welcome')} onGoLogin={()=>{setLoginNotice('');go('login');}}/>;
    if(view==='login')return <Login header={header} notice={loginNotice} onLoggedIn={s=>void onLoggedIn(s)} onBack={()=>go('welcome')} onGoRegister={()=>go('register')}/>;
    return <Welcome header={header} onStart={start} questionCount={questionnaire?.questions.length??null}/>;
  }
  // Sin pie durante el test (ocupa toda la pantalla) ni mientras algo carga o se guarda.
  const footer=ready&&view!=='test'&&view!=='saving';
  return <main className="brujula-product with-footer"><div className="product-body">{body()}</div>{footer?<SiteFooter/>:null}</main>;
}
