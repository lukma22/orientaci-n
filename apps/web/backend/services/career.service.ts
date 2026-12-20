import {
  CAREER_FAMILIES,
  RIASEC_LABELS,
  careerOccupationProfile,
  careerSlug,
  recommendCareers,
  scoreCareer,
  type CareerMatch,
  type CatalogCareer,
  type MatchingSignals,
  type OccupationProfile,
  type RiasecDimension,
  type RiasecScores,
} from '@brujula/core';
import type { CareerOfferReference, CareerRecommendation } from '../../contracts';
import catalogFile from '../../data/catalogo-academico.json';
import sampleFile from '../../data/carreras-muestra.json';

/** Fila de la hoja Maestra de Carreras.xlsx (una por carrera × universidad × sede). */
type OfferRow = (typeof catalogFile.records)[number];

interface ServerCareer extends CatalogCareer {
  slug: string;
  offers: OfferRow[];
}

/** Cuántas carreras se recomiendan, guardan y muestran por test. */
export const RECOMMENDATION_LIMIT = 5;
/** Universidades que se listan por carrera. */
const INSTITUTION_LIMIT = 10;
/** Puntos de desempate para carreras ofrecidas cerca del participante (la afinidad no cambia). */
const NEARBY_BONUS = { canton: 2, province: 1 } as const;

const SOURCES: Record<number, string> = {
  1: 'Vacantes web (octubre de 2026)',
  2: 'ENEMDU 2025',
  3: 'Vacantes web + ENEMDU 2025',
  4: 'IESS (marzo de 2025)',
  5: 'Vacantes web + IESS 2025',
  6: 'ENEMDU + IESS 2025',
  7: 'Vacantes web + ENEMDU + IESS 2025',
};

function normalized(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace('DISTRITO METROPOLITANO DE ', '')
    .trim();
}

/** Catálogo completo (657 carreras) agrupado por carrera; se construye una vez por proceso. */
let catalogCache: { list: ServerCareer[]; bySlug: Map<string, ServerCareer> } | null = null;
function careerCatalog() {
  if (catalogCache) return catalogCache;
  const byName = new Map<string, ServerCareer>();
  for (const row of catalogFile.records) {
    let career = byName.get(row.Carrera);
    if (!career) {
      career = {
        name: row.Carrera,
        slug: careerSlug(row.Carrera),
        occupation: row['Profesión (provisional)'],
        offerCount: 0,
        offers: [],
      };
      byName.set(row.Carrera, career);
    }
    career.offers.push(row);
    career.offerCount = career.offers.length;
  }
  const list = [...byName.values()];
  catalogCache = { list, bySlug: new Map(list.map((c) => [c.slug, c])) };
  return catalogCache;
}

/** Código Holland con que el motor puntúa cada carrera (slug → «IRC»). */
export function engineHollandCodes(): Map<string, string> {
  return new Map(careerCatalog().list.flatMap((c) => {
    const profile = careerOccupationProfile(c.name, c.occupation);
    return profile ? [[c.slug, profile.holland] as const] : [];
  }));
}

interface Location {
  province?: string;
  canton?: string;
}

function nearby(career: ServerCareer, location: Location) {
  const province = location.province ? normalized(location.province) : '';
  const canton = location.canton ? normalized(location.canton) : '';
  return {
    inCanton: !!canton && career.offers.some((o) => normalized(o['Cantón']) === canton),
    inProvince: !!province && career.offers.some((o) => normalized(o.Provincia) === province),
  };
}

/** Oferta del cantón, si no de la provincia, si no de Quito, si no la primera. */
function referenceOffer(career: ServerCareer, location: Location): OfferRow {
  const province = location.province ? normalized(location.province) : '';
  const canton = location.canton ? normalized(location.canton) : '';
  return (
    career.offers.find((o) => canton && normalized(o['Cantón']) === canton) ??
    career.offers.find((o) => province && normalized(o.Provincia) === province) ??
    career.offers.find((o) => normalized(o['Cantón']) === 'QUITO') ??
    career.offers[0]
  );
}

