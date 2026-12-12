import { describe, expect, it } from 'vitest';
import catalogFile from '../../../apps/web/data/catalogo-academico.json';
import { CAREER_FAMILIES, CAREER_OVERRIDES, OCCUPATION_PROFILES } from './career-families';
import { careerSlug, recommendCareers, scoreCareer, type CatalogCareer } from './career-matching';
import type { RiasecScores } from './types';

const records = catalogFile.records as { Carrera: string; 'Profesión (provisional)': string }[];
const catalog: CatalogCareer[] = [...new Map(records.map((r) => [r.Carrera, r['Profesión (provisional)']]))].map(
  ([name, occupation]) => ({ name, occupation }),
);
const flat: RiasecScores = { R: 50, I: 50, A: 50, S: 50, E: 50, C: 50 };
const peak = (high: Partial<RiasecScores>): RiasecScores => ({ R: 10, I: 10, A: 10, S: 10, E: 10, C: 10, ...high });
const familiesOf = (riasec: RiasecScores, extra = {}) =>
  recommendCareers(catalog, { riasec, ...extra }).map((m) => m.profile.family);

describe('Clasificación del catálogo', () => {
  it('clasifica las 657 carreras del Excel en una familia BIOVOC', () => {
    expect(catalog).toHaveLength(657);
    const unclassified = catalog.filter((c) => !scoreCareer(c, { riasec: flat }));
    expect(unclassified.map((c) => `${c.name} (${c.occupation})`)).toEqual([]);
  });

  it('cada carrera tiene una sola profesión en el Excel y slugs únicos', () => {
    const occupations = new Map<string, Set<string>>();
    for (const r of records) occupations.set(r.Carrera, (occupations.get(r.Carrera) ?? new Set()).add(r['Profesión (provisional)']));
    expect([...occupations.values()].every((s) => s.size === 1)).toBe(true);
    expect(new Set(catalog.map((c) => careerSlug(c.name))).size).toBe(catalog.length);
  });

  it('las excepciones apuntan a carreras y profesiones existentes', () => {
    const names = new Set(catalog.map((c) => c.name));
    for (const [name, target] of Object.entries(CAREER_OVERRIDES)) {
      expect(names.has(name), name).toBe(true);
      if (typeof target === 'string') expect(OCCUPATION_PROFILES[target], target).toBeDefined();
    }
  });

  it('usa todas las familias del cuadernillo', () => {
    const used = new Set(Object.values(OCCUPATION_PROFILES).map((p) => p.family));
    expect([...used].sort()).toEqual(Object.keys(CAREER_FAMILIES).sort());
  });

  it('genera el mismo slug que la migración de semillas', () => {
    expect(careerSlug('Ciencia de Datos')).toBe('ciencia-de-datos');
    expect(careerSlug('Comunicación Énfasis Publicidad')).toBe('comunicacion-enfasis-publicidad');
    expect(careerSlug('Enfermería (Nivel Técnico-Tecnológico)')).toBe('enfermeria-nivel-tecnico-tecnologico');
  });
});

describe('Recomendación según las respuestas', () => {
  it('perfiles distintos producen carreras distintas', () => {
    const a = recommendCareers(catalog, { riasec: peak({ I: 95, R: 80, C: 60 }) }).map((m) => m.slug);
    const b = recommendCareers(catalog, { riasec: peak({ S: 95, A: 75, E: 50 }) }).map((m) => m.slug);
    expect(a).toHaveLength(6);
    expect(b).toHaveLength(6);
    expect(a.filter((s) => b.includes(s))).toEqual([]);
  });

  it.each([
    [{ I: 95, R: 85, C: 60 }, ['FP-01', 'FP-02']],
    [{ S: 95, I: 80, R: 40 }, ['FP-03']],
    [{ E: 95, C: 85, I: 40 }, ['FP-04']],
    [{ A: 95, E: 80, S: 40 }, ['FP-06']],
    [{ S: 95, A: 85, C: 40 }, ['FP-07']],
    [{ E: 95, S: 85, I: 60 }, ['FP-05']],
  ] as [Partial<RiasecScores>, string[]][])('el perfil %o lleva a %o', (high, expected) => {
    const top = recommendCareers(catalog, { riasec: peak(high) })[0];
    expect(expected).toContain(top.profile.family);
    expect(top.score).toBeGreaterThan(70);
  });

  it('el bloque de familias (FP) cambia el resultado con el mismo RIASEC', () => {
    const riasec = peak({ I: 80, S: 80, R: 60 });
    const health = familiesOf(riasec, { families: { 'FP-03': 100, 'FP-02': 20, 'FP-01': 20 } });
    const science = familiesOf(riasec, { families: { 'FP-02': 100, 'FP-03': 20, 'FP-01': 20 } });
    expect(health[0]).toBe('FP-03');
    expect(science[0]).toBe('FP-02');
  });

  it('aptitudes y entornos se reflejan en la afinidad', () => {
    const career = catalog.find((c) => c.name === 'Medicina')!;
    const riasec = peak({ I: 90, S: 80 });
    const strong = scoreCareer(career, { riasec, aptitudes: { 'A-04': 100, 'A-05': 100 }, environments: { 'E-03': 100 } })!;
    const weak = scoreCareer(career, { riasec, aptitudes: { 'A-04': 0, 'A-05': 0 }, environments: { 'E-03': 0 } })!;
    expect(strong.score).toBeGreaterThan(weak.score + 20);
    expect(strong.components.aptitudes).toBe(100);
    expect(weak.components.environments).toBe(0);
  });

  it('da variedad: una carrera por profesión y como máximo la mitad por familia', () => {
    const matches = recommendCareers(catalog, { riasec: peak({ I: 100, R: 100, C: 100 }) });
    const occupations = matches.map((m) => m.profile.holland + m.career.occupation);
    expect(new Set(occupations).size).toBe(occupations.length);
    const perFamily = matches.reduce<Record<string, number>>((acc, m) => ({ ...acc, [m.profile.family]: (acc[m.profile.family] ?? 0) + 1 }), {});
    expect(Math.max(...Object.values(perFamily))).toBeLessThanOrEqual(3);
  });

  it('es determinista y respeta el límite y la bonificación', () => {
    const riasec = peak({ A: 90, E: 70, I: 50 });
    expect(recommendCareers(catalog, { riasec })).toEqual(recommendCareers(catalog, { riasec }));
    expect(recommendCareers(catalog, { riasec }, { limit: 3 })).toHaveLength(3);
    const boosted = recommendCareers(catalog, { riasec }, { bonus: (c) => (c.name === 'Teatro' ? 100 : 0) });
    expect(boosted[0].career.name).toBe('Teatro');
  });

  it('indica qué dimensiones comparte la carrera con el perfil', () => {
    const match = scoreCareer({ name: 'Derecho', occupation: 'Abogado' }, { riasec: peak({ E: 90, S: 80, I: 70 }) })!;
    expect(match.profile.holland).toBe('EIS');
    expect(match.sharedDimensions).toEqual(['E', 'I', 'S']);
  });
});
