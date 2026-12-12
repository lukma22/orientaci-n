import {
  CAREER_FAMILIES,
  careerOccupationProfile,
  type AptitudeCode,
  type EnvironmentCode,
  type FamilyCode,
  type OccupationProfile,
} from './career-families';
import { RIASEC_ORDER } from './labels';
import type { RiasecDimension, RiasecScores } from './types';

// Motor de recomendación de carreras (BIOVOC-18, apartado 4.2: triangulación
// de intereses, aptitudes, entorno y familias). Es puro: recibe el catálogo y
// los puntajes, no lee la base ni archivos.

/**
 * Puntajes del participante, 0–100 cada uno. El perfil RIASEC es obligatorio;
 * los demás bloques se usan solo si el instrumento los incluye.
 */
export interface MatchingSignals {
  riasec: RiasecScores;
  /** Bloque 2 (A-01…A-06). */
  aptitudes?: Partial<Record<AptitudeCode, number>>;
  /** Bloque 3 (E-01…E-06). */
  environments?: Partial<Record<EnvironmentCode, number>>;
  /** Bloque 6 (FP-01…FP-07). */
  families?: Partial<Record<FamilyCode, number>>;
}

export interface CatalogCareer {
  /** Nombre de la carrera (columna «Carrera» de la hoja Maestra). */
  name: string;
  /** Profesión provisional del Excel. */
  occupation: string;
  /** Ofertas (universidad × sede) en el catálogo; desempata a favor de la carrera más disponible. */
  offerCount?: number;
}

export interface MatchComponents {
  interests: number;
  families: number | null;
  aptitudes: number | null;
  environments: number | null;
}

export interface CareerMatch<C extends CatalogCareer = CatalogCareer> {
  career: C;
  slug: string;
  profile: OccupationProfile;
  /** Afinidad final, 0–100. */
  score: number;
  /** Afinidad por bloque, 0–100 (null si el bloque no se respondió). */
  components: MatchComponents;
  /** Letras del código Holland de la carrera que están en el top 3 del participante. */
  sharedDimensions: RiasecDimension[];
}

export interface RecommendOptions<C extends CatalogCareer> {
  /** Cuántas carreras devolver. Por defecto 6. */
  limit?: number;
  /** Máximo de carreras por profesión (evita variantes casi iguales). Por defecto 1. */
  maxPerOccupation?: number;
  /** Máximo por familia, para dar variedad. Por defecto la mitad del límite, redondeada hacia arriba. */
  maxPerFamily?: number;
  /** Puntos extra (0–100) por carrera, p. ej. si se ofrece en la provincia del participante. */
  bonus?: (career: C) => number;
}

/** Pesos de cada bloque; se reparten entre los bloques respondidos. */
export const MATCH_WEIGHTS = { interests: 0.5, families: 0.25, aptitudes: 0.15, environments: 0.1 } as const;

/** Peso de la 1.ª, 2.ª y 3.ª letra del código Holland de la carrera. */
const HOLLAND_LETTER_WEIGHTS = [3, 2, 1] as const;
/** La familia secundaria cuenta un 80 % de lo que valga la principal. */
const SECONDARY_FAMILY_FACTOR = 0.8;

