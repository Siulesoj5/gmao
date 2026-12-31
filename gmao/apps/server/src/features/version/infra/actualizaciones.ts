import { Hono } from 'hono';
import type { AppEnv, Env } from '../../../env.ts';
import { orgDe, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { flag, nowStamp, oneOf, optionalText, param, text } from '../../../shared/http.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { calendarioDe } from '../../calendario/infra/http.ts';
import { atiende } from '../../expedientes/infra/http.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { ajusta } from '../../observabilidad/infra/http.ts';
import { ORGANIZACION_CENTRAL } from '../../usuarios/domain/roles.ts';
import {
  cabe,
  comprobarAnuncio,
  dentro,
  HORAS_DE_AVISO,
  localAUtc,
  relojDe,
  type Ventana,
  ventana,
} from '../domain/actualizaciones.ts';
import { compararVersiones, TIPOS_CAMBIO, type TipoCambio, VERSION_PLATAFORMA } from '../domain/version.ts';

/**
 * Actualizaciones anunciadas (ADR 0069): la ventana que prefiere cada organización, dentro del límite que pone la
 * central; los anuncios de quien administra la instalación, con aviso a las organizaciones; y el historial de las
 * versiones que el programa ha visto en marcha, que es lo que da una actualización por hecha. Se monta en
 * /api/actualizaciones.
 */
export const actualizaciones = new Hono<AppEnv>();

const HORA_MS = 3_600_000;
const ve = (u: SessionUser) => !u.tecnica && (tiene(u, 'usuarios.gestionar') || ajusta(u) || atiende(u));

/** La zona horaria de la instalación: la del calendario de la central. */
const zonaDe = async (db: D1Database) => (await calendarioDe(db, ORGANIZACION_CENTRAL))?.zona ?? 'Europe/Madrid';

async function ventanaDe(db: D1Database, org: number): Promise<Ventana | null> {
  const f = await db
    .prepare('SELECT dias, desde, hasta FROM ventanas_actualizacion WHERE organizacion_id = ?')
    .bind(org)
    .first<{ dias: string; desde: string; hasta: string }>();
  return f ? { dias: f.dias.split(',').map(Number), desde: f.desde, hasta: f.hasta } : null;
}

/** Las organizaciones reales en uso, con su ventana si la tienen. */
async function organizaciones(db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT o.id, o.nombre, v.dias, v.desde, v.hasta FROM organizaciones o
         LEFT JOIN ventanas_actualizacion v ON v.organizacion_id = o.id
        WHERE o.entorno = 'produccion' AND o.estado NOT IN ('baja', 'archivada', 'eliminada') ORDER BY o.id`,
    )
    .all<{ id: number; nombre: string; dias: string | null; desde: string | null; hasta: string | null }>();
  return results.map((r) => ({
    id: r.id,
    nombre: r.nombre,
    ventana: r.dias ? { dias: r.dias.split(',').map(Number), desde: r.desde!, hasta: r.hasta! } : null,
  }));
}

/** Avisa a quien administra las personas de cada organización. */
const avisarOrganizaciones = (db: D1Database, orgs: readonly number[], texto: (org: number) => string, clave: string) =>
  orgs.flatMap((org) =>
    sentenciasNotificar(db, {
      tipo: 'actualizacion',
      texto: texto(org),
      enlace: '/version',
      para: 'usuarios.gestionar',
      organizacion: org,
      clave: `${clave}:${org}`,
    }),
  );

actualizaciones.get('/', async (c) => {
  const u = c.get('user');
  if (!ve(u)) fail(403, 'Las actualizaciones las ve quien administra una organización');
  const db = c.env.DB;
  const [zona, limite, mia, historial, anuncios] = await Promise.all([
    zonaDe(db),
    ventanaDe(db, ORGANIZACION_CENTRAL),
    orgDe(u) ? ventanaDe(db, orgDe(u)) : Promise.resolve(null),
    db
      .prepare('SELECT version, despliegue, vista FROM versiones_instaladas ORDER BY vista DESC LIMIT 50')
      .all<OpResponse<'getActualizaciones'>['historial'][number]>(),
    db
      .prepare(
        `SELECT id, version, tipo, resumen, previsto, prevalidacion, emergencia, motivo_emergencia, estado, instalada,
                motivo_cancelacion, creada FROM actualizaciones ORDER BY id DESC LIMIT 50`,
      )
      .all<
        Omit<OpResponse<'getActualizaciones'>['anuncios'][number], 'emergencia' | 'en_mi_ventana'> & {
          emergencia: number;
        }
      >(),
  ]);
  return reply<'getActualizaciones'>(c, {
    zona,
    instalada: VERSION_PLATAFORMA,
    historial: historial.results,
    anuncios: anuncios.results.map((a) => ({
      ...a,
      emergencia: Boolean(a.emergencia),
      en_mi_ventana: mia ? dentro(mia, zona, new Date(`${a.previsto.replace(' ', 'T')}Z`)) : null,
    })),
    limite,
    ventana: mia,
    ventana_cabe: mia ? cabe(mia, limite) : true,
    puede_anunciar: ajusta(u),
    puede_cambiar_ventana: orgDe(u) === ORGANIZACION_CENTRAL ? ajusta(u) : tiene(u, 'usuarios.gestionar') && !u.tecnica,
  });
});

actualizaciones.post('/ventana', async (c) => {
  const u = c.get('user');
  const org = orgDe(u);
  const esLimite = org === ORGANIZACION_CENTRAL;
  if (u.tecnica || u.soporte || !(esLimite ? ajusta(u) : tiene(u, 'usuarios.gestionar')))
    fail(403, 'La ventana la cambia quien administra la organización');
  const b = await readOpBody<'postActualizacionesVentana'>(c);
  const v = ventana(b.dias, b.desde, b.hasta);
  const db = c.env.DB;
  if (!esLimite && !cabe(v, await ventanaDe(db, ORGANIZACION_CENTRAL)))
    fail(400, 'La ventana tiene que caber en la de la instalación');
  await db.batch([
    db
      .prepare(
        `INSERT INTO ventanas_actualizacion (organizacion_id, dias, desde, hasta, cambiada, cambiada_por) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (organizacion_id) DO UPDATE SET dias = excluded.dias, desde = excluded.desde, hasta = excluded.hasta,
           cambiada = excluded.cambiada, cambiada_por = excluded.cambiada_por`,
      )
      .bind(org, v.dias.join(','), v.desde, v.hasta, nowStamp(), u.id),
    auditar(c, {
      accion: 'actualizacion.ventana',
      modulo: 'version',
      detalle: `${esLimite ? 'Límite de la instalación' : 'Ventana'}: días ${v.dias.join(', ')}, de ${v.desde} a ${v.hasta}`,
    }),
  ]);
  return reply<'postActualizacionesVentana'>(c, v);
});

actualizaciones.post('/', async (c) => {
  const u = c.get('user');
  if (!ajusta(u)) fail(403, 'Las actualizaciones las anuncia quien administra la instalación');
  const b = await readOpBody<'postActualizaciones'>(c);
  const version = text(b.version, 'la versión', 40);
  let posterior: number;
  try {
    posterior = compararVersiones(version, VERSION_PLATAFORMA);
  } catch {
    fail(400, 'La versión va como 1.2.3');
  }
  if (posterior <= 0) fail(409, `La versión instalada ya es la ${VERSION_PLATAFORMA}`);
  const tipo = oneOf(b.tipo, TIPOS_CAMBIO, 'Tipo') as TipoCambio;
  const emergencia = flag(b.emergencia, false) === 1;
  const db = c.env.DB;
  const zona = await zonaDe(db);
  const ahora = new Date();
  const previsto = emergencia && !b.previsto ? ahora : localAUtc(zona, text(b.previsto, 'cuándo se instala', 16));
  const motivo = optionalText(b.motivo_emergencia, 1000);
  const prevalidacion = optionalText(b.prevalidacion, 1000);
  comprobarAnuncio({
    tipo,
    emergencia,
    motivo_emergencia: motivo,
    prevalidacion,
    previsto,
    ahora,
    limite: await ventanaDe(db, ORGANIZACION_CENTRAL),
    zona,
  });
  const resumen = text(b.resumen, 'qué trae', 500);
  if (
    await db.prepare("SELECT 1 FROM actualizaciones WHERE version = ? AND estado <> 'cancelada'").bind(version).first()
  )
    fail(409, `Ya hay una actualización a la ${version} anunciada`);
  const orgs = await organizaciones(db);
  const fuera = orgs.filter((o) => o.ventana && !dentro(o.ventana, zona, previsto));
  const cuando = relojDe(zona, previsto).texto;
  const [ins] = await db.batch([
    db
      .prepare(
        `INSERT INTO actualizaciones (version, tipo, resumen, previsto, prevalidacion, emergencia, motivo_emergencia, creada,
           creada_por) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      )
      .bind(
        version,
        tipo,
        resumen,
        nowStamp(previsto),
        prevalidacion,
        emergencia ? 1 : 0,
        motivo,
        nowStamp(ahora),
        u.id,
      ),
    auditar(c, {
      accion: emergencia ? 'actualizacion.emergencia' : 'actualizacion.anuncio',
      modulo: 'version',
      organizacion_id: ORGANIZACION_CENTRAL,
      detalle: `${version} (${tipo}) el ${cuando}`,
      motivo,
    }),
  ]);
  const id = (ins!.results[0] as { id: number }).id;
  const fueraIds = new Set(fuera.map((o) => o.id));
  await db.batch(
    avisarOrganizaciones(
      db,
      orgs.map((o) => o.id),
      (org) =>
        `${emergencia ? 'Actualización urgente' : 'Actualización'} a la versión ${version} el ${cuando}: ${resumen}` +
        (fueraIds.has(org)
          ? ' (fuera de vuestra ventana: no se puede instalar a unas organizaciones y a otras no)'
          : ''),
      `actualizacion:${id}:anuncio`,
    ),
  );
  return reply<'postActualizaciones'>(
    c,
    { id, fuera_de_ventana: fuera.map((o) => ({ id: o.id, nombre: o.nombre })) },
    201,
  );
});

