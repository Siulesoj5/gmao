import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { flag, nowStamp, oneOf, optionalDate, optionalId, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { ajustesDe } from '../../organizaciones/infra/ajustes.ts';
import {
  APARTADOS,
  type EstadoInforme,
  type Paso,
  PASOS,
  pasar,
  PERIODOS,
  periodoDe,
  ultimoAcabado,
} from '../domain/informe.ts';
import type { Apartado } from './apartados.ts';
import { type Plantilla, prepararInforme } from './preparar.ts';

/** Informes con plantilla, comentarios y visto bueno (ADR 0123). Se monta en /api/informes. */
export const informes = new Hono<AppEnv>();
informes.use('*', conPermiso('indicadores.ver'));
// Son cifras de toda la organización.
informes.use('*', async (c, next) => {
  if (c.get('user').activos) fail(403, 'Los informes son de todas las máquinas, y tú solo ves algunas');
  await next();
});

const hoy = () => nowStamp().slice(0, 10);

async function plantilla(c: Context<AppEnv>, id: number): Promise<Plantilla & { activa: 0 | 1 }> {
  const p = await c.env.DB.prepare('SELECT * FROM informe_plantillas WHERE id = ? AND organizacion_id = ?')
    .bind(id, orgDe(c.get('user')))
    .first<Plantilla & { activa: 0 | 1 }>();
  return p ?? fail(404, 'Esa plantilla no existe');
}

interface Fila {
  id: number;
  plantilla_id: number;
  nombre: string;
  desde: string;
  hasta: string;
  revision: number;
  estado: EstadoInforme;
  conclusiones: string;
  apartados: string;
  creado_por: number | null;
}
async function informe(c: Context<AppEnv>): Promise<Fila> {
  const i = await c.env.DB.prepare('SELECT * FROM informes WHERE id = ? AND organizacion_id = ?')
    .bind(param(c), orgDe(c.get('user')))
    .first<Fila>();
  return i ?? fail(404, 'Ese informe no existe');
}

informes.get('/', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  type R = OpResponse<'getInformes'>;
  type P = Omit<R['plantillas'][number], 'apartados' | 'sola' | 'activa' | 'destinatarios'> & {
    apartados: string;
    destinatarios: string;
    sola: 0 | 1;
    activa: 0 | 1;
  };
  const gestiona = tiene(u, 'ordenes.planificar');
  const [plantillas, lista] = await Promise.all([
    db
      .prepare(
        `SELECT p.id, p.nombre, p.periodo, p.apartados, p.introduccion, p.sola, p.activa, p.version,
           (SELECT json_group_array(d.usuario_id) FROM informe_destinatarios d WHERE d.plantilla_id = p.id) AS destinatarios
         FROM informe_plantillas p WHERE p.organizacion_id = ? ORDER BY p.activa DESC, p.nombre`,
      )
      .bind(orgDe(u))
      .all<P>(),
    db
      .prepare(
        `SELECT i.id, i.plantilla_id, i.nombre, i.desde, i.hasta, i.revision, i.estado, i.creado
         FROM informes i WHERE i.organizacion_id = ? AND (? = 1 OR i.estado = 'aprobado')
         ORDER BY i.hasta DESC, i.id DESC LIMIT 200`,
      )
      .bind(orgDe(u), gestiona ? 1 : 0)
      .all<R['informes'][number]>(),
  ]);
  return reply<'getInformes'>(c, {
    plantillas: plantillas.results.map((p) => ({
      ...p,
      ...{ apartados: JSON.parse(p.apartados) as string[], destinatarios: JSON.parse(p.destinatarios) as number[] },
      ...{ sola: p.sola === 1, activa: p.activa === 1 },
    })),
    informes: lista.results,
    apartados: Object.entries(APARTADOS).map(([clave, a]) => ({ clave, nombre: a.nombre })),
    puede_gestionar: gestiona,
  });
});

