import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { esCambioSimultaneo } from './simultaneo.ts';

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

const CAMBIO_SIMULTANEO = 'Esto acaba de cambiar mientras lo guardabas: recarga la pantalla y compruébalo';

/**
 * ¿Ha fallado porque la cuenta de Cloudflare ha gastado las lecturas o escrituras gratis de D1 de hoy? El mensaje es
 * del estilo de «exceeded D1's free tier daily row read limit».
 */
export const esCupoAgotado = (err: Error): boolean => /exceeded.*\bD1\b.*daily.*limit/i.test(err.message);

const CUPO_AGOTADO =
  'La base de datos ha gastado su cupo gratis de hoy. Vuelve sola a medianoche UTC (la 1:00 en invierno y las 2:00 en verano, hora peninsular)';

/** Convierte cualquier excepción en una respuesta `{ error }` con su código. */
export function handleError(err: Error, c: Context): Response {
  if (err instanceof HTTPException) {
    return c.json<ApiError>({ error: err.message }, err.status);
  }
  if (esCambioSimultaneo(err)) return c.json<ApiError>({ error: CAMBIO_SIMULTANEO }, 409);
  console.error(err);
  if (esCupoAgotado(err)) return c.json<ApiError>({ error: CUPO_AGOTADO }, 503);
  return c.json<ApiError>({ error: 'Error interno' }, 500);
}

/** Respuesta para rutas de la API que no existen. */
export function notFound(c: Context): Response {
  return c.json<ApiError>({ error: 'No encontrado' }, 404);
}
