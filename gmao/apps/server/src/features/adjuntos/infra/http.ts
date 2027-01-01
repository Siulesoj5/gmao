import { Hono } from 'hono';
import type { Context } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { sha256 } from '../../../shared/crypto.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, oneOf, optionalId, optionalText, param, text } from '../../../shared/http.ts';
import { daVisto, filtroDocumentos, veTodo } from '../../documentos/infra/acceso.ts';
import { valeHoy } from '../../documentos/domain/documento.ts';
import { buscarPapel } from '../../habilitaciones/infra/consultas.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import {
  DE_CALIDAD,
  ENTIDADES,
  type Entidad,
  leerArchivo,
  nombreLimpio,
  OTRO_FORMATO,
  seEnsena,
} from '../domain/archivo.ts';
import { controlar } from '../domain/control.ts';
import { mbDe } from '../../derechos/domain/reglas.ts';
import { comprobarCuotaAlta, organizacionDeAdjunto } from '../../derechos/infra/repo.ts';

/**
 * Fotos y archivos de órdenes, máquinas, revisiones de documentos y calidad. De cada uno se guarda su huella, que se comprueba al abrirlo, y un PDF con
 * contenido que actúa por su cuenta se retiene hasta que alguien lo libera (ADR 0024). Se monta en /api/adjuntos.
 */
export const adjuntos = new Hono<AppEnv>();

/** Los archivos de una revisión no cambian desde que se envía a aprobar, ni los de un título desde que se comprueba. */
const ABIERTO: Partial<Record<Entidad, string>> = {
  revision: "EXISTS (SELECT 1 FROM documento_revisiones WHERE id = ? AND estado = 'borrador')",
  habilitacion: "EXISTS (SELECT 1 FROM usuario_habilitaciones WHERE id = ? AND estado = 'pendiente')",
};
const sigueAbierto = (db: D1Database, entidad: Entidad, id: number) =>
  ABIERTO[entidad] ? [exigir(db, ABIERTO[entidad], id)] : [];

/**
 * Lo de calidad: dónde está, quién lo ve, quién añade y quién quita cosas de otros. Cuando ya está cerrado, sus archivos
 * son la prueba de lo que se decidió, y ni se añaden ni se quitan.
 */
const CALIDAD = {
  control: {
    ver: ['ordenes.ver_todas', 'almacen.gestionar'],
    subir: ['ordenes.ejecutar', 'ordenes.planificar', 'almacen.gestionar'],
    gestiona: 'ordenes.planificar',
    desde: 'controles x LEFT JOIN ordenes o ON o.id = x.orden_id LEFT JOIN activos a ON a.id = o.activo_id',
    cerrado: "x.estado IN ('decidido', 'anulado')",
  },
  no_conformidad: {
    ver: ['ordenes.ver_todas'],
    subir: ['ordenes.avisar'],
    gestiona: 'ordenes.planificar',
    desde: 'no_conformidades x LEFT JOIN activos a ON a.id = x.activo_id',
    cerrado: "x.estado <> 'abierta'",
  },
  auditoria: {
    ver: ['ordenes.ver_todas'],
    subir: ['ordenes.planificar'],
    gestiona: 'ordenes.planificar',
    desde: '(SELECT y.*, NULL AS activo_id FROM calidad_auditorias y) x LEFT JOIN activos a ON a.id = x.activo_id',
    cerrado: "x.estado IN ('cerrada', 'cancelada')",
  },
  calibracion: {
    ver: ['preventivo.ver'],
    subir: ['preventivo.gestionar'],
    gestiona: 'preventivo.gestionar',
    desde: `(SELECT y.id, y.anulada, i.organizacion_id FROM instrumento_actuaciones y
      JOIN instrumentos i ON i.id = y.instrumento_id) x LEFT JOIN activos a ON a.id IS NULL`,
    cerrado: 'x.anulada IS NOT NULL',
  },
  proyecto: {
    ver: ['ordenes.ver_todas'],
    subir: ['ordenes.planificar'],
    gestiona: 'ordenes.planificar',
    desde: '(SELECT y.*, NULL AS activo_id FROM proyectos_mejora y) x LEFT JOIN activos a ON a.id = x.activo_id',
    cerrado: "x.estado <> 'abierto'",
  },
  diagnostico: {
    ver: ['preventivo.ver'],
    subir: ['preventivo.medir'],
    gestiona: 'preventivo.gestionar',
    desde: 'diagnosticos x LEFT JOIN activos a ON a.id = x.activo_id',
    cerrado: 'x.decidido IS NOT NULL OR x.anulado IS NOT NULL',
  },
} as const;
const esDeCalidad = (e: Entidad): e is keyof typeof CALIDAD => (DE_CALIDAD as readonly string[]).includes(e);

