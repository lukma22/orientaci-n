'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {SiteFooter} from './SiteFooter';
import {assessmentGateway,assessmentStore,type Assessment} from '../lib/assessment';
import {authGateway} from '../lib/auth';
import Dashboard from './Dashboard';
import {BrandHeader} from './StartFlow';

export default function CareerPage({slug}:{slug:string}) {
  const [assessment,setAssessment]=useState<Assessment|null>(null);
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    // Primero la copia de la pestaña; si no está (otra pestaña, recarga), se pide al backend.
    const cached=assessmentStore.load();
    if(cached){setAssessment(cached);setReady(true);return;}
    authGateway.session()
      .then(s=>s.user&&s.hasAssessment?assessmentGateway.mine(s.user):null)
      .then(setAssessment)
      .catch(()=>setAssessment(null))
      .finally(()=>setReady(true));
  },[]);
  if(!ready)return <div className="app-loading" role="status">Abriendo tu camino…</div>;
  return <main className="brujula-product with-footer"><div className="product-body">{assessment?<Dashboard assessment={assessment} selectedCareer={slug}/>:<><BrandHeader/><div className="registration"><h1>Primero, descubre tu perfil.</h1><p>Inicia sesión o completa el test para explorar las carreras y volver a tu dashboard.</p><Link className="primary-button" href="/">Ir a Brújula</Link></div></>}</div><SiteFooter/></main>;
}
