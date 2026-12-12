import { ForbiddenRequestError, ValidationError } from '../errors/app-errors';

/**
 * Lee el cuerpo JSON de una petición que modifica datos.
 * Protección CSRF básica para las cookies de sesión:
 *  - exige Content-Type application/json (un formulario de otro sitio no puede enviarlo
 *    sin una petición previa CORS que el navegador bloquea);
 *  - si el navegador envía Origin, debe coincidir con el host de la aplicación.
 */
export async function readJsonBody(request: Request): Promise<unknown> {
  const origin = request.headers.get('origin');
  if (origin) {
    const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
    let originHost = '';
    try {
      originHost = new URL(origin).host;
    } catch {
      // Origin mal formado: se rechaza abajo.
    }
    if (!host || originHost !== host) throw new ForbiddenRequestError('Origen no permitido.', 403);
  }
  if (!(request.headers.get('content-type') ?? '').toLowerCase().includes('application/json')) {
    throw new ForbiddenRequestError('La petición debe enviarse como JSON.', 415);
  }
  try {
    return await request.json();
  } catch {
    throw new ValidationError('Solicitud inválida.');
  }
}
