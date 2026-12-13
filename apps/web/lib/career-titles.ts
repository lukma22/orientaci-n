/**
 * Enlace entre las carreras del catálogo y el clasificador de títulos del INEC (CNTP),
 * para mostrar su desempleo por título (lib/employment.ts).
 *
 * Un código CNTP empieza por el nivel (1 técnico, 2 tecnólogo, 3 tercer nivel) y sigue con
 * campo amplio (2 dígitos), específico (1), detallado (2) y título (2). Aquí se guarda el código
 * SIN el nivel. Se indica el más preciso que tiene estimación publicada y representa la carrera:
 * '0910301' = Enfermería (título); '091' = Salud (campo específico).
 *
 * La asociación es orientativa, igual que la de carrera y profesión del Excel.
 */
type Rule = readonly [pattern: RegExp, code: string];
interface TitleField {
  /** Código si ninguna regla coincide con el nombre de la carrera. */
  code: string;
  /** Excepciones por nombre de carrera; gana la primera que coincida. */
  rules?: readonly Rule[];
}
const f = (code: string, ...rules: Rule[]): TitleField => ({ code, rules });

/** Reglas por nombre que valen para cualquier profesión. */
const NAME_RULES: readonly Rule[] = [
  [/^Ingeniería Administración de Empresas Énfasis/, '0410302'],
  [/^Ciencia de Datos/, '061'],
  [/Inteligencia de Negocios/, '041'],
  [/Agronegocios|^Biocomercio/, '041'],
  [/^Ciencias de la Actividad Física/, '1010301'],
  [/^Ciencias de la Educación (Mención|en la Especialización)/, '01104'],
];

