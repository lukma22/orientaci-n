import { describe, expect, it } from 'vitest';
import catalog from '../data/catalogo-academico.json';
import { careerSlug } from '@brujula/core';
import { employmentForCareer, titleScope } from './employment';

const rows = [...new Map(catalog.records.map((r) => [`${r.Carrera}|${r.Nivel}`, r])).values()];
const estimate = (r: (typeof rows)[number]) =>
  employmentForCareer({
    slug: careerSlug(r.Carrera), name: r.Carrera, occupation: r['Profesión (provisional)'], ciuo: String(r.CIUO), reference: { level: r.Nivel },
  }).title;
const byName = (name: string) => estimate(rows.find((r) => r.Carrera === name)!);

describe('desempleo por título', () => {
  it('todas las carreras del catálogo tienen una tasa de su mismo nivel de estudios', () => {
    for (const r of rows) {
      const title = estimate(r);
      expect(title, r.Carrera).not.toBeNull();
      if (r.Nivel.includes('GRADO')) expect(title!.codigo[0], r.Carrera).toBe('3');
      else expect(['1', '2'], r.Carrera).toContain(title!.codigo[0]);
    }
  });

  it('usa el título exacto cuando hay estimación', () => {
    expect(byName('Derecho')?.codigo).toBe('30330101');
    expect(byName('Enfermería')?.codigo).toBe('30910301');
    expect(byName('Medicina')?.codigo).toBe('30910205');
    expect(byName('Tecnología Superior en Contabilidad')?.codigo).toBe('20410102');
  });

  it('si no la hay usa el campo de estudio y lo indica', () => {
    const nutrition = byName('Nutrición y Dietetica')!;
    expect(nutrition.codigo).toBe('3091');
    expect(titleScope(nutrition)).toEqual({ exact: false, label: 'desempleo en su campo de estudio' });
    expect(titleScope(byName('Derecho')!).exact).toBe(true);
  });
});
