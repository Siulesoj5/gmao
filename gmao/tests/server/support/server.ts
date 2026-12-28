import type { paths } from '@gmao/contracts';
import { createApp } from '../../../apps/server/src/app.ts';
import type { Env } from '../../../apps/server/src/env.ts';
import type { Especialidad, Rol } from '../../../apps/server/src/features/usuarios/domain/roles.ts';
import { hashPassword, randomHex, sha256 } from '../../../apps/server/src/shared/crypto.ts';
import { assertContractQuery, assertContractRequest, assertContractResponse } from './contract.ts';
import { consultasHechas, createTestDb } from './d1.ts';
import { MAX_CONSULTAS } from './lecturas.ts';

/**
 * Un servidor para las pruebas de la API: la app de verdad (src/app.ts) con una base de datos nueva.
 * La base de datos trae las migraciones aplicadas (también la taxonomía y la organización 1), pero ni personas ni
 * máquinas.
 *
 *   const s = createTestServer();
 *   const jefa = await s.persona({ rol: 'responsable' });
 *   const { status, data } = await s.api('GET', '/api/yo', { as: jefa }); // respuesta tipada desde OpenAPI
 *
 * Cada respuesta (y cada cuerpo enviado con `api`) se valida contra el contrato: si no lo cumple, la prueba falla.
 * También falla si una petición hace más consultas a la base de datos de las que deja D1.
 */

export interface PersonaDePrueba {
  id: number;
  email: string;
  nombre: string;
  rol: Rol;
  password: string;
  /** Cookie de una sesión ya abierta para esta persona. */
  cookie: string;
}

export interface RequestOptions {
  body?: unknown;
  as?: PersonaDePrueba;
  cookie?: string;
  headers?: Record<string, string>;
  validateRequest?: boolean;
}

export type TestResponse = Omit<Response, 'json'> & {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  json<T = any>(): Promise<T>;
};

type LowerMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';
type MethodUpper = Uppercase<LowerMethod>;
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
type ResponseOf<O> = [RawSuccess<O>] extends [never] ? unknown : RawSuccess<O>;

export type TypedApiOptions<O> = { as?: PersonaDePrueba; cookie?: string; headers?: Record<string, string> } & ([
  PathParams<O>,
] extends [never]
  ? { params?: undefined }
  : { params: PathParams<O> }) &
  ([QueryParams<O>] extends [never] ? { query?: undefined } : { query?: QueryParams<O> }) &
  ([JsonBody<O>] extends [never] ? { body?: undefined } : { body?: JsonBody<O> });

/** Contraseña que cumple todas las reglas. */
export const GOOD_PASSWORD = 'Contraseña-segura-123';

let counter = 0;
// Con el mismo resumen para todas las personas de prueba, PBKDF2 (lento a propósito) se calcula una sola vez.
let hashed: Promise<{ hash: string; salt: string }> | undefined;

