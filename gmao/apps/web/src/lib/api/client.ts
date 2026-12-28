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

/** Cuánto vale una respuesta ya pedida al volver a una pantalla. */
const VALIDEZ = 30_000;
type Recibida = { ok: boolean; status: number; texto: string; enCurso: boolean };
const guardadas = new Map<string, { hasta: number; respuesta: Promise<Recibida> }>();
let enVuelo = 0;

async function pedir(fetcher: typeof fetch, url: string, init: RequestInit): Promise<Recibida> {
  enVuelo++;
  try {
    const res = await fetcher(url, init);
    const enCurso = res.headers.get('idempotencia') === 'en-curso';
    return { ok: res.ok, status: res.status, texto: await res.text(), enCurso };
  } finally {
    enVuelo--;
  }
}

/**
 * Las consultas se recuerdan unos segundos: al volver a una pantalla sale al momento, sin esperar al servidor. Se guarda
 * el texto y no el objeto, para que nadie cambie sin querer lo que verá la siguiente pantalla. Los errores no se guardan.
 */
function consultar(url: string, init: RequestInit): Promise<Recibida> {
  const ahora = Date.now();
  const previa = guardadas.get(url);
  if (previa && previa.hasta > ahora) return previa.respuesta;
  for (const [k, g] of guardadas) if (g.hasta <= ahora) guardadas.delete(k);
  const respuesta = pedir(fetch, url, init);
  guardadas.set(url, { hasta: ahora + VALIDEZ, respuesta });
  const quitar = () => {
    if (guardadas.get(url)?.respuesta === respuesta) guardadas.delete(url);
  };
  respuesta.then((r) => r.ok || quitar(), quitar);
  return respuesta;
}

/** Cuánto se recuerda una escritura que se quedó sin respuesta, para reconocerla si se vuelve a enviar. */
const ESPERA_REINTENTO = 10 * 60_000;
type Envio = { clave: string; hasta: number; enMarcha: Promise<Recibida> | null };
const envios = new Map<string, Envio>();

const claveNueva = () =>
  [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');

/**
 * Cualquier escritura puede cambiar lo que se ve en otra pantalla: se olvida todo lo consultado, antes y después.
 *
 * Cada escritura lleva una clave para que el servidor no la haga dos veces (ADR 0021). Con dos pulsaciones seguidas
 * se envía una sola vez. Si se corta la conexión no se sabe si llegó: al repetirla va con la misma clave.
 */
async function escribir(fetcher: typeof fetch, url: string, init: RequestInit): Promise<Recibida> {
  const ahora = Date.now();
  for (const [k, e] of envios) if (!e.enMarcha && e.hasta <= ahora) envios.delete(k);
  const firma = `${init.method} ${url} ${typeof init.body === 'string' ? init.body : ''}`;
  const envio = envios.get(firma) ?? { clave: claveNueva(), hasta: 0, enMarcha: null };
  if (envio.enMarcha) return envio.enMarcha;
  envios.set(firma, envio);
  guardadas.clear();
  envio.enMarcha = pedir(fetcher, url, { ...init, headers: { ...init.headers, 'idempotency-key': envio.clave } });
  try {
    const res = await envio.enMarcha;
    // Con un 5xx o «en curso» tampoco se sabe si se guardó: se conserva la clave.
    if (res.status < 500 && !res.enCurso) envios.delete(firma);
    return res;
  } finally {
    envio.enMarcha = null;
    envio.hasta = Date.now() + ESPERA_REINTENTO;
    guardadas.clear();
  }
}

/** Espera a que no quede ninguna petición en marcha, tampoco las que se encadenan al llegar otra. */
export async function datosListos(): Promise<void> {
  const respiro = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
  await respiro(0);
  while (enVuelo > 0) await respiro(10);
}

let confirmar: (() => Promise<boolean>) | null = null;
/** Quién pregunta a la persona cuando el servidor pide confirmar que es ella (428). Devuelve cómo dejar de hacerlo. */
export function alPedirConfirmacion(f: () => Promise<boolean>): () => void {
  confirmar = f;
  return () => {
    if (confirmar === f) confirmar = null;
  };
}

let sesionPerdida: (() => void) | null = null;
/** A quién se avisa si el servidor dice que ya no hay sesión (401). Devuelve cómo dejar de hacerlo. */
export function alPerderSesion(f: () => void): () => void {
  sesionPerdida = f;
  return () => {
    if (sesionPerdida === f) sesionPerdida = null;
  };
}

function leerJson(texto: string): unknown {
  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }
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
  const init: RequestInit = { method, headers: { accept: 'application/json' } };
  if (options.body !== undefined) {
    init.headers = { ...init.headers, 'content-type': 'application/json' };
    init.body = JSON.stringify(options.body);
  }
  const url = buildUrl(String(path), options.params, options.query);
  // Con un `fetcher` propio (la sesión, las pruebas) se pregunta siempre al servidor.
  const enviar = () =>
    method !== 'GET'
      ? escribir(options.fetcher ?? fetch, url, init)
      : options.fetcher
        ? pedir(options.fetcher, url, init)
        : consultar(url, init);
  let res = await enviar();
  // Una operación sensible: se confirma la identidad y se repite la misma petición, una vez.
  if (res.status === 428 && confirmar && (await confirmar())) res = await enviar();
  if (res.status === 401 && !options.fetcher) sesionPerdida?.();
  const data = leerJson(res.texto);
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
