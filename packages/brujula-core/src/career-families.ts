import type { RiasecDimension } from './types';

// Familias profesionales, aptitudes y entornos de la batería BIOVOC-18
// (docs/HERRAMIENTA_ORIENTACION_VOCACIONAL_15-18_ANOS.docx, bloques 2, 3 y 6).

export type FamilyCode = 'FP-01' | 'FP-02' | 'FP-03' | 'FP-04' | 'FP-05' | 'FP-06' | 'FP-07';
/** Bloque 2: A-01 verbal, A-02 numérica, A-03 viso-espacial, A-04 científico-natural, A-05 interpersonal, A-06 ejecutiva. */
export type AptitudeCode = 'A-01' | 'A-02' | 'A-03' | 'A-04' | 'A-05' | 'A-06';
/** Bloque 3: E-01 oficinas, E-02 aire libre, E-03 sanitario, E-04 industrial, E-05 laboratorio/I+D, E-06 educativo/social. */
export type EnvironmentCode = 'E-01' | 'E-02' | 'E-03' | 'E-04' | 'E-05' | 'E-06';

export interface CareerFamily {
  code: FamilyCode;
  name: string;
  /** Carreras representativas según el cuadernillo. */
  examples: string;
  /** Aptitudes clave, de mayor a menor peso (triangulación interés–aptitud–entorno). */
  aptitudes: readonly AptitudeCode[];
  /** Entornos laborales típicos de la familia. */
  environments: readonly EnvironmentCode[];
}

export const CAREER_FAMILIES: Record<FamilyCode, CareerFamily> = {
  'FP-01': {
    code: 'FP-01',
    name: 'Ingeniería, Tecnología, Arquitectura y Software',
    examples: 'Civil, Sistemas, Mecatrónica, Datos, Inteligencia Artificial, Arquitectura, Redes',
    aptitudes: ['A-02', 'A-03', 'A-06'],
    environments: ['E-04', 'E-05', 'E-01'],
  },
  'FP-02': {
    code: 'FP-02',
    name: 'Ciencias Exactas y Naturales',
    examples: 'Física, Matemáticas puras, Química, Biología, Biotecnología, Geología, Astronomía, Oceanografía',
    aptitudes: ['A-04', 'A-02'],
    environments: ['E-05', 'E-02'],
  },
  'FP-03': {
    code: 'FP-03',
    name: 'Ciencias de la Salud y Bienestar Humano',
    examples: 'Medicina, Odontología, Enfermería, Fisioterapia, Nutrición, Psicología Clínica, Farmacia',
    aptitudes: ['A-04', 'A-05'],
    environments: ['E-03', 'E-05'],
  },
  'FP-04': {
    code: 'FP-04',
    name: 'Ciencias Económicas, Negocios y Finanzas',
    examples: 'Administración de Empresas, Economía, Finanzas, Marketing Digital, Comercio Internacional, Logística',
    aptitudes: ['A-02', 'A-06', 'A-05'],
    environments: ['E-01'],
  },
  'FP-05': {
    code: 'FP-05',
    name: 'Ciencias Jurídicas, Sociales y Humanidades',
    examples: 'Derecho, Sociología, Ciencia Política, Trabajo Social, Filosofía, Historia, Relaciones Internacionales',
    aptitudes: ['A-01', 'A-05'],
    environments: ['E-01', 'E-06'],
  },
  'FP-06': {
    code: 'FP-06',
    name: 'Arte, Diseño, Comunicación y Publicidad',
    examples: 'Diseño Gráfico/Digital, Animación Digital, Cine, Comunicación Social, Periodismo, Música, Publicidad',
    aptitudes: ['A-03', 'A-01'],
    environments: ['E-06', 'E-01'],
  },
  'FP-07': {
    code: 'FP-07',
    name: 'Educación, Pedagogía y Servicios Comunitarios',
    examples: 'Pedagogía en diversas áreas, Educación Parvularia, Psicopedagogía, Gestión Educativa, Servicios Sociales',
    aptitudes: ['A-05', 'A-01'],
    environments: ['E-06'],
  },
};

export const FAMILY_CODES = Object.keys(CAREER_FAMILIES) as FamilyCode[];

/**
 * Perfil vocacional de una profesión: familia BIOVOC, familia secundaria
 * opcional, código Holland de tres letras y, si difiere del de su familia,
 * el entorno laboral típico.
 */
export interface OccupationProfile {
  family: FamilyCode;
  secondary?: FamilyCode;
  holland: `${RiasecDimension}${RiasecDimension}${RiasecDimension}`;
  environments?: readonly EnvironmentCode[];
}

