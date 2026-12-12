import { describe, expect, it } from 'vitest';
import { CareerRecommendation } from '../../contracts';
import { describeRecommendedCareers, RECOMMENDATION_LIMIT, recommendCareersForProfile } from './career.service';

const peak = (high: Record<string, number>) => ({ R: 10, I: 10, A: 10, S: 10, E: 10, C: 10, ...high });

describe('career.service', () => {
  it('recomienda carreras del catálogo completo que cumplen el contrato', () => {
    const careers = recommendCareersForProfile({ signals: { riasec: peak({ I: 95, S: 85, R: 60 }) } });
    expect(careers).toHaveLength(RECOMMENDATION_LIMIT);
    for (const c of careers) expect(CareerRecommendation.safeParse(c).success, c.slug).toBe(true);
    expect(careers.map((c) => c.matchScore)).toEqual([...careers.map((c) => c.matchScore)].sort((a, b) => b - a));
  });

  it('las respuestas cambian las carreras recomendadas', () => {
    const tech = recommendCareersForProfile({ signals: { riasec: peak({ I: 95, R: 85, C: 70 }) } });
    const arts = recommendCareersForProfile({ signals: { riasec: peak({ A: 95, E: 80, S: 60 }) } });
    expect(tech.some((c) => c.family.code === 'FP-01')).toBe(true);
    expect(arts[0].family.code).toBe('FP-06');
    expect(tech.map((c) => c.slug).filter((s) => arts.some((a) => a.slug === s))).toEqual([]);
  });

  it('usa la oferta del cantón del participante como referencia', () => {
    const [first] = recommendCareersForProfile({
      province: 'AZUAY',
      canton: 'CUENCA',
      signals: { riasec: peak({ E: 95, I: 80, S: 70 }) },
    });
    if (first.offeredInProvince) expect(first.reference.province).toBe('AZUAY');
    expect(first.reference.source).toBeTruthy();
  });

  it('reconstruye el detalle desde los slugs guardados y omite los desconocidos', () => {
    const riasec = peak({ E: 90, S: 80, I: 70 });
    const detail = describeRecommendedCareers(['derecho', 'no-existe', 'medicina'], { riasec });
    expect(detail.map((c) => c.slug)).toEqual(['derecho', 'medicina']);
    expect(detail[0]).toMatchObject({ name: 'Derecho', hollandCode: 'EIS', ciuo: '2611', family: { code: 'FP-05' } });
    expect(detail[0].description).toMatch(/normas/); // descripción redactada de la ficha de muestra
    expect(detail[1].description).toMatch(/Ciencias de la Salud/); // descripción generada
  });

  it('lista primero las universidades de la ubicación del participante', () => {
    const [derecho] = describeRecommendedCareers(['derecho'], { riasec: peak({ E: 90 }), province: 'AZUAY', canton: 'CUENCA' });
    expect(derecho.institutions.length).toBeLessThanOrEqual(10);
    expect(derecho.reference.province).toBe('AZUAY');
    expect(derecho.offeredInProvince).toBe(true);
  });

  it('muestra como máximo las 5 mejores aunque el test guardado tenga más', () => {
    const slugs = ['derecho', 'medicina', 'psicologia', 'enfermeria', 'economia', 'arquitectura'];
    expect(describeRecommendedCareers(slugs, { riasec: peak({ S: 90 }) })).toHaveLength(5);
  });
});