/** Lo que se escribe en una plantilla, comprobado. */
async function leerPlantilla(c: Context<AppEnv>, b: Record<string, unknown>) {
  const apartados = Array.isArray(b['apartados']) ? [...new Set(b['apartados'].map(String))] : [];
  if (!apartados.length) fail(400, 'Elige al menos un apartado');
  if (apartados.some((a) => !(a in APARTADOS))) fail(400, 'Ese apartado no existe');
  const para = Array.isArray(b['destinatarios']) ? [...new Set(b['destinatarios'].map(Number))] : [];
  if (para.length > 50 || para.some((x) => !Number.isInteger(x))) fail(400, 'Destinatarios no válidos');
  if (para.length) {
    const r = await c.env.DB.prepare(
      `SELECT COUNT(DISTINCT r.usuario_id) AS n FROM relaciones r JOIN usuarios u ON u.id = r.usuario_id
       WHERE r.organizacion_id = ? AND r.estado = 'activa' AND u.activo = 1
         AND r.usuario_id IN (SELECT value FROM json_each(?))`,
    )
      .bind(orgDe(c.get('user')), JSON.stringify(para))
      .first<{ n: number }>();
    if (r?.n !== para.length) fail(400, 'Alguna de esas personas no está en la organización');
  }
  return {
    nombre: text(b['nombre'], 'el nombre', 120),
    periodo: oneOf(b['periodo'], PERIODOS, 'Cada cuánto'),
    apartados: JSON.stringify(apartados),
    introduccion: optionalText(b['introduccion'], 2000),
    sola: flag(b['sola'], false) ? 1 : 0,
    destinatarios: JSON.stringify(para),
  };
}
const repetida = async (c: Context<AppEnv>, nombre: string, salvo: number): Promise<void> => {
  const ya = await c.env.DB.prepare(
    'SELECT 1 FROM informe_plantillas WHERE organizacion_id = ? AND nombre = ? COLLATE NOCASE AND id <> ?',
  )
    .bind(orgDe(c.get('user')), nombre, salvo)
    .first();
  if (ya) fail(409, 'Ya hay una plantilla con ese nombre');
};