const p = (
  family: FamilyCode,
  holland: OccupationProfile['holland'],
  extra: Omit<OccupationProfile, 'family' | 'holland'> = {},
): OccupationProfile => ({ family, holland, ...extra });

const OUTDOOR = ['E-02'] as const;
const INDUSTRY = ['E-04'] as const;
const LAB = ['E-05'] as const;

/**
 * Columna «Profesión (provisional)» de la hoja Maestra de Carreras.xlsx → perfil.
 * Los códigos Holland siguen la tipología RIASEC de cada ocupación (O*NET / CIUO-08).
 */
export const OCCUPATION_PROFILES: Record<string, OccupationProfile> = {
  // FP-01 · Ingeniería, tecnología, arquitectura y software
  'Analista de sistemas': p('FP-01', 'ICR'),
  'Desarrollador de software': p('FP-01', 'ICR', { environments: ['E-05', 'E-01'] }),
  'Especialista de seguridad informática': p('FP-01', 'ICR', { environments: ['E-05', 'E-01'] }),
  'Profesional de redes informáticas': p('FP-01', 'IRC'),
  'Técnico de redes informáticas': p('FP-01', 'RCI'),
  'Técnico de soporte informático': p('FP-01', 'RCI'),
  'Ingeniero de telecomunicaciones': p('FP-01', 'IRC'),
  'Técnico de telecomunicaciones': p('FP-01', 'RIC'),
  'Ingeniero electrónico': p('FP-01', 'IRC'),
  'Técnico electrónico': p('FP-01', 'RIC', { environments: INDUSTRY }),
  'Ingeniero eléctrico': p('FP-01', 'RIC', { environments: ['E-04', 'E-02'] }),
  'Técnico eléctrico': p('FP-01', 'RCI', { environments: INDUSTRY }),
  'Ingeniero mecánico': p('FP-01', 'RIC', { environments: INDUSTRY }),
  'Técnico en ingeniería mecánica': p('FP-01', 'RIC', { environments: INDUSTRY }),
  'Mecánico de vehículos': p('FP-01', 'RCI', { environments: INDUSTRY }),
  'Ingeniero industrial y de producción': p('FP-01', 'IEC', { secondary: 'FP-04', environments: ['E-04', 'E-01'] }),
  'Ingeniero químico': p('FP-01', 'IRC', { secondary: 'FP-02', environments: ['E-04', 'E-05'] }),
  'Técnico de procesos químicos': p('FP-01', 'RCI', { secondary: 'FP-02', environments: INDUSTRY }),
  'Ingeniero civil': p('FP-01', 'RIC', { environments: ['E-02', 'E-04'] }),
  'Técnico de construcción civil': p('FP-01', 'RCI', { environments: OUTDOOR }),
  'Ingeniero de minas y extracción': p('FP-01', 'RIC', { secondary: 'FP-02', environments: ['E-02', 'E-04'] }),
  'Arquitecto de edificaciones': p('FP-01', 'AIR', { secondary: 'FP-06', environments: ['E-01', 'E-02'] }),
  'Profesional de cartografía y topografía': p('FP-01', 'RIC', { secondary: 'FP-02', environments: OUTDOOR }),
  'Ingeniero de equipos biomédicos': p('FP-01', 'IRS', { secondary: 'FP-03', environments: ['E-05', 'E-03'] }),
  'Técnico de equipos biomédicos': p('FP-01', 'RIC', { secondary: 'FP-03', environments: ['E-03', 'E-04'] }),
  'Especialista de gestión de riesgos de desastres': p('FP-01', 'RIS', { secondary: 'FP-02', environments: ['E-02', 'E-01'] }),
  'Profesional de salud y seguridad ocupacional': p('FP-01', 'RIC', { secondary: 'FP-03', environments: INDUSTRY }),
  'Oficial de navegación': p('FP-01', 'REC', { environments: OUTDOOR }),

  // FP-02 · Ciencias exactas y naturales
  'Físico': p('FP-02', 'IRA', { environments: LAB }),
  'Estadístico': p('FP-02', 'ICR', { secondary: 'FP-01', environments: ['E-05', 'E-01'] }),
  'Químico': p('FP-02', 'IRC', { environments: LAB }),
  'Biólogo': p('FP-02', 'IRC', { environments: ['E-05', 'E-02'] }),
  'Geólogo': p('FP-02', 'IRC', { environments: ['E-02', 'E-05'] }),
  'Profesional de protección ambiental': p('FP-02', 'IRC', { secondary: 'FP-01', environments: OUTDOOR }),
  'Agrónomo': p('FP-02', 'RIE', { environments: OUTDOOR }),
  'Técnico agropecuario': p('FP-02', 'RIC', { environments: OUTDOOR }),
  'Profesional forestal': p('FP-02', 'RIC', { environments: OUTDOOR }),
  'Profesional de producción acuícola': p('FP-02', 'RIC', { environments: OUTDOOR }),
  'Profesional de producción animal': p('FP-02', 'RIE', { environments: OUTDOOR }),
  'Veterinario': p('FP-02', 'IRS', { secondary: 'FP-03', environments: ['E-03', 'E-02'] }),

  // FP-03 · Ciencias de la salud y bienestar humano
  'Médico general': p('FP-03', 'ISR'),
  'Odontólogo': p('FP-03', 'IRS'),
  'Profesional de enfermería': p('FP-03', 'SIC'),
  'Profesional de nivel medio de enfermería': p('FP-03', 'SRC'),
  'Profesional de obstetricia': p('FP-03', 'SIR'),
  'Fisioterapeuta': p('FP-03', 'SIR'),
  'Profesional de terapias de salud': p('FP-03', 'SIR'),
  'Terapeuta del lenguaje': p('FP-03', 'SIA'),
  'Nutricionista': p('FP-03', 'ISC'),
  'Farmacéutico': p('FP-03', 'ICS', { environments: ['E-03', 'E-05'] }),
  'Psicólogo': p('FP-03', 'ISA', { secondary: 'FP-05' }),
  'Optometrista': p('FP-03', 'ISR'),
  'Técnico en optometría y óptica': p('FP-03', 'RSC'),
  'Técnico de laboratorio clínico': p('FP-03', 'IRC', { environments: ['E-05', 'E-03'] }),
  'Profesional técnico de diagnóstico por imágenes': p('FP-03', 'RIS'),
  'Técnico de prótesis dentales': p('FP-03', 'RAI', { environments: ['E-05', 'E-03'] }),
  'Personal de atención prehospitalaria': p('FP-03', 'SRI', { environments: ['E-03', 'E-02'] }),
  'Agente de salud comunitaria': p('FP-03', 'SRC', { secondary: 'FP-07', environments: ['E-03', 'E-06'] }),
  'Cuidador de personas mayores': p('FP-03', 'SRC', { secondary: 'FP-07' }),
  'Especialista en tratamientos de belleza': p('FP-03', 'SAR', { secondary: 'FP-06', environments: ['E-03', 'E-01'] }),

  // FP-04 · Ciencias económicas, negocios y finanzas
  'Analista de gestión y organización': p('FP-04', 'ECI'),
  'Analista financiero': p('FP-04', 'CIE'),
  'Contador y auditor': p('FP-04', 'CEI'),
  'Técnico contable': p('FP-04', 'CEI'),
  'Economista': p('FP-04', 'ICE'),
  'Profesional de marketing y publicidad': p('FP-04', 'EAC', { secondary: 'FP-06' }),
  'Representante comercial': p('FP-04', 'ECS'),
  'Agente de comercio exterior y aduanas': p('FP-04', 'ECS'),
  'Técnico de coordinación logística': p('FP-04', 'CER', { environments: ['E-04', 'E-01'] }),
  'Especialista de recursos humanos': p('FP-04', 'SEC'),
  'Asistente administrativo ejecutivo': p('FP-04', 'CES'),
  'Profesional de servicios turísticos': p('FP-04', 'ESA', { environments: ['E-02', 'E-01'] }),
  'Recepcionista hotelero': p('FP-04', 'ESC'),

  // FP-05 · Ciencias jurídicas, sociales y humanidades
  'Abogado': p('FP-05', 'EIS'),
  'Especialista de políticas públicas': p('FP-05', 'ESI'),
  'Historiador y politólogo': p('FP-05', 'ISE'),
  'Sociólogo y antropólogo': p('FP-05', 'IAS', { environments: ['E-06', 'E-02'] }),
  'Trabajador social': p('FP-05', 'SEA', { secondary: 'FP-07', environments: ['E-06'] }),
  'Psicólogo organizacional': p('FP-05', 'ISE', { secondary: 'FP-04', environments: ['E-01'] }),
  'Traductor e intérprete': p('FP-05', 'ASC', { secondary: 'FP-06' }),
  'Archivista y curador': p('FP-05', 'ACI', { secondary: 'FP-06' }),
  'Bibliotecario': p('FP-05', 'CSA', { secondary: 'FP-07' }),
  'Profesional religioso': p('FP-05', 'SAE', { secondary: 'FP-07', environments: ['E-06'] }),
  'Inspector de policía e investigador': p('FP-05', 'ESR', { environments: ['E-02', 'E-01'] }),
  'Oficial de las fuerzas armadas': p('FP-05', 'ERS', { environments: OUTDOOR }),
  'Personal de las fuerzas armadas': p('FP-05', 'RES', { environments: OUTDOOR }),

  // FP-06 · Arte, diseño, comunicación y publicidad
  'Diseñador gráfico y multimedia': p('FP-06', 'AER'),
  'Diseñador de productos': p('FP-06', 'ARE', { secondary: 'FP-01', environments: ['E-04', 'E-01'] }),
  'Diseñador de interiores': p('FP-06', 'AER', { secondary: 'FP-01', environments: ['E-01'] }),
  'Profesional de producción audiovisual': p('FP-06', 'AER'),
  'Técnico de sonido y medios audiovisuales': p('FP-06', 'ARI', { secondary: 'FP-01' }),
  'Profesional de relaciones públicas': p('FP-06', 'EAS', { secondary: 'FP-04', environments: ['E-01'] }),
  'Periodista': p('FP-06', 'AEI', { secondary: 'FP-05' }),
  'Escritor y editor': p('FP-06', 'AIE', { secondary: 'FP-05' }),
  'Artista visual': p('FP-06', 'ARE'),
  'Fotógrafo': p('FP-06', 'ARE'),
  'Músico y compositor': p('FP-06', 'AES'),
  'Actor': p('FP-06', 'AES'),
  'Bailarín y coreógrafo': p('FP-06', 'ASR'),
  'Chef': p('FP-06', 'ARE', { secondary: 'FP-04', environments: INDUSTRY }),

  // FP-07 · Educación, pedagogía y servicios comunitarios
  'Especialista en educación': p('FP-07', 'SIA'),
  'Profesional de enseñanza': p('FP-07', 'SAI'),
  'Docente de educación inicial': p('FP-07', 'SAR'),
  'Docente de educación básica': p('FP-07', 'SAC'),
  'Docente de ciencias en secundaria': p('FP-07', 'SIC', { secondary: 'FP-02' }),
  'Docente de historia y ciencias sociales': p('FP-07', 'SAI', { secondary: 'FP-05' }),
  'Docente de lengua y literatura': p('FP-07', 'SAE', { secondary: 'FP-05' }),
  'Profesor de idiomas': p('FP-07', 'SAE'),
  'Profesor de artes': p('FP-07', 'ASE', { secondary: 'FP-06' }),
  'Profesor de música': p('FP-07', 'ASE', { secondary: 'FP-06' }),
  'Entrenador deportivo': p('FP-07', 'SRE', { environments: ['E-02', 'E-06'] }),
  'Orientador familiar': p('FP-07', 'SAI', { secondary: 'FP-03' }),
  'Bombero': p('FP-07', 'RSE', { secondary: 'FP-03', environments: OUTDOOR }),
};

