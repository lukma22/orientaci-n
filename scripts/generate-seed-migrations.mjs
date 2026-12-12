// Genera la migración del catálogo académico a partir de los datos del repo:
//   - 0003_seed_career_catalog.sql ← apps/web/data/catalogo-academico.json
//                                    + apps/web/data/carreras-muestra.json (descripciones)
//
// Las preguntas y opciones del test (0002_seed_riasec36.sql) ya NO se generan:
// la base de datos es su única fuente y se editan allí.
//
// Uso (desde la raíz del repo):
//   node scripts/generate-seed-migrations.mjs
//
// Las migraciones generadas son el registro de lo que se aplicó: no edites una
// migración ya aplicada; si cambian las fuentes, genera una nueva versión.

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = (name) => join(root, 'supabase', 'migrations', name);
const readJson = (path) => JSON.parse(readFileSync(join(root, path), 'utf8'));

const sql = (value) => {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error(`Número inválido: ${value}`);
    return String(value);
  }
  return `'${String(value).replaceAll("'", "''")}'`;
};

const slugify = (text) =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const header = (title, source) =>
  `-- ${title}\n-- GENERADO por scripts/generate-seed-migrations.mjs a partir de ${source}.\n-- No editar a mano.\n\n`;

// -----------------------------------------------------------------------------
// 0003 · Catálogo académico
// -----------------------------------------------------------------------------
const catalog = readJson('apps/web/data/catalogo-academico.json').records;
const sample = readJson('apps/web/data/carreras-muestra.json').careers;
const descriptions = new Map(sample.map((c) => [c.name, c.description ?? '']));

// Debe coincidir con SOURCES de apps/web/lib/career-service.ts.
const incomeSources = {
  1: 'Vacantes web (octubre de 2026)',
  2: 'ENEMDU 2025',
  3: 'Vacantes web + ENEMDU 2025',
  4: 'IESS (marzo de 2025)',
  5: 'Vacantes web + IESS 2025',
  6: 'ENEMDU + IESS 2025',
  7: 'Vacantes web + ENEMDU + IESS 2025',
};

const careerNames = [...new Set(catalog.map((r) => r.Carrera.trim()))].sort((a, b) =>
  a.localeCompare(b, 'es')
);
const slugs = new Map();
for (const name of careerNames) {
  const slug = slugify(name);
  if (slugs.has(slug)) throw new Error(`Slug repetido "${slug}": ${slugs.get(slug)} / ${name}`);
  slugs.set(slug, name);
}
const institutionNames = [...new Set(catalog.map((r) => r.Universidad.trim()))].sort((a, b) =>
  a.localeCompare(b, 'es')
);

const offeringRows = catalog.map((r) =>
  '  (' +
  [
    r.Carrera.trim(),
    r.Universidad.trim(),
    r.Nivel,
    r.Provincia,
    r['Cantón'],
    r['Profesión (provisional)'] || null,
    r.CIUO || null,
    r.P25,
    r.P50,
    r.P75,
    r.Fuente,
    r.Zona,
    r.Registros,
    r['N cantón'],
    r['N web'],
    r['N ENEMDU'],
    r['N IESS'],
  ]
    .map(sql)
    .join(', ') +
    ')'
);

const seedCatalog =
  header(
    `Brújula · Catálogo académico (${careerNames.length} carreras, ${institutionNames.length} instituciones, ${catalog.length} ofertas)`,
    'apps/web/data/catalogo-academico.json (hoja Maestra de Carreras.xlsx)'
  ) +
  `insert into public.income_sources (id, label) values
${Object.entries(incomeSources)
  .map(([id, label]) => `  (${id}, ${sql(label)})`)
  .join(',\n')};

insert into public.institutions (name) values
${institutionNames.map((n) => `  (${sql(n)})`).join(',\n')};

insert into public.careers (slug, name, description) values
${careerNames.map((n) => `  (${sql(slugify(n))}, ${sql(n)}, ${sql(descriptions.get(n) ?? '')})`).join(',\n')};

insert into public.career_offerings (
  career_id, institution_id, level, province, canton,
  occupation_name, ciuo_code,
  income_p25, income_p50, income_p75, income_source_id, income_zone,
  income_records, n_canton, n_web, n_enemdu, n_iess
)
select
  c.id, i.id, d.level, d.province, d.canton,
  d.occupation_name, d.ciuo_code,
  d.p25, d.p50, d.p75, d.source_id, d.zone,
  d.records, d.n_canton, d.n_web, d.n_enemdu, d.n_iess
from (values
${offeringRows.join(',\n')}
) as d(
  career, institution, level, province, canton,
  occupation_name, ciuo_code,
  p25, p50, p75, source_id, zone,
  records, n_canton, n_web, n_enemdu, n_iess
)
join public.careers c on c.name = d.career
join public.institutions i on i.name = d.institution;

-- Verificación: aborta la migración si se perdió alguna fila en los joins.
do $$
begin
  if (select count(*) from public.career_offerings) <> ${catalog.length} then
    raise exception 'career_offerings: se esperaban % filas', ${catalog.length};
  end if;
end;
$$;
`;

writeFileSync(out('0003_seed_career_catalog.sql'), seedCatalog, 'utf8');

console.log(
  `0003: ${careerNames.length} carreras, ${institutionNames.length} instituciones, ${catalog.length} ofertas`
);
