import {describe,it,expect} from 'vitest';
import {readFile} from 'node:fs/promises';
import places from '../../../apps/web/data/ecuador.json';
import {createProfilePdf} from '../../../apps/web/lib/export-pdf';
import {describeRecommendedCareers,recommendCareersForProfile} from '../../../apps/web/backend/services/career.service';
import {profileFromScores} from './scoring';
import {PDFDocument} from 'pdf-lib';
import type {Assessment} from '../../../apps/web/lib/assessment';

describe('Datos y PDF del perfil',()=>{
  it('tiene las 24 provincias y 222 cantones sin duplicados',()=>{
    expect(places.provinces).toHaveLength(24);
    expect(places.provinces.flatMap(p=>p.cantons)).toHaveLength(222);
    for(const p of places.provinces)expect(new Set(p.cantons).size).toBe(p.cantons.length);
    expect(places.provinces.find(p=>p.name==='MORONA SANTIAGO')?.cantons).toContain('SEVILLA DON BOSCO');
  });
  const participant={name:'María José',email:'maria@example.com',academicStage:'Bachillerato' as const,province:'PICHINCHA',canton:'DISTRITO METROPOLITANO DE QUITO'};
  const font=()=>readFile(new URL('../../../apps/web/public/fonts/figtree.ttf',import.meta.url));
  const assessment=(careers:Assessment['careers'],riasec={R:20,I:90,A:40,S:70,E:30,C:60}):Assessment=>({assessmentId:'test',participant,profile:profileFromScores(riasec),recommendedCareers:careers.map(c=>c.slug),careers,completedAt:new Date().toISOString()});
  it('produce una página de perfil y una por cada una de las 5 carreras recomendadas',async()=>{
    const careers=recommendCareersForProfile({province:participant.province,canton:participant.canton,signals:{riasec:{R:20,I:90,A:40,S:70,E:30,C:60}}});
    expect(careers).toHaveLength(5);
    for(const c of careers){if(c.reference.incomeP25!=null&&c.reference.incomeP50!=null)expect(c.reference.incomeP25).toBeLessThanOrEqual(c.reference.incomeP50);}
    const pdf=await PDFDocument.load(await createProfilePdf(assessment(careers),careers,await font()));
    expect(pdf.getPageCount()).toBe(6);
    expect(pdf.getTitle()).toContain('María José');
  });
  it('admite nombres de carrera largos y menos de cinco carreras',async()=>{
    const careers=describeRecommendedCareers(['ciencias-de-la-educacion-en-la-especializacion-de-lengua-literatura-y-lenguajes-audiovisuales','ciencias-administrativas-y-contables-con-mencion-contador-publico-autorizado-c-p-a'],{riasec:{R:10,I:10,A:60,S:90,E:50,C:70}});
    expect(careers).toHaveLength(2);
    const pdf=await PDFDocument.load(await createProfilePdf(assessment(careers),careers,await font()));
    expect(pdf.getPageCount()).toBe(3);
    await expect(createProfilePdf(assessment([]),[],await font())).rejects.toThrow(/entre 1 y 5/);
  });
});