async function comprobarCalidad(c: Context<AppEnv>, entidad: keyof typeof CALIDAD, id: number, subir: boolean) {
  const u = c.get('user');
  const db = c.env.DB;
  const q = CALIDAD[entidad];
  if (!q.ver.some((p) => tiene(u, p))) fail(403, 'No tienes permiso para esto');
  const x = await db
    .prepare(
      `SELECT ${q.cerrado} AS cerrado FROM ${q.desde}
       WHERE x.id = ? AND x.organizacion_id = ? AND (a.id IS NULL OR ${filtroActivos(u)})`,
    )
    .bind(id, orgDe(u))
    .first<{ cerrado: number }>();
  if (!x) fail(404, 'Eso no existe');
  if (!subir) return;
  // Quien audita guarda lo que encuentra, aunque no planifique.
  const audita =
    entidad === 'auditoria' &&
    (await db
      .prepare(
        `SELECT 1 FROM calidad_auditorias x WHERE x.id = ?1 AND (x.auditor_id = ?2 OR EXISTS
           (SELECT 1 FROM calidad_auditoria_equipo e WHERE e.auditoria_id = x.id AND e.usuario_id = ?2))`,
      )
      .bind(id, u.id)
      .first());
  const lleva =
    entidad === 'proyecto' &&
    (await db.prepare('SELECT 1 FROM proyectos_mejora WHERE id = ? AND responsable_id = ?').bind(id, u.id).first());
  if (!audita && !lleva && !q.subir.some((p) => tiene(u, p))) fail(403, 'No tienes permiso para esto');
  if (x.cerrado) fail(409, 'Ya está cerrado: sus archivos no se cambian');
}

/** ¿Puede esta persona ver (y, si `subir`, añadir) los adjuntos de esa orden, máquina o revisión de un documento? */
async function comprobarAcceso(c: Context<AppEnv>, entidad: Entidad, id: number, subir: boolean): Promise<void> {
  const u = c.get('user');
  const db = c.env.DB;
  if (esDeCalidad(entidad)) return comprobarCalidad(c, entidad, id, subir);
  if (entidad === 'habilitacion') {
    const x = await buscarPapel(db, u, id);
    if (subir && x.estado !== 'pendiente') fail(409, 'Ya está comprobado: sus archivos no se cambian');
    return;
  }
  if (entidad === 'revision') {
    requirePermiso(c, subir ? 'documentos.editar' : 'documentos.ver');
    const r = await db
      .prepare(
        `SELECT r.estado FROM documento_revisiones r JOIN documentos d ON d.id = r.documento_id
         WHERE r.id = ? AND ${filtroDocumentos(u)}${veTodo(u) ? '' : ` AND (${valeHoy('r')} OR ${daVisto(u, 'r')})`}`,
      )
      .bind(id)
      .first<{ estado: string }>();
    if (!r) fail(404, 'Ese documento no existe');
    if (subir && r.estado !== 'borrador') fail(409, 'Esta revisión ya no se puede cambiar: empieza otra');
    return;
  }
  if (entidad === 'activo') {
    requirePermiso(c, subir ? 'activos.editar' : 'activos.ver');
    if (
      !(await db
        .prepare(`SELECT 1 FROM activos a WHERE a.id = ? AND ${filtroActivos(u)}`)
        .bind(id)
        .first())
    )
      fail(404, 'Esa máquina no existe');
    return;
  }
  const o = await db
    .prepare(
      `SELECT o.solicitante_id, o.asignado_id FROM ordenes o JOIN activos a ON a.id = o.activo_id
       WHERE o.id = ? AND ${filtroActivos(u)}`,
    )
    .bind(id)
    .first<{ solicitante_id: number | null; asignado_id: number | null }>();
  if (!o) fail(404, 'Esa orden no existe');
  const ve =
    tiene(u, 'ordenes.ver_todas') ||
    o.solicitante_id === u.id ||
    o.asignado_id === u.id ||
    Boolean(
      await db.prepare('SELECT 1 FROM orden_ayudantes WHERE orden_id = ? AND usuario_id = ?').bind(id, u.id).first(),
    );
  if (!ve) fail(404, 'Esa orden no existe');
  // Fotos de la avería: quien avisa, quien trabaja en ella y quien planifica. Solo consulta, no.
  if (subir && !tiene(u, 'ordenes.avisar')) fail(403, 'No tienes permiso para esto');
}

