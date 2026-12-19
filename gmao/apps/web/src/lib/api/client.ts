import type { components, paths } from '@gmao/contracts';

/** Los esquemas del contrato, para tipar la pantalla: `Esquema<'Orden'>`. */
export type Esquema<N extends keyof components['schemas']> = components['schemas'][N];

/** Error de la API: el servidor respondió con un código de error y `{ error }`. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type LowerMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';
export type Method = Uppercase<LowerMethod>;

type PathsFor<M extends LowerMethod> = {
  [P in keyof paths]: NonNullable<paths[P][M]> extends never ? never : P;
}[keyof paths];

type Op<P extends keyof paths, M extends LowerMethod> = NonNullable<paths[P][M]>;

type PathParams<O> = O extends { parameters: { path: infer T } } ? T : never;
type QueryParams<O> = O extends { parameters: { query?: infer T } } ? NonNullable<T> : never;
type JsonBody<O> = O extends { requestBody?: { content: { 'application/json': infer T } } }
  ? NonNullable<T>
  : O extends { requestBody: { content: { 'application/json': infer T } } }
    ? T
    : never;

type JsonOf<R> = R extends { content: { 'application/json': infer T } } ? T : never;
type RawSuccess<O> = O extends { responses: infer Rs }
  ? (200 extends keyof Rs ? JsonOf<Rs[200]> : never) | (201 extends keyof Rs ? JsonOf<Rs[201]> : never)
  : unknown;
export type ResponseOf<O> = [RawSuccess<O>] extends [never] ? unknown : RawSuccess<O>;
/** Lo que devuelve un GET de la API: `Respuesta<'/api/ordenes/{id}'>`. */
export type Respuesta<P extends PathsFor<'get'>> = ResponseOf<Op<P, 'get'>>;

type HasRequiredBody<O> = O extends { requestBody: { content: { 'application/json': unknown } } } ? true : false;
type NeedsOptions<O> = [PathParams<O>] extends [never] ? HasRequiredBody<O> : true;

export type ApiOptions<O> = ([PathParams<O>] extends [never] ? { params?: undefined } : { params: PathParams<O> }) &
  ([QueryParams<O>] extends [never] ? { query?: undefined } : { query?: QueryParams<O> }) &
  ([JsonBody<O>] extends [never] ? { body?: undefined } : { body?: JsonBody<O> }) & {
    fetcher?: typeof fetch;
  };

function buildUrl(path: string, params?: Record<string, string | number>, query?: Record<string, unknown>): string {
  const resolved = path.replace(/\{([^}]+)\}/g, (_, k: string) => encodeURIComponent(String(params?.[k] ?? '')));
  if (!query) return resolved;
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== null && v !== '') search.set(k, String(v));
  }
  const qs = search.toString();
  return qs ? `${resolved}?${qs}` : resolved;
}

/**
 * Llama a la API del servidor con rutas, parámetros, cuerpo y respuesta tipados desde `@gmao/contracts`.
 * Lanza `ApiError` con el mensaje del servidor si la respuesta no es correcta.
 */
export async function api<M extends Method, P extends PathsFor<Lowercase<M>>>(
  method: M,
  path: P,
  ...rest: NeedsOptions<Op<P, Lowercase<M>>> extends true
    ? [options: ApiOptions<Op<P, Lowercase<M>>>]
    : [options?: ApiOptions<Op<P, Lowercase<M>>>]
): Promise<ResponseOf<Op<P, Lowercase<M>>>> {
  const options = (rest[0] ?? {}) as {
    params?: Record<string, string | number>;
    query?: Record<string, unknown>;
    body?: unknown;
    fetcher?: typeof fetch;
  };
  const fetcher = options.fetcher ?? fetch;
  const init: RequestInit = { method, headers: { accept: 'application/json' } };
  if (options.body !== undefined) {
    init.headers = { ...init.headers, 'content-type': 'application/json' };
    init.body = JSON.stringify(options.body);
  }
  const res = await fetcher(buildUrl(String(path), options.params, options.query), init);
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const message =
      data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
        ? data.error
        : `Error ${res.status}`;
    throw new ApiError(res.status, message);
  }
  return data as ResponseOf<Op<P, Lowercase<M>>>;
}

/** El mensaje que se enseña cuando algo falla. */
export const mensajeDeError = (e: unknown): string =>
  e instanceof ApiError ? e.message : 'No se ha podido conectar con el servidor';