export function createTestServer(options: { env?: Partial<Env> } = {}) {
  const db = createTestDb();
  const env = { DB: db, ASSETS: { fetch: () => new Response('') }, ...options.env } as unknown as Env;
  const app = createApp();
  const pending: Promise<unknown>[] = [];
  const ctx = {
    waitUntil: (p: Promise<unknown>) => void pending.push(p),
    passThroughOnException: () => {},
    props: {},
  } as unknown as ExecutionContext;

  async function request(method: string, path: string, o: RequestOptions = {}): Promise<TestResponse> {
    const headers: Record<string, string> = { ...o.headers };
    const cookie = o.as?.cookie ?? o.cookie;
    if (cookie) headers.cookie = cookie;
    let body: BodyInit | undefined;
    if (o.body !== undefined) {
      body = typeof o.body === 'string' ? o.body : JSON.stringify(o.body);
      headers['content-type'] ??= 'application/json';
    }
    const antes = consultasHechas(db);
    const res = await app.request(`http://gmao.test${path}`, { method, headers, body }, env, ctx);
    const hechas = consultasHechas(db) - antes;
    if (hechas > MAX_CONSULTAS)
      throw new Error(`${method} ${path} hace ${hechas} consultas a la base de datos: D1 deja ${MAX_CONSULTAS}`);
    if (res.status === 200 || res.status === 201) await assertContractQuery(method, path);
    if (o.validateRequest && headers['content-type']?.includes('application/json') && o.body !== undefined) {
      const parsed: unknown = typeof o.body === 'string' ? JSON.parse(o.body) : o.body;
      await assertContractRequest(method, path, parsed);
    }
    await assertContractResponse(method, path, res);
    return res;
  }

  /** Llamada tipada contra `paths` de `@gmao/contracts`: devuelve `{ status, headers, data }`. */
  async function api<M extends MethodUpper, P extends PathsFor<Lowercase<M>>>(
    method: M,
    path: P,
    ...rest: [PathParams<Op<P, Lowercase<M>>>] extends [never]
      ? [options?: TypedApiOptions<Op<P, Lowercase<M>>>]
      : [options: TypedApiOptions<Op<P, Lowercase<M>>>]
  ): Promise<{ status: number; headers: Headers; data: ResponseOf<Op<P, Lowercase<M>>> }> {
    const o = (rest[0] ?? {}) as {
      params?: Record<string, string | number>;
      query?: Record<string, unknown>;
      body?: unknown;
      as?: PersonaDePrueba;
      cookie?: string;
      headers?: Record<string, string>;
    };
    let resolved = o.params
      ? String(path).replace(/\{([^}]+)\}/g, (_, k: string) => encodeURIComponent(String(o.params![k] ?? '')))
      : String(path);
    if (o.query) {
      const qs = new URLSearchParams();
      for (const [k, v] of Object.entries(o.query)) if (v !== undefined && v !== null) qs.set(k, String(v));
      const s = qs.toString();
      if (s) resolved = `${resolved}?${s}`;
    }
    const res = await request(method, resolved, {
      as: o.as,
      cookie: o.cookie,
      headers: o.headers,
      body: o.body,
      validateRequest: true,
    });
    const data = (await res.json().catch(() => null)) as ResponseOf<Op<P, Lowercase<M>>>;
    return { status: res.status, headers: res.headers, data };
  }

  /**
   * Abre una sesión directamente en la base de datos y devuelve su cookie. Está recién verificada y con el segundo
   * factor comprobado; quien lo necesita, lo tiene ya configurado (así las pruebas de otras cosas no lo repiten).
   */
  async function sesionPara(usuarioId: number): Promise<string> {
    const token = randomHex(32);
    const caduca = new Date(Date.now() + 86_400_000).toISOString();
    await db.batch([
      db
        .prepare(
          `INSERT INTO sesiones (token_hash, usuario_id, caduca, segundo_factor, verificada, ultima_actividad)
           VALUES (?, ?, ?, datetime('now'), datetime('now'), datetime('now'))`,
        )
        .bind(await sha256(token), usuarioId, caduca),
      db
        .prepare(
          `INSERT INTO segundo_factor (usuario_id, confirmado)
           SELECT id, datetime('now') FROM usuarios WHERE id = ? AND rol IN ('administrador', 'plataforma', 'soporte')
           ON CONFLICT DO NOTHING`,
        )
        .bind(usuarioId),
    ]);
    return `gmao_sesion=${token}`;
  }

  /** Da por configurado el segundo factor de alguien a quien se le dan permisos de administración. */
  const conSegundoFactor = (usuarioId: number) =>
    db
      .prepare("INSERT INTO segundo_factor (usuario_id, confirmado) VALUES (?, datetime('now')) ON CONFLICT DO NOTHING")
      .bind(usuarioId)
      .run();

  /** Crea una persona activa, con su contraseña ya puesta y una sesión abierta. Por defecto, operador de mecánica. */
  async function persona(
    o: {
      rol?: Rol;
      especialidad?: Especialidad | '';
      nombre?: string;
      email?: string;
      debe_cambiar_contrasena?: 0 | 1;
      organizacion_id?: number;
    } = {},
  ): Promise<PersonaDePrueba> {
    counter += 1;
    const rol = o.rol ?? 'operador';
    const nombre = o.nombre ?? `Persona ${counter}`;
    const email = o.email ?? `persona${counter}@ejemplo.org`;
    const especialidad = o.especialidad ?? (rol === 'tecnico' || rol === 'operador' ? 'mecanica' : '');
    hashed ??= hashPassword(GOOD_PASSWORD);
    const { hash, salt } = await hashed;
    const r = await db
      .prepare(
        `INSERT INTO usuarios (nombre, email, password_hash, password_salt, rol, especialidad, debe_cambiar_contrasena,
           organizacion_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(nombre, email, hash, salt, rol, especialidad, o.debe_cambiar_contrasena ?? 0, o.organizacion_id ?? 1)
      .run();
    const id = Number(r.meta.last_row_id);
    return { id, nombre, email, rol, password: GOOD_PASSWORD, cookie: await sesionPara(id) };
  }

  /** Da de alta una máquina de la clase indicada (por defecto, un torno) directamente en la base de datos. */
  async function maquina(
    o: {
      codigo?: string;
      nombre?: string;
      clase?: string;
      criticidad?: 'A' | 'B' | 'C';
      organizacion_id?: number;
    } = {},
  ): Promise<number> {
    counter += 1;
    const r = await db
      .prepare(
        `INSERT INTO activos (codigo, nombre, clase_id, criticidad, organizacion_id)
         VALUES (?, ?, (SELECT id FROM tax_clases WHERE codigo = ?), ?, ?)`,
      )
      .bind(
        o.codigo ?? `M-${counter}`,
        o.nombre ?? `Máquina ${counter}`,
        o.clase ?? 'TOR',
        o.criticidad ?? 'B',
        o.organizacion_id ?? 1,
      )
      .run();
    return Number(r.meta.last_row_id);
  }

  /**
   * Crea una organización directamente en la base de datos (por defecto, activa y colgando de la 1, que es la que
   * traen las migraciones y a la que pertenecen las personas de prueba).
   */
  async function organizacion(
    o: { codigo?: string; nombre?: string; padre_id?: number | null; estado?: string } = {},
  ): Promise<number> {
    counter += 1;
    const r = await db
      .prepare('INSERT INTO organizaciones (codigo, nombre, padre_id, estado) VALUES (?, ?, ?, ?)')
      .bind(
        o.codigo ?? `ORG-${counter}`,
        o.nombre ?? `Organización ${counter}`,
        o.padre_id === undefined ? 1 : o.padre_id,
        o.estado ?? 'activa',
      )
      .run();
    return Number(r.meta.last_row_id);
  }

  /** Espera a lo que la app dejó pendiente con `waitUntil` (por ejemplo, apuntar la última conexión). */
  const settle = () => Promise.all(pending.splice(0));

  return { app, db, env, request, api, persona, maquina, organizacion, sesionPara, conSegundoFactor, settle };
}

export type TestServer = ReturnType<typeof createTestServer>;

/** La cookie que deja una respuesta (`nombre=valor`), o '' si no deja ninguna con ese nombre. */
export function cookieFrom(res: TestResponse, name: string): string {
  const all = res.headers.getSetCookie();
  const found = all.find((c) => c.startsWith(`${name}=`));
  return found ? found.split(';')[0]! : '';
}