/** Profesión del catálogo → campo CNTP de tercer nivel. */
const OCCUPATION_FIELDS: Record<string, TitleField> = {
  // 01 · Educación
  'Docente de ciencias en secundaria': f('01104'),
  'Docente de educación básica': f('01103', [/^Educación Básica$/, '0110301']),
  'Docente de educación inicial': f('01102', [/Educación Inicial|Parvulos/, '0110201']),
  'Docente de historia y ciencias sociales': f('01104'),
  'Docente de lengua y literatura': f('01104'),
  'Especialista en educación': f(
    '01101',
    [/^Ciencias de la Educación$/, '0110101'],
    [/^Educación Inicial/, '01102'],
    [/Psicopedagogía/, '0110501'],
    [/^Psicología/, '03104'],
    [/^Educación Física/, '01104'],
    [/Especial|Inclusiva/, '011'],
  ),
  'Profesional de enseñanza': f('01104'),
  'Profesor de artes': f('01104'),
  'Profesor de idiomas': f('0110406'),
  'Profesor de música': f('01104'),

  // 02 · Artes y humanidades
  Actor: f('021'),
  'Archivista y curador': f('02'),
  'Artista visual': f('021'),
  'Bailarín y coreógrafo': f('021'),
  'Diseñador de interiores': f('02102'),
  'Diseñador de productos': f('02102'),
  'Diseñador gráfico y multimedia': f('02102', [/Diseño Gráfico/, '0210205'], [/^Artes Plasticas/, '021']),
  'Escritor y editor': f('02'),
  Fotógrafo: f('021'),
  'Músico y compositor': f('021'),
  'Profesional de producción audiovisual': f('02101', [/Periodismo/, '03201']),
  'Profesional religioso': f('02'),
  'Técnico de sonido y medios audiovisuales': f('021', [/^Ingeniería/, '07104']),
  'Traductor e intérprete': f('02'),

  // 03 · Ciencias sociales, periodismo, información y derecho
  Abogado: f('0330101'),
  Bibliotecario: f('032'),
  Economista: f('03101', [/^Economía$|^Ciencias Económicas$/, '0310101']),
  'Historiador y politólogo': f('031', [/^Filosofía$|^Historia$/, '02']),
  Periodista: f('03201'),
  'Profesional de relaciones públicas': f('03201', [/^Comunicación$|Comunicación Social/, '0320101']),
  Psicólogo: f('03104', [/Clínic/, '0310401'], [/^Psicología$|^Ciencias Psicologicas$/, '0310403']),
  'Psicólogo organizacional': f('03104'),
  'Sociólogo y antropólogo': f('03105', [/^Lengua y Cultura$/, '02']),
  'Trabajador social': f('03105', [/Trabajo Social/, '0310507']),

  // 04 · Administración
  'Agente de comercio exterior y aduanas': f(
    '04106',
    [/Comercio Exterior/, '0410603'],
    [/^Logística/, '04'],
  ),
  'Analista de gestión y organización': f(
    '04103',
    [/Gestión Pública/, '0410301'],
    [/Turísticas y Hoteleras/, '0410306'],
    [/^Administración de Empresas/, '0410302'],
  ),
  'Analista financiero': f('04102', [/^Finanzas$|Tributación/, '0410203']),
  'Asistente administrativo ejecutivo': f('041'),
  'Contador y auditor': f('04101', [/Contab|Contadur/, '0410102']),
  'Especialista de políticas públicas': f('031', [/^Administración Pública$/, '0410301']),
  'Especialista de recursos humanos': f('04107'),
  'Profesional de marketing y publicidad': f(
    '04104',
    [/^Comunicación|^Ciencias de la Comunicación|^Publicidad$/, '03201'],
    [/^(Ingeniería )?(Marketing|Mercadotecnia)/, '0410401'],
  ),
  'Representante comercial': f('04104'),
  'Técnico contable': f('0410102'),

  // 05 · Ciencias naturales, matemáticas y estadística
  Biólogo: f('051', [/Biotecnología/, '0510106'], [/Biología|Biológicas|Biodiversidad/, '05101']),
  Estadístico: f('05'),
  Físico: f('053', [/^Nanotecnologia/, '05']),
  Geólogo: f('05302'),
  Químico: f('053'),

  // 06 · Tecnologías de la información y la comunicación
  'Analista de sistemas': f('0610401'),
  'Desarrollador de software': f(
    '061',
    [/^Matemáticas/, '05'],
    [/Sistemas (Inform|Comput|de Información)|de Sistemas/, '0610401'],
    [/Computación|Informática/, '0610101'],
  ),
  'Especialista de seguridad informática': f('061'),
  'Profesional de redes informáticas': f('061'),
  'Técnico de redes informáticas': f('061'),
  'Técnico de soporte informático': f('061'),

  // 07 · Ingeniería, industria y construcción
  'Arquitecto de edificaciones': f('0730301'),
  'Ingeniero civil': f('07302', [/^Ingeniería Civil/, '0730201']),
  'Ingeniero de equipos biomédicos': f('071'),
  'Ingeniero de minas y extracción': f('072'),
  'Ingeniero de telecomunicaciones': f('07104', [/Networking|Teleinformatica|Telemática/, '061']),
  'Ingeniero electrónico': f('07104', [/^Ingeniería Electrónica/, '0710402'], [/Eléctrica y/, '071']),
  'Ingeniero eléctrico': f('07103', [/^Ingeniería (Eléctrica|Electricidad)$/, '0710301']),
  'Ingeniero industrial y de producción': f(
    '07207',
    [/^Ingeniería Industrial$/, '0720703'],
    [/Textil|^Materiales$/, '072'],
    [/^Ingeniería Integral$/, '07'],
  ),
  'Ingeniero mecánico': f('07105', [/^Ingeniería Mecánica$/, '0710503'], [/Naval|Electromec|Eléctrico/, '071']),
  'Ingeniero químico': f(
    '07101',
    [/^Ingeniería Química$/, '0710102'],
    [/Agroindustria/, '07201'],
    [/Alimentos/, '0720101'],
  ),
  'Mecánico de vehículos': f('071'),
  'Profesional de cartografía y topografía': f('073', [/^Ciencias Geograficas/, '05']),
  'Profesional de protección ambiental': f(
    '07102',
    [/^Ingeniería Ambiental/, '0710201'],
    [/^Ecosistemas$|^Recursos Naturales/, '05'],
  ),
  'Técnico de construcción civil': f('073'),
  'Técnico de equipos biomédicos': f('071'),
  'Técnico de procesos químicos': f('07201'),
  'Técnico de telecomunicaciones': f('07104'),
  'Técnico electrónico': f('07104'),
  'Técnico eléctrico': f('07103'),
  'Técnico en ingeniería mecánica': f('071', [/^Mecánica Industrial/, '07105']),

  // 08 · Agricultura, silvicultura, pesca y veterinaria
  Agrónomo: f('08101', [/^Agronomía$|^Ingeniería Agronómica$/, '0810106']),
  'Profesional de producción acuícola': f('08'),
  'Profesional de producción animal': f('08101'),
  'Profesional forestal': f('08', [/Madera/, '072']),
  'Técnico agropecuario': f('08101'),
  Veterinario: f('0840101'),

  // 09 · Salud y bienestar
  'Agente de salud comunitaria': f('091'),
  'Cuidador de personas mayores': f('092'),
  Farmacéutico: f('09108', [/^Bioquimica y Farmacia$/, '0910801']),
  Fisioterapeuta: f('091'),
  'Médico general': f('0910205'),
  Nutricionista: f('091'),
  Odontólogo: f('0910101'),
  Optometrista: f('091'),
  'Orientador familiar': f('09'),
  'Personal de atención prehospitalaria': f('091'),
  'Profesional de enfermería': f('0910301'),
  'Profesional de nivel medio de enfermería': f('0910301'),
  'Profesional de obstetricia': f('09103'),
  'Profesional de terapias de salud': f('091'),
  'Profesional técnico de diagnóstico por imágenes': f('09104'),
  'Técnico de laboratorio clínico': f('09104', [/^Laboratorio Clínico/, '0910407']),
  'Técnico de prótesis dentales': f('091'),
  'Técnico en optometría y óptica': f('091'),
  'Terapeuta del lenguaje': f('091'),

  // 10 · Servicios
  Bombero: f('102'),
  Chef: f('10102', [/Gastronomía$|^Gastronomía|^Artes Culinarias/, '1010201']),
  'Entrenador deportivo': f('10103', [/^Pedagogía/, '01104']),
  'Especialista de gestión de riesgos de desastres': f('10'),
  'Especialista en tratamientos de belleza': f('101'),
  'Inspector de policía e investigador': f('102'),
  'Oficial de las fuerzas armadas': f('102'),
  'Oficial de navegación': f('10'),
  'Personal de las fuerzas armadas': f('102'),
  'Profesional de salud y seguridad ocupacional': f('10'),
  'Profesional de servicios turísticos': f(
    '10104',
    [/Turística y Hotelera|Turísticas y Hoteleras/, '0410306'],
    [/^(Ingeniería )?Turismo$/, '1010402'],
  ),
  'Recepcionista hotelero': f('10102'),
  'Técnico de coordinación logística': f('10'),
};

