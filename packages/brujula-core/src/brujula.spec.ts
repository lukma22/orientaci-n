import { describe, expect, it } from 'vitest';
import { computeProfile, profileFromScores, type ScoringItem } from './scoring';
import { RIASEC_ORDER } from './labels';

// Cuestionario sintético con la misma forma que el de la base (36 ítems, 6 por
// dimensión, intercalados, escala 1–5). Sin textos: solo claves y dimensiones.
const ITEMS: ScoringItem[] = Array.from({ length: 36 }, (_, i) => ({
  key: `riasec_${String(i + 1).padStart(2, '0')}`,
  dimension: RIASEC_ORDER[i % 6],
}));
const SCALE = [1, 2, 3, 4, 5];
const uniform = (v: number) => Object.fromEntries(ITEMS.map((q) => [q.key, String(v)]));

describe('computeProfile', () => {
  it.each([[1, 0], [3, 50], [5, 100]] as const)('normaliza una respuesta uniforme %i a %i', (value, score) => {
    const p = computeProfile(ITEMS, uniform(value), SCALE);
    expect(Object.values(p.riasec)).toEqual(Array(6).fill(score));
    expect(p.code).toBe('RIA');
    expect(p.hasTopTie).toBe(true);
  });
  it('suma las seis preguntas de cada dimensión', () => {
    const v: Record<string, string> = { R: '5', I: '4', A: '1', S: '2', E: '3', C: '1' };
    const answers = Object.fromEntries(ITEMS.map((q) => [q.key, v[q.dimension]]));
    const p = computeProfile(ITEMS, answers, SCALE);
    expect(p.riasec).toEqual({ R: 100, I: 75, A: 0, S: 25, E: 50, C: 0 });
    expect(p.code).toBe('RIE');
    expect(p.hasTopTie).toBe(false);
  });
  it('usa la dimensión indicada por la base aunque el número de ítems varíe', () => {
    const items: ScoringItem[] = [...RIASEC_ORDER.map((d, i) => ({ key: `k${i}`, dimension: d })), { key: 'extra', dimension: 'R' }];
    const p = computeProfile(items, { k0: 5, k1: 1, k2: 1, k3: 1, k4: 1, k5: 1, extra: 3 }, SCALE);
    expect(p.riasec.R).toBe(75);
    expect(p.code[0]).toBe('R');
  });
  it('respeta otra escala de la base (p. ej. 0–4)', () => {
    expect(computeProfile(ITEMS, uniform(2), [0, 1, 2, 3, 4]).riasec.R).toBe(50);
  });
  it('rechaza respuestas omitidas, fuera de escala y dimensiones sin preguntas', () => {
    const a = uniform(3);
    delete a.riasec_12;
    expect(() => computeProfile(ITEMS, a, SCALE)).toThrow(/Completa/);
    expect(() => computeProfile(ITEMS, { ...uniform(3), riasec_36: '6' }, SCALE)).toThrow(/Completa/);
    expect(() => computeProfile([{ key: 'a', dimension: 'R' }], { a: 3 }, SCALE)).toThrow(/no tiene preguntas/);
    expect(() => computeProfile(ITEMS, uniform(3), [3])).toThrow(/escala/);
  });
  it('señala el empate de la tercera dimensión con la cuarta', () => {
    const v: Record<string, string> = { R: '5', I: '4', A: '3', S: '3', E: '1', C: '1' };
    const answers = Object.fromEntries(ITEMS.map((q) => [q.key, v[q.dimension]]));
    expect(computeProfile(ITEMS, answers, SCALE).hasTopTie).toBe(true);
  });
});

describe('profileFromScores', () => {
  it('reconstruye el mismo perfil a partir de los puntajes guardados', () => {
    const answers = Object.fromEntries(ITEMS.map((q, i) => [q.key, String((i % 5) + 1)]));
    const computed = computeProfile(ITEMS, answers, SCALE);
    expect(profileFromScores(computed.riasec)).toEqual(computed);
  });
});