actualizaciones.post('/:id/cancelar', async (c) => {
  const u = c.get('user');
  if (!ajusta(u)) fail(403, 'Las actualizaciones las cancela quien administra la instalación');
  const id = param(c);
  const b = await readOpBody<'postActualizacionesByIdCancelar'>(c);
  const motivo = text(b.motivo, 'el motivo', 1000);
  const db = c.env.DB;
  const a = await db
    .prepare('SELECT version, estado FROM actualizaciones WHERE id = ?')
    .bind(id)
    .first<{ version: string; estado: string }>();
  if (!a) fail(404, 'No existe esa actualización');
  if (a.estado !== 'anunciada') fail(409, 'Solo se cancela una actualización anunciada que no se ha instalado');
  const orgs = (await organizaciones(db)).map((o) => o.id);
  await db.batch([
    db.prepare("UPDATE actualizaciones SET estado = 'cancelada', motivo_cancelacion = ? WHERE id = ?").bind(motivo, id),
    auditar(c, {
      accion: 'actualizacion.cancelar',
      modulo: 'version',
      organizacion_id: ORGANIZACION_CENTRAL,
      detalle: a.version,
      motivo,
    }),
    ...avisarOrganizaciones(
      db,
      orgs,
      () => `Se cancela la actualización a la versión ${a.version}: ${motivo}`,
      `actualizacion:${id}:cancelada`,
    ),
  ]);
  return reply<'postActualizacionesByIdCancelar'>(c, { id, estado: 'cancelada' });
});