informes.post('/plantillas', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const p = await leerPlantilla(c, await readOpBody<'postInformesPlantillas'>(c));
  await repetida(c, p.nombre, 0);
  const [r] = await db.batch<{ id: number }>([
    db
      .prepare(
        `INSERT INTO informe_plantillas (organizacion_id, nombre, periodo, apartados, introduccion, sola, sola_desde, creado_por)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      )
      .bind(orgDe(u), p.nombre, p.periodo, p.apartados, p.introduccion, p.sola, p.sola ? hoy() : null, u.id),
    db
      .prepare(
        `INSERT INTO informe_destinatarios (plantilla_id, usuario_id)
         SELECT (SELECT MAX(id) FROM informe_plantillas), value FROM json_each(?)`,
      )
      .bind(p.destinatarios),
    auditar(c, { accion: 'informes.plantilla', modulo: 'indicadores', detalle: `Nueva: ${p.nombre}` }),
  ]);
  return reply<'postInformesPlantillas'>(c, { id: r!.results[0]!.id }, 201);
});

informes.put('/plantillas/:id', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const antes = await plantilla(c, param(c));
  const b = await readOpBody<'putInformesPlantillasById'>(c);
  const p = await leerPlantilla(c, b);
  await repetida(c, p.nombre, antes.id);
  await db.batch([
    exigir(db, '(SELECT version FROM informe_plantillas WHERE id = ?) = ?', antes.id, antes.version),
    db
      .prepare(
        `UPDATE informe_plantillas SET nombre = ?, periodo = ?, apartados = ?, introduccion = ?,
           sola_desde = CASE WHEN ?5 = 1 AND sola = 0 THEN ?6 ELSE sola_desde END, sola = ?5, activa = ?7,
           version = version + 1 WHERE id = ?8`,
      )
      .bind(p.nombre, p.periodo, p.apartados, p.introduccion, p.sola, hoy(), flag(b.activa, true) ? 1 : 0, antes.id),
    db.prepare('DELETE FROM informe_destinatarios WHERE plantilla_id = ?').bind(antes.id),
    db
      .prepare('INSERT INTO informe_destinatarios (plantilla_id, usuario_id) SELECT ?, value FROM json_each(?)')
      .bind(antes.id, p.destinatarios),
    auditar(c, {
      ...{ accion: 'informes.plantilla', modulo: 'indicadores', objeto: `informe_plantilla:${antes.id}` },
      detalle: `Cambiada: ${p.nombre}`,
    }),
  ]);
  return reply<'putInformesPlantillasById'>(c, { ok: true });
});

/** Prepara el informe del periodo en el que cae ese día o, sin día, del último que acabó. */
informes.post('/', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const b = await readOpBody<'postInformes'>(c);
  const p = await plantilla(c, optionalId(b.plantilla_id, 'Plantilla') ?? fail(400, 'Elige la plantilla'));
  if (!p.activa) fail(409, 'Esa plantilla ya no se usa');
  const dia = optionalDate(b.dia, 'Día');
  const dias = dia ? periodoDe(p.periodo, dia) : ultimoAcabado(p.periodo, hoy());
  if (dias.hasta >= hoy()) fail(409, 'Ese periodo no ha acabado todavía');
  const id = await prepararInforme(c.env.DB, p, dias, { usuario: c.get('user').id });
  if (id === null) fail(409, 'Ese informe ya está preparado. Si algo ha cambiado, rectifícalo');
  return reply<'postInformes'>(c, { id }, 201);
});

informes.get('/:id', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const i = await informe(c);
  const gestiona = tiene(u, 'ordenes.planificar');
  if (!gestiona && !['aprobado', 'sustituido'].includes(i.estado)) fail(404, 'Ese informe no existe');
  type R = OpResponse<'getInformesById'>;
  const [ficha, comentarios, revisiones] = await Promise.all([
    db
      .prepare(
        `SELECT i.id, i.nombre, i.desde, i.hasta, i.revision, i.motivo, i.estado, i.introduccion, i.conclusiones,
           i.plantilla_version, i.creado, p.nombre AS prepara, i.aprobado, q.nombre AS aprueba, g.nombre AS organizacion
         FROM informes i JOIN organizaciones g ON g.id = i.organizacion_id LEFT JOIN usuarios p ON p.id = i.creado_por
         LEFT JOIN usuarios q ON q.id = i.aprobado_por WHERE i.id = ?`,
      )
      .bind(i.id)
      .first<R['informe']>(),
    db
      .prepare(
        `SELECT x.id, x.apartado, x.texto, u.nombre AS usuario, x.creado FROM informe_comentarios x
         LEFT JOIN usuarios u ON u.id = x.usuario_id WHERE x.informe_id = ? ORDER BY x.id`,
      )
      .bind(i.id)
      .all<R['comentarios'][number]>(),
    db
      .prepare(
        `SELECT id, revision, estado, motivo FROM informes WHERE plantilla_id = ? AND desde = ?
           AND (? = 1 OR estado IN ('aprobado', 'sustituido')) ORDER BY revision`,
      )
      .bind(i.plantilla_id, i.desde, gestiona ? 1 : 0)
      .all<R['revisiones'][number]>(),
  ]);
  const todos = JSON.parse(i.apartados) as Apartado[];
  // Cada apartado se enseña a quien puede ver eso mismo en su sitio, también en un informe aprobado.
  const visibles = todos.filter((a) => a.clave in APARTADOS && tiene(u, APARTADOS[a.clave]!.permiso));
  const claves = new Set(visibles.map((a) => a.clave));
  return reply<'getInformesById'>(c, {
    informe: ficha!,
    apartados: visibles,
    ocultos: todos.length - visibles.length,
    comentarios: comentarios.results.filter((x) => claves.has(x.apartado)),
    revisiones: revisiones.results,
    puede_gestionar: gestiona,
  });
});

/** Las conclusiones las escribe una persona, y solo mientras es un borrador. */
informes.put('/:id', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const i = await informe(c);
  if (i.estado !== 'borrador') fail(409, 'Solo se cambia mientras es un borrador');
  const conclusiones = optionalText((await readOpBody<'putInformesById'>(c)).conclusiones, 5000);
  await db.batch([
    exigir(db, "(SELECT estado FROM informes WHERE id = ?) = 'borrador'", i.id),
    db.prepare('UPDATE informes SET conclusiones = ? WHERE id = ?').bind(conclusiones, i.id),
  ]);
  return reply<'putInformesById'>(c, { ok: true });
});

informes.post('/:id/comentarios', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const i = await informe(c);
  if (!['borrador', 'revision'].includes(i.estado)) fail(409, 'El informe ya está aprobado');
  const b = await readOpBody<'postInformesByIdComentarios'>(c);
  const apartado = (JSON.parse(i.apartados) as Apartado[]).find((a) => a.clave === b.apartado);
  if (!apartado) fail(400, 'Ese apartado no está en el informe');
  await db.batch([
    exigir(db, "(SELECT estado FROM informes WHERE id = ?) IN ('borrador', 'revision')", i.id),
    db
      .prepare('INSERT INTO informe_comentarios (informe_id, apartado, texto, usuario_id) VALUES (?, ?, ?, ?)')
      .bind(i.id, apartado.clave, text(b.texto, 'el comentario', 2000), c.get('user').id),
  ]);
  return reply<'postInformesByIdComentarios'>(c, { ok: true }, 201);
});

informes.post('/:id/estado', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const i = await informe(c);
  const b = await readOpBody<'postInformesByIdEstado'>(c);
  const paso = oneOf(b.paso, Object.keys(PASOS) as Paso[], 'Paso');
  const motivo = paso === 'devolver' ? text(b.motivo, 'qué hay que cambiar', 500) : '';
  const a = pasar(i.estado, paso, {
    esAutor: i.creado_por === u.id,
    otraPersona: (await ajustesDe(db, orgDe(u))).validar_otra_persona === '1',
  });
  const aviso = { organizacion: orgDe(u), tipo: 'indicador', salvo: u.id, enlace: `/informes/${i.id}` } as const;
  const para =
    paso === 'aprobar'
      ? (
          await db
            .prepare(
              `SELECT d.usuario_id AS id FROM informe_destinatarios d JOIN relaciones r ON r.usuario_id = d.usuario_id
               WHERE d.plantilla_id = ? AND r.organizacion_id = ? AND r.estado = 'activa'
                 AND (r.hasta IS NULL OR r.hasta > datetime('now'))`,
            )
            .bind(i.plantilla_id, orgDe(u))
            .all<{ id: number }>()
        ).results.map((x) => x.id)
      : [];
  await db.batch([
    exigir(db, '(SELECT estado FROM informes WHERE id = ?) = ?', i.id, i.estado),
    db
      .prepare('UPDATE informes SET estado = ?, aprobado_por = ?, aprobado = ? WHERE id = ?')
      .bind(a, a === 'aprobado' ? u.id : null, a === 'aprobado' ? nowStamp() : null, i.id),
    ...(a === 'aprobado'
      ? [
          db
            .prepare(
              "UPDATE informes SET estado = 'sustituido' WHERE plantilla_id = ? AND desde = ? AND id <> ? AND estado = 'aprobado'",
            )
            .bind(i.plantilla_id, i.desde, i.id),
        ]
      : []),
    auditar(c, {
      ...{ accion: `informes.${paso}`, modulo: 'indicadores', objeto: `informe:${i.id}`, motivo },
      detalle: `${i.nombre}, del ${i.desde} al ${i.hasta}, revisión ${i.revision}`,
    }),
    ...(paso === 'revisar'
      ? sentenciasNotificar(db, { ...aviso, para: 'ordenes.planificar', texto: `Informe por aprobar: ${i.nombre}` })
      : paso === 'devolver' && i.creado_por
        ? sentenciasNotificar(db, {
            ...{ ...aviso, para: [i.creado_por] },
            texto: `Te han devuelto el informe «${i.nombre}»: ${motivo}`.slice(0, 300),
          })
        : sentenciasNotificar(db, { ...aviso, para, texto: `Nuevo informe: ${i.nombre}` })),
  ]);
  return reply<'postInformesByIdEstado'>(c, { ok: true });
});

/** Vuelve a calcular un informe aprobado. El de antes se conserva y se ve mientras el nuevo no esté aprobado. */
informes.post('/:id/rectificar', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const i = await informe(c);
  if (i.estado !== 'aprobado') fail(409, 'Solo se rectifica un informe aprobado');
  const motivo = text((await readOpBody<'postInformesByIdRectificar'>(c)).motivo, 'por qué se rectifica', 500);
  const ultima = await db
    .prepare('SELECT MAX(revision) AS n FROM informes WHERE plantilla_id = ? AND desde = ?')
    .bind(i.plantilla_id, i.desde)
    .first<{ n: number }>();
  if (ultima!.n !== i.revision) fail(409, 'Ya hay otra revisión en marcha');
  const p = await plantilla(c, i.plantilla_id);
  const id = await prepararInforme(
    db,
    // Los mismos apartados que llevaba, aunque la plantilla haya cambiado.
    { ...p, apartados: JSON.stringify((JSON.parse(i.apartados) as Apartado[]).map((a) => a.clave)) },
    { desde: i.desde, hasta: i.hasta },
    { usuario: c.get('user').id, revision: i.revision + 1, motivo, conclusiones: i.conclusiones },
  );
  return reply<'postInformesByIdRectificar'>(c, { id: id ?? fail(409, 'Ya hay otra revisión en marcha') }, 201);
});
