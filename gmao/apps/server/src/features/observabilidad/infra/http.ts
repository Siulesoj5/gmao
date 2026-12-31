import { Hono, type MiddlewareHandler } from 'hono';
import { matchedRoutes } from 'hono/route';
import type { AppEnv } from '../../../env.ts';
import { orgDe, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { flag, nowStamp, optionalId } from '../../../shared/http.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { atiende } from '../../expedientes/infra/http.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { ORGANIZACION_CENTRAL } from '../../usuarios/domain/roles.ts';
import {
  comprobarUmbrales,
  DIAS_METRICAS,
  esMetrica,
  grupoDe,
  horaDe,
  METRICAS,
  type Metrica,
  MS_LENTA,
  nivel,
  NOMBRES_METRICAS,
  resumir,
  type Sentido,
  textoAlerta,
  type Tramo,
} from '../domain/metricas.ts';

/**
 * Observabilidad (ADR 0067): métricas de las peticiones, del estado de la instalación y alertas con umbrales que se
 * pueden cambiar. Es de la instalación entera: la ven quien atiende la plataforma y quien gestiona los ajustes de la
 * organización central. Se monta en /api/observabilidad.
 */
export const observabilidad = new Hono<AppEnv>();

const central = (u: SessionUser) => orgDe(u) === ORGANIZACION_CENTRAL && tiene(u, 'ajustes.gestionar');
/** Quien ve las métricas. */
export const vigila = (u: SessionUser): boolean => atiende(u) || central(u);
/** Quien cambia los umbrales y manda alertas de prueba. */
export const ajusta = (u: SessionUser): boolean => !u.tecnica && !u.soporte && (u.rol === 'plataforma' || central(u));

const HORA_MS = 3_600_000;
const sello = (d: Date) => nowStamp(d);

/**
 * Cuenta cada petición de la API en su hora y su grupo de rutas, y devuelve el identificador de la petición
 * (`x-correlacion`) para encontrarla en los registros y en la auditoría. Nunca hace fallar la petición.
 */
export const medir: MiddlewareHandler<AppEnv> = async (c, next) => {
  const inicio = Date.now();
  await next();
  const ms = Date.now() - inicio;
  const estado = c.res.status;
  const correlacion = c.get('correlacion') ?? '';
  if (correlacion) c.res.headers.set('x-correlacion', correlacion);
  // La ruta registrada que atendió la petición (las intermedias son «ALL»); así el número de grupos no crece con lo que
  // se le ocurra pedir a nadie.
  let grupo: string;
  try {
    const ruta = matchedRoutes(c)
      .filter((r) => r.method !== 'ALL')
      .at(-1);
    grupo = ruta ? grupoDe(ruta.path) : 'sin_ruta';
  } catch {
    grupo = 'sin_ruta';
  }
  if (estado >= 500) console.error(JSON.stringify({ aviso: 'fallo del servidor', correlacion, grupo, estado, ms }));
  const escribir = c.env.DB.prepare(
    `INSERT INTO metricas_peticiones (hora, grupo, peticiones, errores, rechazadas, lentas, ms_total, ms_max)
       VALUES (?, ?, 1, ?, ?, ?, ?, ?)
     ON CONFLICT (hora, grupo) DO UPDATE SET peticiones = peticiones + 1, errores = errores + excluded.errores,
       rechazadas = rechazadas + excluded.rechazadas, lentas = lentas + excluded.lentas,
       ms_total = ms_total + excluded.ms_total, ms_max = MAX(ms_max, excluded.ms_max)`,
  )
    .bind(
      horaDe(new Date(inicio)),
      grupo,
      estado >= 500 ? 1 : 0,
      estado >= 400 && estado < 500 ? 1 : 0,
      ms > MS_LENTA ? 1 : 0,
      ms,
      ms,
    )
    .run()
    .catch((err: unknown) => console.error('No se pudo apuntar la métrica', err));
  try {
    c.executionCtx.waitUntil(escribir);
  } catch {
    await escribir;
  }
};

/** Los umbrales en vigor: los que trae el programa, con lo que se haya cambiado. */
async function umbrales(db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT x.metrica, x.aviso, x.critico, x.activo, x.responsable_id, u.nombre AS responsable
         FROM umbrales_observabilidad x LEFT JOIN usuarios u ON u.id = x.responsable_id`,
    )
    .all<{
      metrica: string;
      aviso: number;
      critico: number;
      activo: number;
      responsable_id: number | null;
      responsable: string | null;
    }>();
  const cambiados = new Map(results.map((r) => [r.metrica, r]));
  return NOMBRES_METRICAS.map((m) => {
    const d = METRICAS[m];
    const r = cambiados.get(m);
    return {
      metrica: m,
      sentido: d.sentido as Sentido,
      aviso: r?.aviso ?? d.aviso,
      critico: r?.critico ?? d.critico,
      activo: r ? Boolean(r.activo) : true,
      responsable_id: r?.responsable_id ?? null,
      responsable: r?.responsable ?? null,
    };
  });
}

const tramos = (db: D1Database, desde: Date) =>
  db
    .prepare('SELECT peticiones, errores, lentas, ms_total FROM metricas_peticiones WHERE hora >= ?')
    .bind(horaDe(desde))
    .all<Tramo>()
    .then((r) => r.results);

const horasDesde = (selloSqlite: string, ahora: Date) =>
  Math.round(((ahora.getTime() - Date.parse(`${selloSqlite.replace(' ', 'T')}Z`)) / HORA_MS) * 10) / 10;

/** El valor de cada métrica ahora. null: no hay datos con los que medirla. */
export async function medirTodo(db: D1Database, ahora: Date): Promise<Record<Metrica, number | null>> {
  const hace24 = new Date(ahora.getTime() - 24 * HORA_MS);
  const [hora, dia, tamano, tareas, integraciones, copias, credencial] = await Promise.all([
    tramos(db, new Date(ahora.getTime() - HORA_MS)).then(resumir),
    tramos(db, hace24).then(resumir),
    db
      .prepare('SELECT 1')
      .run()
      .then((r) => (r.meta as { size_after?: number }).size_after ?? null),
    db
      .prepare("SELECT COUNT(*) AS n FROM tareas_ejecuciones WHERE estado = 'error' AND inicio >= ?")
      .bind(sello(hace24))
      .first<number>('n'),
    db
      .prepare("SELECT COUNT(*) AS n FROM integracion_eventos WHERE estado = 'error' AND ultimo_intento >= ?")
      .bind(sello(hace24))
      .first<number>('n'),
    db
      .prepare(
        `SELECT MAX(CASE WHEN resultado = 'bien' THEN creado END) AS buena, MIN(creado) AS primera
           FROM copias_registro WHERE operacion = 'crear' AND entorno = 'produccion'`,
      )
      .first<{ buena: string | null; primera: string | null }>(),
    db
      .prepare(
        `SELECT MIN(c.creado) AS creado FROM credenciales_tecnicas c JOIN usuarios u ON u.id = c.usuario_id
          WHERE c.revocada IS NULL AND u.tecnica = 1 AND u.estado_cuenta = 'activa'`,
      )
      .first<string | null>('creado'),
  ]);
  const desdeCopia = copias?.buena ?? copias?.primera ?? null;
  return {
    disponibilidad: dia.disponibilidad,
    errores: hora.errores,
    latencia: hora.latencia,
    lentas: hora.lentas,
    base_datos: tamano === null ? null : Math.round(tamano / 100_000) / 10,
    tareas: tareas ?? 0,
    integraciones: integraciones ?? 0,
    copias: desdeCopia ? horasDesde(desdeCopia, ahora) : null,
    credenciales: credencial ? Math.floor(horasDesde(credencial, ahora) / 24) : null,
  };
}

observabilidad.get('/', async (c) => {
  const u = c.get('user');
  if (!vigila(u)) fail(403, 'La observabilidad es de quien atiende la instalación');
  const db = c.env.DB;
  const ahora = new Date();
  const [valores, en_vigor, horas, grupos, alertas] = await Promise.all([
    medirTodo(db, ahora),
    umbrales(db),
    db
      .prepare(
        `SELECT hora, SUM(peticiones) AS peticiones, SUM(errores) AS errores, SUM(rechazadas) AS rechazadas,
                SUM(lentas) AS lentas, CAST(ROUND(1.0 * SUM(ms_total) / SUM(peticiones)) AS INTEGER) AS latencia
           FROM metricas_peticiones WHERE hora >= ? GROUP BY hora ORDER BY hora`,
      )
      .bind(horaDe(new Date(ahora.getTime() - 24 * HORA_MS)))
      .all<OpResponse<'getObservabilidad'>['horas'][number]>(),
    db
      .prepare(
        `SELECT grupo, SUM(peticiones) AS peticiones, SUM(errores) AS errores, SUM(rechazadas) AS rechazadas,
                CAST(ROUND(1.0 * SUM(ms_total) / SUM(peticiones)) AS INTEGER) AS latencia, MAX(ms_max) AS ms_max
           FROM metricas_peticiones WHERE hora >= ? GROUP BY grupo ORDER BY SUM(errores) DESC, SUM(peticiones) DESC LIMIT 40`,
      )
      .bind(horaDe(new Date(ahora.getTime() - 24 * HORA_MS)))
      .all<OpResponse<'getObservabilidad'>['grupos'][number]>(),
    db
      .prepare(
        'SELECT id, metrica, nivel, valor, umbral, texto, avisados, creada FROM alertas_observabilidad ORDER BY id DESC LIMIT 50',
      )
      .all<OpResponse<'getObservabilidad'>['alertas'][number]>(),
  ]);
  return reply<'getObservabilidad'>(c, {
    metricas: en_vigor.map((x) => {
      const d = METRICAS[x.metrica];
      const valor = valores[x.metrica];
      return {
        ...x,
        nombre: d.nombre,
        unidad: d.unidad,
        explicacion: d.explicacion,
        valor,
        nivel: x.activo ? nivel(valor, x) : nivel(valor, x) === 'sin_datos' ? 'sin_datos' : 'bien',
      };
    }),
    horas: horas.results,
    grupos: grupos.results,
    alertas: alertas.results,
    puede_ajustar: ajusta(u),
  });
});

observabilidad.post('/umbrales/:metrica', async (c) => {
  const u = c.get('user');
  if (!ajusta(u)) fail(403, 'Los umbrales los cambia quien administra la instalación');
  const m = c.req.param('metrica');
  if (!esMetrica(m)) fail(404, 'No existe esa métrica');
  const b = await readOpBody<'postObservabilidadUmbralesByMetrica'>(c);
  const aviso = Number(b.aviso);
  const critico = Number(b.critico);
  comprobarUmbrales(m, aviso, critico);
  const responsable = optionalId(b.responsable_id, 'Responsable');
  if (responsable !== null) {
    const ok = await c.env.DB.prepare(
      "SELECT 1 FROM usuarios WHERE id = ? AND tecnica = 0 AND estado_cuenta = 'activa'",
    )
      .bind(responsable)
      .first();
    if (!ok) fail(400, 'El responsable tiene que ser una persona con la cuenta activa');
  }
  const activo = flag(b.activo, true);
  const antes = (await umbrales(c.env.DB)).find((x) => x.metrica === m)!;
  const db = c.env.DB;
  await db.batch([
    db
      .prepare(
        `INSERT INTO umbrales_observabilidad (metrica, aviso, critico, activo, responsable_id, cambiado, cambiado_por)
           VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (metrica) DO UPDATE SET aviso = excluded.aviso, critico = excluded.critico, activo = excluded.activo,
           responsable_id = excluded.responsable_id, cambiado = excluded.cambiado, cambiado_por = excluded.cambiado_por`,
      )
      .bind(m, aviso, critico, activo, responsable, nowStamp(), u.id),
    auditar(c, {
      accion: 'observabilidad.umbral',
      modulo: 'observabilidad',
      objeto: `metrica:${m}`,
      organizacion_id: ORGANIZACION_CENTRAL,
      detalle: `${METRICAS[m].nombre}: aviso ${antes.aviso} → ${aviso}, crítico ${antes.critico} → ${critico}${activo ? '' : ', sin alertas'}`,
    }),
  ]);
  return reply<'postObservabilidadUmbralesByMetrica'>(c, { metrica: m, aviso, critico, activo: Boolean(activo) });
});

/** Las sentencias que avisan de una alerta: al responsable de la métrica o a quien gestiona los ajustes centrales. */
const avisar = (db: D1Database, responsable: number | null, texto: string, clave: string) =>
  sentenciasNotificar(db, {
    tipo: 'alarma',
    texto,
    enlace: '/observabilidad',
    clave,
    ...(responsable ? { para: [responsable] } : { para: 'ajustes.gestionar', organizacion: ORGANIZACION_CENTRAL }),
  });

observabilidad.post('/prueba', async (c) => {
  const u = c.get('user');
  if (!ajusta(u)) fail(403, 'Las alertas de prueba las manda quien administra la instalación');
  const b = await readOpBody<'postObservabilidadPrueba'>(c);
  const m = b.metrica ?? 'disponibilidad';
  if (!esMetrica(m)) fail(400, 'No existe esa métrica');
  const responsable = (await umbrales(c.env.DB)).find((x) => x.metrica === m)!.responsable_id;
  const ahora = nowStamp();
  const texto = `Alerta de prueba de «${METRICAS[m].nombre}»: si la ves, las alertas de verdad te llegarán. No hay que hacer nada.`;
  const db = c.env.DB;
  const r = await db.batch(avisar(db, responsable, texto, `observabilidad:prueba:${crypto.randomUUID()}`));
  const avisados = r.reduce((n, x) => n + Number(x.meta.changes ?? 0), 0);
  await db.batch([
    db
      .prepare(
        "INSERT INTO alertas_observabilidad (metrica, nivel, texto, avisados, creada, pedida_por) VALUES (?, 'prueba', ?, ?, ?, ?)",
      )
      .bind(m, texto, avisados, ahora, u.id),
    auditar(c, {
      accion: 'observabilidad.prueba',
      modulo: 'observabilidad',
      objeto: `metrica:${m}`,
      organizacion_id: ORGANIZACION_CENTRAL,
      detalle: `Alerta de prueba a ${avisados} ${avisados === 1 ? 'persona' : 'personas'}`,
    }),
  ]);
  return reply<'postObservabilidadPrueba'>(c, { avisados });
});

/**
 * Tarea programada: mide, avisa una vez por hora de cada métrica que pasa de su umbral y borra las métricas de las
 * peticiones de hace más de 30 días.
 */
export async function revisarObservabilidad(db: D1Database, ahora: Date): Promise<number> {
  const [valores, en_vigor] = await Promise.all([medirTodo(db, ahora), umbrales(db)]);
  let alertas = 0;
  for (const x of en_vigor) {
    if (!x.activo) continue;
    const valor = valores[x.metrica];
    const n = nivel(valor, x);
    if (n !== 'aviso' && n !== 'critico') continue;
    const clave = `observabilidad:${x.metrica}:${n}:${horaDe(ahora)}`;
    const ya = await db.prepare('SELECT 1 FROM alertas_observabilidad WHERE clave = ?').bind(clave).first();
    if (ya) continue;
    const umbral = n === 'critico' ? x.critico : x.aviso;
    const texto = textoAlerta(x.metrica, n, valor!, umbral);
    const r = await db.batch(avisar(db, x.responsable_id, texto, clave));
    const avisados = r.reduce((s, y) => s + Number(y.meta.changes ?? 0), 0);
    await db
      .prepare(
        `INSERT OR IGNORE INTO alertas_observabilidad (metrica, nivel, valor, umbral, texto, avisados, creada, clave)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(x.metrica, n, valor, umbral, texto, avisados, sello(ahora), clave)
      .run();
    alertas += 1;
  }
  await db
    .prepare('DELETE FROM metricas_peticiones WHERE hora < ?')
    .bind(horaDe(new Date(ahora.getTime() - DIAS_METRICAS * 24 * HORA_MS)))
    .run();
  return alertas;
}
