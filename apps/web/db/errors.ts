/** Faltan SUPABASE_URL, SUPABASE_SECRET_KEY o SUPABASE_PUBLISHABLE_KEY. */
export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super('Supabase no está configurado (SUPABASE_URL, SUPABASE_SECRET_KEY y SUPABASE_PUBLISHABLE_KEY).');
    this.name = 'DatabaseNotConfiguredError';
  }
}

/** El participante ya tiene su único test guardado. */
export class AssessmentAlreadyExistsError extends Error {
  constructor() {
    super('El participante ya completó el test.');
    this.name = 'AssessmentAlreadyExistsError';
  }
}

/** Ya existe un perfil con ese correo. */
export class ProfileAlreadyExistsError extends Error {
  constructor() {
    super('Ya existe un perfil con ese correo.');
    this.name = 'ProfileAlreadyExistsError';
  }
}

/** La base de datos rechazó el test porque faltan respuestas de preguntas activas. */
export class IncompleteAnswersError extends Error {
  constructor(detail?: string | null) {
    super(detail || 'Faltan respuestas de preguntas activas.');
    this.name = 'IncompleteAnswersError';
  }
}