export interface CareerTitleInput {
  name: string;
  occupation: string;
  /** Nivel del Excel, p. ej. «TERCER NIVEL DE GRADO». */
  level: string;
}

/** Técnicos y tecnólogos: títulos exactos cuyo código difiere del de tercer nivel. */
const TECHNOLOGY_TITLES: readonly Rule[] = [
  [/Gestión del Talento Humano/, '0410702'],
  [/Marketing y Ventas/, '0410402'],
  [/Gastronomía/, '1010201'],
  [/Contabilidad/, '0410102'],
  [/Enfermería/, '0910301'],
];

/**
 * Códigos CNTP posibles para una carrera, del más específico al más general.
 * El último es siempre el nivel de formación.
 */
export function careerTitleCodes({ name, occupation, level }: CareerTitleInput): string[] {
  const field = OCCUPATION_FIELDS[occupation];
  const match = [...NAME_RULES, ...(field?.rules ?? [])].find(([pattern]) => pattern.test(name));
  const code = match?.[1] ?? field?.code;
  const digit = level.includes('GRADO') ? '3' : /^Técnico Superior/.test(name) ? '1' : '2';
  if (!code) return [];
  // Los títulos (7 dígitos) se numeran distinto en cada nivel; los campos coinciden.
  const title = digit === '3' ? code : TECHNOLOGY_TITLES.find(([pattern]) => digit === '2' && pattern.test(name))?.[1];
  const base = title ?? code;
  const lengths = [7, 5, 3, 2].filter((n) => n <= base.length && (n < 7 || title !== undefined));
  return [...lengths.map((n) => digit + base.slice(0, n)), digit];
}