/** Slug de una carrera; coincide con el de scripts/generate-seed-migrations.mjs. */
export function careerSlug(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/**
 * Mezcla el nivel absoluto (0–100) con la posición relativa dentro del propio
 * perfil: así un perfil plano no favorece a nadie y lo que más destaca pesa más.
 */
function blendedInterests(riasec: RiasecScores): Record<RiasecDimension, number> {
  const values = RIASEC_ORDER.map((d) => riasec[d]);
  const min = Math.min(...values);
  const spread = Math.max(...values) - min;
  return Object.fromEntries(
    RIASEC_ORDER.map((d) => {
      const absolute = clamp01(riasec[d] / 100);
      const relative = spread > 0 ? (riasec[d] - min) / spread : absolute;
      return [d, 0.5 * absolute + 0.5 * relative];
    }),
  ) as Record<RiasecDimension, number>;
}

function interestFit(holland: string, interests: Record<RiasecDimension, number>): number {
  let total = 0;
  [...holland].forEach((letter, i) => {
    total += HOLLAND_LETTER_WEIGHTS[i] * interests[letter as RiasecDimension];
  });
  return total / HOLLAND_LETTER_WEIGHTS.reduce((a, b) => a + b, 0);
}

function familyFit(profile: OccupationProfile, families: MatchingSignals['families']): number | null {
  const primary = families?.[profile.family];
  if (primary === undefined) return null;
  const secondary = profile.secondary ? families?.[profile.secondary] : undefined;
  return clamp01(Math.max(primary, (secondary ?? 0) * SECONDARY_FAMILY_FACTOR) / 100);
}

function aptitudeFit(profile: OccupationProfile, aptitudes: MatchingSignals['aptitudes']): number | null {
  const keys = CAREER_FAMILIES[profile.family].aptitudes;
  let total = 0;
  let weight = 0;
  keys.forEach((key, i) => {
    const value = aptitudes?.[key];
    if (value === undefined) return;
    const w = keys.length - i;
    total += w * clamp01(value / 100);
    weight += w;
  });
  return weight ? total / weight : null;
}

function environmentFit(profile: OccupationProfile, environments: MatchingSignals['environments']): number | null {
  const keys = profile.environments ?? CAREER_FAMILIES[profile.family].environments;
  const values = keys.map((k) => environments?.[k]).filter((v): v is number => v !== undefined);
  return values.length ? clamp01(Math.max(...values) / 100) : null;
}

function topDimensions(riasec: RiasecScores): RiasecDimension[] {
  return [...RIASEC_ORDER].sort((a, b) => riasec[b] - riasec[a]).slice(0, 3);
}

/** Afinidad de una carrera con los puntajes del participante, o null si no se puede clasificar. */
export function scoreCareer<C extends CatalogCareer>(career: C, signals: MatchingSignals): CareerMatch<C> | null {
  const profile = careerOccupationProfile(career.name, career.occupation);
  if (!profile) return null;

  const components = {
    interests: interestFit(profile.holland, blendedInterests(signals.riasec)),
    families: familyFit(profile, signals.families),
    aptitudes: aptitudeFit(profile, signals.aptitudes),
    environments: environmentFit(profile, signals.environments),
  };

  let total = 0;
  let weight = 0;
  for (const key of Object.keys(MATCH_WEIGHTS) as (keyof MatchComponents)[]) {
    const value = components[key];
    if (value === null) continue;
    total += MATCH_WEIGHTS[key] * value;
    weight += MATCH_WEIGHTS[key];
  }

  const top = topDimensions(signals.riasec);
  const pct = (v: number | null) => (v === null ? null : Math.round(v * 100));
  return {
    career,
    slug: careerSlug(career.name),
    profile,
    score: Math.round((100 * total) / weight),
    components: {
      interests: Math.round(components.interests * 100),
      families: pct(components.families),
      aptitudes: pct(components.aptitudes),
      environments: pct(components.environments),
    },
    sharedDimensions: [...profile.holland].filter((d) => top.includes(d as RiasecDimension)) as RiasecDimension[],
  };
}

/**
 * Carreras más afines, de mayor a menor. En un empate gana la carrera con más
 * ofertas y luego el nombre, para que el resultado sea estable. Se limita la
 * repetición por profesión y familia.
 */
export function recommendCareers<C extends CatalogCareer>(
  catalog: readonly C[],
  signals: MatchingSignals,
  options: RecommendOptions<C> = {},
): CareerMatch<C>[] {
  const limit = options.limit ?? 6;
  const maxPerOccupation = options.maxPerOccupation ?? 1;
  const maxPerFamily = options.maxPerFamily ?? Math.ceil(limit / 2);

  const ranked = catalog
    .map((career) => {
      const match = scoreCareer(career, signals);
      if (!match) return null;
      const bonus = options.bonus?.(career) ?? 0;
      return { match, rankScore: match.score + bonus };
    })
    .filter((m): m is { match: CareerMatch<C>; rankScore: number } => m !== null)
    .sort(
      (a, b) =>
        b.rankScore - a.rankScore ||
        (b.match.career.offerCount ?? 0) - (a.match.career.offerCount ?? 0) ||
        a.match.career.name.localeCompare(b.match.career.name, 'es'),
    );

  const perOccupation = new Map<string, number>();
  const perFamily = new Map<FamilyCode, number>();
  const picked: CareerMatch<C>[] = [];
  for (const { match } of ranked) {
    if (picked.length >= limit) break;
    const occupationKey = match.profile.holland + match.career.occupation;
    if ((perOccupation.get(occupationKey) ?? 0) >= maxPerOccupation) continue;
    if ((perFamily.get(match.profile.family) ?? 0) >= maxPerFamily) continue;
    perOccupation.set(occupationKey, (perOccupation.get(occupationKey) ?? 0) + 1);
    perFamily.set(match.profile.family, (perFamily.get(match.profile.family) ?? 0) + 1);
    picked.push(match);
  }
  return picked;
}
