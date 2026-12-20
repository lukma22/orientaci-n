// Errores de aplicación. backend/http/respond.ts los traduce a códigos HTTP.

/** Datos de entrada inválidos → 400. */
export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

/** Falta sesión o caducó → 401. */
export class UnauthorizedError extends Error {
  constructor(message = 'Inicia sesión para continuar.', readonly code = 'unauthorized') {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

/** Conflicto con datos existentes → 409 (correo en uso, test ya realizado). */
export class ConflictError extends Error {
  constructor(message: string, readonly code: string) {
    super(message);
    this.name = 'ConflictError';
  }
}

/** Acción repetida demasiado pronto → 429. */
export class TooManyRequestsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TooManyRequestsError';
  }
}

/** El correo no está configurado o el servidor SMTP falló → 503. */
export class MailUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MailUnavailableError';
  }
}

/** No hay un cuestionario activo y válido en la base de datos → 503. */
export class QuestionnaireUnavailableError extends Error {
  constructor(reason: string) {
    super(`El cuestionario no está disponible: ${reason}`);
    this.name = 'QuestionnaireUnavailableError';
  }
}

/** El registro pedido no existe → 404. */
export class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NotFoundError';
  }
}

/** Petición rechazada por seguridad (rol, origen o formato) → 403 / 415. */
export class ForbiddenRequestError extends Error {
  constructor(message: string, readonly status: 403 | 415) {
    super(message);
    this.name = 'ForbiddenRequestError';
  }
}