adjuntos.get('/', async (c) => {
  const entidad = oneOf(c.req.query('entidad'), ENTIDADES, 'Entidad');
  const id = Number(c.req.query('id')) || fail(400, 'Falta el id');
  await comprobarAcceso(c, entidad, id, false);
  const { results } = await c.env.DB.prepare(
    `SELECT a.id, a.nombre, a.tipo, a.tamano, u.nombre AS subido_por, a.subido_por AS subido_por_id, a.creado, a.huella, a.tarea_id,
       CASE WHEN a.liberado IS NULL THEN COALESCE(a.retenido, '') ELSE '' END AS retenido, f.resultado AS firma,
       COALESCE(f.nota, '') AS firma_nota, q.nombre AS firmado_por, f.creado AS firmado
     FROM adjuntos a LEFT JOIN usuarios u ON u.id = a.subido_por
     LEFT JOIN adjunto_firmas f ON f.id = (SELECT MAX(z.id) FROM adjunto_firmas z WHERE z.adjunto_id = a.id)
     LEFT JOIN usuarios q ON q.id = f.usuario_id
     WHERE a.entidad = ? AND a.entidad_id = ? ORDER BY a.id`,
  )
    .bind(entidad, id)
    .all<OpResponse<'getAdjuntos'>[number]>();
  return reply<'getAdjuntos'>(c, results);
});