function toReference(offer: OfferRow): CareerOfferReference {
  return {
    university: offer.Universidad,
    level: offer.Nivel,
    province: offer.Provincia,
    canton: offer['Cantón'],
    incomeZone: offer.Zona ?? null,
    incomeP25: offer.P25 ?? null,
    incomeP50: offer.P50 ?? null,
    incomeP75: offer.P75 ?? null,
    incomeRecords: offer.Registros ?? null,
    source: SOURCES[Number(offer.Fuente)] ?? 'Catálogo proporcionado',
  };
}

/** Descripciones redactadas para las fichas de muestra; el resto se arma con su perfil. */
const WRITTEN_DESCRIPTIONS = new Map(sampleFile.careers.map((c) => [c.name, c.description]));

function describe(career: ServerCareer, profile: OccupationProfile): string {
  const written = WRITTEN_DESCRIPTIONS.get(career.name);
  if (written) return written;
  const [first, second, third] = [...profile.holland].map((d) => RIASEC_LABELS[d as RiasecDimension].toLowerCase());
  const family = CAREER_FAMILIES[profile.family].name;
  return (
    `Forma parte de la familia ${family}. Se asocia con el trabajo de ${career.occupation.toLowerCase()} ` +
    `y combina sobre todo intereses de tipo ${first} y ${second}, con un componente ${third}.`
  );
}

/** Universidades sin repetir: primero las del cantón, luego las de la provincia, luego las demás. */
function institutionsNear(career: ServerCareer, location: Location): string[] {
  const province = location.province ? normalized(location.province) : '';
  const canton = location.canton ? normalized(location.canton) : '';
  const rank = (o: OfferRow) =>
    (canton && normalized(o['Cantón']) === canton ? 0 : 2) - (province && normalized(o.Provincia) === province ? 1 : 0);
  const sorted = [...career.offers].sort((a, b) => rank(a) - rank(b));
  return [...new Set(sorted.map((o) => o.Universidad))].slice(0, INSTITUTION_LIMIT);
}

function toRecommendation(match: CareerMatch<ServerCareer>, location: Location): CareerRecommendation {
  const { career, profile } = match;
  const reference = referenceOffer(career, location);
  return {
    slug: career.slug,
    name: career.name,
    family: { code: profile.family, name: CAREER_FAMILIES[profile.family].name },
    hollandCode: profile.holland,
    occupation: career.occupation,
    ciuo: String(reference.CIUO),
    description: describe(career, profile),
    matchScore: match.score,
    components: match.components,
    sharedDimensions: match.sharedDimensions,
    levels: [...new Set(career.offers.map((o) => o.Nivel))],
    institutionCount: new Set(career.offers.map((o) => o.Universidad)).size,
    institutions: institutionsNear(career, location),
    offeredInProvince: nearby(career, location).inProvince,
    reference: toReference(reference),
  };
}

/**
 * Recomienda carreras del catálogo completo según las respuestas del test.
 * La afinidad sale del motor BIOVOC-18 de @brujula/core; la ubicación solo
 * desempata entre carreras con afinidad casi igual.
 */
export function recommendCareersForProfile(
  input: Location & { signals: MatchingSignals; limit?: number },
): CareerRecommendation[] {
  const location = { province: input.province, canton: input.canton };
  const matches = recommendCareers(careerCatalog().list, input.signals, {
    limit: input.limit ?? RECOMMENDATION_LIMIT,
    bonus: (career) => {
      const { inCanton, inProvince } = nearby(career, location);
      return inCanton ? NEARBY_BONUS.canton : inProvince ? NEARBY_BONUS.province : 0;
    },
  });
  return matches.map((m) => toRecommendation(m, location));
}

/**
 * Detalle de carreras ya recomendadas (guardadas como slugs), en el mismo orden.
 * La afinidad se recalcula con los puntajes guardados; los slugs desconocidos se omiten.
 */
export function describeRecommendedCareers(
  slugs: readonly string[],
  input: Location & { riasec: RiasecScores },
): CareerRecommendation[] {
  const { bySlug } = careerCatalog();
  const location = { province: input.province, canton: input.canton };
  // Los tests guardados antes de reducir el límite pueden tener más carreras.
  return slugs.slice(0, RECOMMENDATION_LIMIT).flatMap((slug) => {
    const career = bySlug.get(slug);
    const match = career && scoreCareer(career, { riasec: input.riasec });
    return match ? [toRecommendation(match, location)] : [];
  });
}