/**
 * Tarea programada: apunta la versión que está en marcha (con el despliegue de Cloudflare) y, si es nueva, da por
 * instaladas las actualizaciones anunciadas hasta ella y lo avisa. También avisa a la central de las que se pasan de
 * su fecha más de un día sin instalarse.
 */
export async function revisarVersion(env: Pick<Env, 'DB' | 'CF_VERSION_METADATA'>, ahora: Date): Promise<number> {
  const db = env.DB;
  const sello = nowStamp(ahora);
  const nueva = await db
    .prepare('INSERT OR IGNORE INTO versiones_instaladas (version, despliegue, vista) VALUES (?, ?, ?)')
    .bind(VERSION_PLATAFORMA, env.CF_VERSION_METADATA?.id ?? 'sin identificador', sello)
    .run();
  const { results } = await db
    .prepare("SELECT id, version, previsto FROM actualizaciones WHERE estado = 'anunciada'")
    .all<{ id: number; version: string; previsto: string }>();
  const instaladas = results.filter((a) => {
    try {
      return compararVersiones(a.version, VERSION_PLATAFORMA) <= 0;
    } catch {
      return false;
    }
  });
  const orgs = (await organizaciones(db)).map((o) => o.id);
  const lote = instaladas.flatMap((a) => [
    db.prepare("UPDATE actualizaciones SET estado = 'instalada', instalada = ? WHERE id = ?").bind(sello, a.id),
    ...avisarOrganizaciones(
      db,
      orgs,
      () => `Ya está instalada la versión ${VERSION_PLATAFORMA}`,
      `actualizacion:${a.id}:instalada`,
    ),
  ]);
  const retrasadas = results.filter(
    (a) =>
      !instaladas.includes(a) &&
      ahora.getTime() - Date.parse(`${a.previsto.replace(' ', 'T')}Z`) > HORAS_DE_AVISO * HORA_MS,
  );
  for (const a of retrasadas)
    lote.push(
      ...sentenciasNotificar(db, {
        tipo: 'actualizacion',
        texto: `La actualización a la versión ${a.version} tenía que estar instalada hace más de un día y no lo está`,
        enlace: '/version',
        para: 'ajustes.gestionar',
        organizacion: ORGANIZACION_CENTRAL,
        clave: `actualizacion:${a.id}:retrasada`,
      }),
    );
  if (lote.length) await db.batch(lote);
  return Number(nueva.meta.changes ?? 0) + instaladas.length;
}