/**
 * Carreras cuya profesión provisional del Excel no representa bien su área.
 * Apuntan a otra profesión de la tabla o tienen un perfil propio.
 */
export const CAREER_OVERRIDES: Record<string, OccupationProfile | string> = {
  // El Excel las asocia a «Físico» o «Economista», pero son deporte y docencia.
  'Ciencias de la Actividad Física Deportes y Recreación': 'Entrenador deportivo',
  'Ciencias de la Actividad Física y Deporte': 'Entrenador deportivo',
  'Ciencias de la Educación en la Especialización de Filosofía Sociología y Economía':
    'Docente de historia y ciencias sociales',
  // El cuadernillo ubica Datos e Inteligencia Artificial en FP-01.
  'Ciencia de Datos': p('FP-01', 'ICR', { secondary: 'FP-02', environments: ['E-05', 'E-01'] }),
  'Ciencia de Datos e Inteligencia Artificial': p('FP-01', 'ICR', { secondary: 'FP-02', environments: ['E-05', 'E-01'] }),
  'Gestión de la Inteligencia de Negocios': p('FP-04', 'ICE', { secondary: 'FP-01' }),
  // Negocios agrarios: el Excel los asocia a «Agrónomo».
  Agronegocios: p('FP-04', 'ERI', { secondary: 'FP-02' }),
  Biocomercio: p('FP-04', 'ERI', { secondary: 'FP-02' }),
  'Ingeniería Agronegocios Avaluos y Catastros': p('FP-04', 'ERC', { secondary: 'FP-02' }),
  // Oceanografía figura en FP-02 del cuadernillo.
  Oceanografia: p('FP-02', 'IRC', { environments: ['E-02', 'E-05'] }),
};

/** Perfil de una carrera: primero su excepción, luego su profesión. Null si no se puede clasificar. */
export function careerOccupationProfile(careerName: string, occupation: string): OccupationProfile | null {
  const override = CAREER_OVERRIDES[careerName];
  if (typeof override === 'string') return OCCUPATION_PROFILES[override] ?? null;
  if (override) return override;
  return OCCUPATION_PROFILES[occupation] ?? null;
}
