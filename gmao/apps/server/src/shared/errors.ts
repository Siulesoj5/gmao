import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { ContentfulStatusCode } from 'hono/utils/http-status';

/** Forma de cualquier respuesta de error de la API (ver `ApiError` en el contrato). */
export interface ApiError {
  error: string;
}

/** Error con código HTTP que las rutas lanzan para responder `{ error }`. */
export class ApiException extends HTTPException {
  constructor(status: ContentfulStatusCode, message: string) {
    super(status, { message });
  }
}

/** Atajo para lanzar un `ApiException` en una expresión: `const x = valor ?? fail(404, 'No existe')`. */
export function fail(status: ContentfulStatusCode, message: string): never {
  throw new ApiException(status, message);
}

/** Convierte cualquier excepción en una respuesta `{ error }` con su código. */
export function handleError(err: Error, c: Context): Response {
  if (err instanceof HTTPException) {
    return c.json<ApiError>({ error: err.message }, err.status);
  }
  console.error(err);
  return c.json<ApiError>({ error: 'Error interno' }, 500);
}

/** Respuesta para rutas de la API que no existen. */
export function notFound(c: Context): Response {
  return c.json<ApiError>({ error: 'No encontrado' }, 404);
}