adjuntos.post('/', async (c) => {
  const b = await readOpBody<'postAdjuntos'>(c);
  const entidad = oneOf(b.entidad, ENTIDADES, 'Entidad');
  const id = Number(b.entidad_id) || fail(400, 'Falta el id');
  await comprobarAcceso(c, entidad, id, true);
  const tarea_id = entidad === 'orden' ? optionalId(b.tarea_id, 'El paso') : null;
  const paso = 'SELECT 1 FROM orden_tareas WHERE id = ? AND orden_id = ?';
  if (tarea_id !== null && !(await c.env.DB.prepare(paso).bind(tarea_id, id).first()))
    fail(400, 'Ese paso no es de esta orden');
  const { tipo, datos } = leerArchivo(b.tipo, b.datos, b.nombre, entidad === 'habilitacion');
  const db = c.env.DB;
  const huella = await sha256(datos);
  const repetido = await db
    .prepare('SELECT nombre FROM adjuntos WHERE entidad = ? AND entidad_id = ? AND huella = ?')
    .bind(entidad, id, huella)
    .first<{ nombre: string }>();
  if (repetido) fail(409, `Ese archivo ya está aquí, con el nombre «${repetido.nombre}»`);
  const retenido = await controlar(tipo, datos);
  const n = await db
    .prepare('SELECT COUNT(*) AS n FROM adjuntos WHERE entidad = ? AND entidad_id = ?')
    .bind(entidad, id)
    .first<{ n: number }>();
  if ((n?.n ?? 0) >= 30) fail(409, 'Como mucho, 30 archivos en cada sitio');
  // Si el derecho de uso tiene un límite duro de almacenamiento y con este archivo se pasaría, no se guarda (no se
  // borra nada de lo que ya hay).
  const org = await organizacionDeAdjunto(db, entidad, id);
  if (org !== null) await comprobarCuotaAlta(db, org, 'almacenamiento', nowStamp().slice(0, 10), mbDe(datos.length));
  const alta = db
    .prepare(
      `INSERT INTO adjuntos (entidad, entidad_id, nombre, tipo, tamano, datos, subido_por, huella, retenido, tarea_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
    )
    .bind(entidad, id, nombreLimpio(b.nombre), tipo, datos.length, datos, c.get('user').id, huella, retenido, tarea_id);
  // Mientras llegaba el archivo, otra persona puede haber enviado la revisión a aprobar o comprobado el título.
  const hechas = await db.batch<{ id: number }>([...sigueAbierto(db, entidad, id), alta]);
  const fila = hechas.at(-1)!.results[0];
  if (retenido)
    await auditar(c, { accion: 'adjunto.retenido', objeto: `adjunto:${fila!.id}`, detalle: retenido }).run();
  return reply<'postAdjuntos'>(c, { id: fila!.id, retenido }, 201);
});

interface FilaArchivo {
  id: number;
  entidad: Entidad;
  entidad_id: number;
  subido_por: number | null;
  nombre: string;
  tipo: string;
  huella: string | null;
  retenido: string | null;
  liberado: string | null;
}

async function buscar(db: D1Database, id: number): Promise<FilaArchivo> {
  const a = await db
    .prepare(
      'SELECT id, entidad, entidad_id, subido_por, nombre, tipo, huella, retenido, liberado FROM adjuntos WHERE id = ?',
    )
    .bind(id)
    .first<FilaArchivo>();
  return a ?? fail(404, 'Ese archivo no existe');
}

const gestiona = (c: Context<AppEnv>, entidad: Entidad): boolean =>
  tiene(
    c.get('user'),
    esDeCalidad(entidad)
      ? CALIDAD[entidad].gestiona
      : (
          {
            activo: 'activos.editar',
            orden: 'ordenes.planificar',
            revision: 'documentos.editar',
            habilitacion: 'usuarios.gestionar',
          } as const
        )[entidad],
  );

const comprobarRetenido = (a: Pick<FilaArchivo, 'retenido' | 'liberado'>): void => {
  if (a.retenido && !a.liberado) fail(403, `Este archivo está retenido: ${a.retenido}`);
};

/**
 * El archivo en sí. Se sirve con su tipo, para verlo en el navegador, y nunca como página. El navegador lo guarda, pero
 * pregunta cada vez: así, quien pierde el permiso deja de verlo al momento.
 */
adjuntos.get('/:id', async (c) => {
  const db = c.env.DB;
  const a = await buscar(db, param(c));
  await comprobarAcceso(c, a.entidad, a.entidad_id, false);
  comprobarRetenido(a);
  const cabeceras = (huella: string) => ({ etag: `"${huella}"`, 'cache-control': 'private, no-cache' });
  if (a.huella && c.req.header('if-none-match')?.replace(/^W\//, '') === `"${a.huella}"`)
    return new Response(null, { status: 304, headers: cabeceras(a.huella) });

  const fila = await db
    .prepare('SELECT datos FROM adjuntos WHERE id = ?')
    .bind(a.id)
    .first<{ datos: ArrayBuffer | number[] | Uint8Array }>();
  if (!fila) return fail(404, 'Ese archivo no existe');
  // D1 devuelve los BLOB como lista de bytes; se copian a un ArrayBuffer propio para la respuesta.
  const datos = Uint8Array.from(fila.datos instanceof ArrayBuffer ? new Uint8Array(fila.datos) : fila.datos);
  const huella = await sha256(datos);
  if (a.huella === null) {
    // De antes de guardar huellas: se comprueba ahora, la primera vez que se abre.
    const retenido = await controlar(a.tipo, datos);
    await db
      .prepare('UPDATE adjuntos SET huella = ?, retenido = ? WHERE id = ? AND huella IS NULL')
      .bind(huella, retenido, a.id)
      .run();
    comprobarRetenido({ retenido, liberado: null });
  } else if (a.huella !== huella) {
    await auditar(c, { accion: 'adjunto.alterado', objeto: `adjunto:${a.id}`, resultado: 'error' }).run();
    fail(409, 'Este archivo ha cambiado desde que se subió y no se puede dar por bueno: avisa a quien administra');
  }
  return new Response(datos.buffer, {
    headers: {
      ...cabeceras(huella),
      // Lo que no es una foto ni un PDF se descarga siempre: el navegador no lo interpreta.
      'content-type': seEnsena(a.tipo) ? a.tipo : OTRO_FORMATO,
      'content-disposition': `${seEnsena(a.tipo) ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(a.nombre)}`,
      'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      'x-content-type-options': 'nosniff',
    },
  });
});

/** Dejar que se abra un archivo retenido: quien gestiona la máquina o el documento, o planifica la orden, con un motivo. */
adjuntos.post('/:id/liberar', async (c) => {
  const db = c.env.DB;
  const a = await buscar(db, param(c));
  await comprobarAcceso(c, a.entidad, a.entidad_id, false);
  if (!gestiona(c, a.entidad)) fail(403, 'No tienes permiso para esto');
  if (!a.retenido || a.liberado) fail(409, 'Ese archivo no está retenido');
  const motivo = text((await readOpBody<'postAdjuntosByIdLiberar'>(c)).motivo, 'el motivo', 300);
  await db.batch([
    db
      .prepare('UPDATE adjuntos SET liberado = ?, liberado_por = ?, liberado_motivo = ? WHERE id = ?')
      .bind(nowStamp(), c.get('user').id, motivo, a.id),
    auditar(c, { accion: 'adjunto.liberado', objeto: `adjunto:${a.id}`, detalle: a.nombre, motivo }),
  ]);
  return reply<'postAdjuntosByIdLiberar'>(c, { ok: true });
});

/**
 * Revisar un archivo de calidad y firmarlo. Lo firma alguien distinto de quien lo subió, y la firma vale para ese
 * contenido: se guarda con la huella de lo que se ha revisado.
 */
adjuntos.post('/:id/firmas', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const a = await buscar(db, param(c));
  await comprobarAcceso(c, a.entidad, a.entidad_id, false);
  if (!esDeCalidad(a.entidad)) fail(400, 'Solo se firman los archivos de calidad');
  if (!gestiona(c, a.entidad)) fail(403, 'No tienes permiso para esto');
  if (a.subido_por === u.id) fail(403, 'Lo has subido tú: lo tiene que revisar otra persona');
  comprobarRetenido(a);
  if (!a.huella) fail(409, 'Ábrelo antes de firmarlo');
  const b = await readOpBody<'postAdjuntosByIdFirmas'>(c);
  const resultado = oneOf(b.resultado, ['vale', 'no_vale'] as const, 'Si vale');
  const nota = resultado === 'vale' ? optionalText(b.nota, 300) : text(b.nota, 'por qué no vale', 300);
  if (b.huella !== a.huella) fail(409, 'El archivo no es el que has visto: vuelve a abrirlo');
  await db.batch([
    db
      .prepare('INSERT INTO adjunto_firmas (adjunto_id, resultado, nota, huella, usuario_id) VALUES (?, ?, ?, ?, ?)')
      .bind(a.id, resultado, nota, a.huella, u.id),
    auditar(c, {
      ...{ accion: 'adjunto.firmado', modulo: 'mejora', objeto: `adjunto:${a.id}`, motivo: nota },
      detalle: `${a.nombre}: ${resultado}. SHA-256: ${a.huella}`,
    }),
  ]);
  return reply<'postAdjuntosByIdFirmas'>(c, { ok: true }, 201);
});

adjuntos.delete('/:id', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const a = await db
    .prepare(
      `SELECT x.entidad, x.entidad_id, x.subido_por, x.nombre, x.huella, o.estado FROM adjuntos x
       LEFT JOIN ordenes o ON x.entidad = 'orden' AND o.id = x.entidad_id WHERE x.id = ?`,
    )
    .bind(param(c))
    .first<{
      entidad: Entidad;
      entidad_id: number;
      subido_por: number | null;
      nombre: string;
      huella: string | null;
      estado: string | null;
    }>();
  if (!a) fail(404, 'Ese archivo no existe');
  await comprobarAcceso(c, a.entidad, a.entidad_id, a.entidad in ABIERTO || esDeCalidad(a.entidad));
  if (!gestiona(c, a.entidad)) {
    if (a.subido_por !== u.id) fail(403, 'Solo borras lo que has subido tú');
    if (a.estado === 'cerrada') fail(409, 'La orden está cerrada: sus archivos solo los borra quien planifica');
  }
  const SIN_FIRMA = `NOT EXISTS (SELECT 1 FROM adjunto_firmas f WHERE f.resultado = 'vale'
    AND f.id = (SELECT MAX(z.id) FROM adjunto_firmas z WHERE z.adjunto_id = ?))`;
  if (!(await db.prepare(`SELECT ${SIN_FIRMA} AS si`).bind(param(c)).first<number>('si')))
    fail(409, 'Está revisado y firmado: ya no se borra');
  // La copia de lo que lleva la máquina es lo que hará falta el día que se estropee el autómata.
  const programa = await db
    .prepare(
      `SELECT p.nombre FROM activo_programa_versiones v JOIN activo_programas p ON p.id = v.programa_id
       WHERE v.adjunto_id = ?`,
    )
    .bind(param(c))
    .first<{ nombre: string }>();
  if (programa) fail(409, `Es la copia de un programa de la máquina (${programa.nombre}): no se borra`);
  await db.batch([
    exigir(db, SIN_FIRMA, param(c)),
    ...sigueAbierto(db, a.entidad, a.entidad_id),
    db.prepare('DELETE FROM adjuntos WHERE id = ?').bind(param(c)),
    auditar(c, {
      accion: 'adjunto.borrado',
      objeto: `adjunto:${param(c)}`,
      detalle: `${a.nombre}, de ${a.entidad} ${a.entidad_id}. SHA-256: ${a.huella ?? 'sin calcular'}`,
    }),
  ]);
  return reply<'deleteAdjuntosById'>(c, { ok: true });
});
