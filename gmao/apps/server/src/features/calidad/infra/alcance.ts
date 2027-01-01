import type { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, filtroOrg, orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, oneOf, optionalId, optionalText, param, text } from '../../../shared/http.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { ajustesDe } from '../../organizaciones/infra/ajustes.ts';
import type { apuntar as Apuntar, buscar as Buscar } from './http.ts';

/** A qué más le pasa lo mismo que a una no conformidad, con cuáles tiene que ver y quién autoriza aceptarlo así. */
type Ficha = OpResponse<'getNoConformidadesById'>;
const TIPOS = ['maquina', 'orden', 'aparato', 'lote', 'relacionada'] as const;
const COLUMNA = {
  maquina: 'activo_id',
  orden: 'orden_id',
  aparato: 'instrumento_id',
  relacionada: 'relacionada_id',
} as const;

/** ¿Está hoy en lugar de esa persona, que no está? */
const suple = async (db: D1Database, yo: number, persona: number): Promise<boolean> =>
  (await db
    .prepare('SELECT 1 FROM ausencias WHERE usuario_id = ? AND suplente_id = ? AND ? BETWEEN desde AND hasta')
    .bind(persona, yo, nowStamp().slice(0, 10))
    .first()) !== null;

/** Lo apuntado, sin lo que es de máquinas que esa persona no ve. */
export const leerAlcance = async (db: D1Database, u: SessionUser, id: number) =>
  (
    await db
      .prepare(
        `SELECT z.id, z.tipo, COALESCE(z.activo_id, z.orden_id, z.instrumento_id) AS de_id, z.resultado, z.nota,
           CASE z.tipo WHEN 'maquina' THEN a.codigo || ' · ' || a.nombre WHEN 'orden' THEN o.id || ' · ' || o.titulo
             WHEN 'aparato' THEN it.codigo || ' · ' || it.nombre ELSE z.texto END AS nombre,
           r.nombre AS revisado_por, z.revisado
         FROM no_conformidad_alcance z LEFT JOIN ordenes o ON o.id = z.orden_id
         LEFT JOIN activos a ON a.id = COALESCE(z.activo_id, o.activo_id) LEFT JOIN instrumentos it ON it.id = z.instrumento_id
         LEFT JOIN usuarios r ON r.id = z.revisado_por
         WHERE z.no_conformidad_id = ? AND z.tipo <> 'relacionada'${u.activos ? ` AND (a.id IS NULL OR (${filtroActivos(u)}))` : ''}
         ORDER BY z.resultado IS NOT NULL, z.id`,
      )
      .bind(id)
      .all<Ficha['lista'][number]>()
  ).results;

/** Cuántas quedan por mirar, las vea quien pregunta o no. */
export const sinMirar = async (db: D1Database, id: number): Promise<number> =>
  (await db
    .prepare(
      `SELECT COUNT(*) AS n FROM no_conformidad_alcance WHERE no_conformidad_id = ? AND tipo <> 'relacionada' AND resultado IS NULL`,
    )
    .bind(id)
    .first<number>('n'))!;

/**
 * Las que tienen que ver: las que se han dado por repetidas de esta, las que alguien ha enlazado y las del último año de
 * la misma máquina, proveedor o aparato, para ver si se repite.
 */
export const leerOtras = async (db: D1Database, visibles: string, id: number) =>
  (
    await db
      .prepare(
        `SELECT x.id, x.referencia, x.titulo, x.estado, x.detectada, z.linea,
           CASE MIN(z.orden) WHEN 1 THEN 'repetida' WHEN 2 THEN 'relacionada' ELSE 'parecida' END AS relacion
         FROM (
           SELECT id, 1 AS orden, NULL AS linea FROM no_conformidades WHERE duplicada_de = ?1
           UNION ALL SELECT relacionada_id, 2, id FROM no_conformidad_alcance
             WHERE no_conformidad_id = ?1 AND relacionada_id IS NOT NULL
           UNION ALL SELECT no_conformidad_id, 2, id FROM no_conformidad_alcance WHERE relacionada_id = ?1
           UNION ALL SELECT p.id, 3, NULL FROM no_conformidades y JOIN no_conformidades p
             ON p.activo_id = y.activo_id OR p.proveedor_id = y.proveedor_id OR p.instrumento_id = y.instrumento_id
             WHERE y.id = ?1 AND p.estado <> 'duplicada' AND p.detectada BETWEEN date(y.detectada, '-365 days') AND y.detectada
         ) z JOIN no_conformidades x ON x.id = z.id LEFT JOIN activos a ON a.id = x.activo_id
         WHERE x.id <> ?1 AND ${visibles} GROUP BY x.id ORDER BY MIN(z.orden), x.detectada DESC, x.id DESC LIMIT 50`,
      )
      .bind(id)
      .all<Ficha['otras'][number]>()
  ).results;

/** Lo de una repetida pasa a la que se queda, con su máquina como una más a la que le pasa. */
export const juntarAlcance = (db: D1Database, de: number, a: number, quien: number) => [
  db
    .prepare(
      `INSERT OR IGNORE INTO no_conformidad_alcance
         (no_conformidad_id, tipo, activo_id, resultado, nota, revisado_por, revisado, creado_por)
       SELECT ?2, 'maquina', activo_id, 'afectado', 'Viene de la número ' || referencia, ?3, ?4, ?3 FROM no_conformidades
       WHERE id = ?1 AND activo_id IS NOT NULL`,
    )
    .bind(de, a, quien, nowStamp()),
  db
    .prepare('UPDATE OR IGNORE no_conformidad_alcance SET no_conformidad_id = ? WHERE no_conformidad_id = ?')
    .bind(a, de),
  db
    .prepare(
      `DELETE FROM no_conformidad_alcance WHERE no_conformidad_id = ?1
       AND (relacionada_id = ?1 OR activo_id = (SELECT activo_id FROM no_conformidades WHERE id = ?1))`,
    )
    .bind(a),
];

export function rutasAlcance(
  app: Hono<AppEnv>,
  { buscar, apuntar }: { buscar: typeof Buscar; apuntar: typeof Apuntar },
): void {
  app.post('/:id/alcance', async (c) => {
    requirePermiso(c, 'ordenes.planificar');
    const db = c.env.DB;
    const u = c.get('user');
    const x = await buscar(c);
    if (x.estado !== 'abierta') fail(409, 'Ya no está abierta: si hace falta, vuelve a abrirla');
    const b = await readOpBody<'postNoConformidadesByIdAlcance'>(c);
    const INSERTAR = 'INSERT OR IGNORE INTO no_conformidad_alcance (no_conformidad_id, creado_por, tipo,';
    let meter: D1PreparedStatement;
    if (b.iguales) {
      if (x.activo_id === null) fail(400, 'Esta no conformidad no es de ninguna máquina');
      meter = db
        .prepare(
          `${INSERTAR} activo_id)
           SELECT ?1, ?2, 'maquina', a.id FROM activos y JOIN activos a ON a.fabricante = y.fabricante AND a.modelo = y.modelo
           WHERE y.id = ?3 AND y.modelo <> '' AND a.id <> y.id AND a.estado <> 'baja' AND ${filtroActivos(u)} LIMIT 200`,
        )
        .bind(x.id, u.id, x.activo_id);
    } else {
      const tipo = oneOf(b.tipo, TIPOS, 'Qué es');
      if (tipo === 'lote')
        meter = db
          .prepare(`${INSERTAR} texto) VALUES (?, ?, ?, ?)`)
          .bind(x.id, u.id, tipo, text(b.texto, 'qué es', 200));
      else {
        const de = optionalId(b.de_id, 'Cuál') ?? fail(400, 'Di cuál es');
        if ((tipo === 'relacionada' && de === x.id) || (tipo === 'maquina' && de === x.activo_id))
          fail(400, 'Esa ya es la de esta no conformidad');
        const existe =
          tipo === 'relacionada'
            ? await buscar(c, de)
            : await db
                .prepare(
                  {
                    maquina: `SELECT 1 FROM activos a WHERE a.id = ? AND ${filtroActivos(u)}`,
                    orden: `SELECT 1 FROM ordenes o JOIN activos a ON a.id = o.activo_id WHERE o.id = ? AND ${filtroActivos(u)}`,
                    aparato: `SELECT 1 FROM instrumentos x WHERE x.id = ? AND ${filtroOrg(u, 'x')}`,
                  }[tipo],
                )
                .bind(de)
                .first();
        if (!existe) fail(400, 'Eso no existe');
        meter = db.prepare(`${INSERTAR} ${COLUMNA[tipo]}) VALUES (?, ?, ?, ?)`).bind(x.id, u.id, tipo, de);
      }
    }
    const r = await meter.run();
    const n = r.meta.changes;
    if (n) await apuntar(db, x.id, 'cambiada', 'A qué más le pasa: lista ampliada', u.id).run();
    else fail(409, b.iguales ? 'No hay otras máquinas del mismo fabricante y modelo' : 'Eso ya está apuntado');
    return reply<'postNoConformidadesByIdAlcance'>(c, { anadidas: n }, 201);
  });

  /** Lo mira quien trabaja en ello, no solo quien planifica. */
  app.put('/:id/alcance/:linea', async (c) => {
    const u = c.get('user');
    if (!tiene(u, 'ordenes.ejecutar') && !tiene(u, 'ordenes.planificar')) fail(403, 'No tienes permiso para esto');
    const db = c.env.DB;
    const x = await buscar(c);
    if (x.estado !== 'abierta') fail(409, 'Ya no está abierta: si hace falta, vuelve a abrirla');
    const linea = param(c, 'linea');
    const z = (await leerAlcance(db, u, x.id)).find((l) => l.id === linea) ?? fail(404, 'Eso no está en la lista');
    const b = await readOpBody<'putNoConformidadesByIdAlcanceByLinea'>(c);
    const resultado = b.resultado ? oneOf(b.resultado, ['afectado', 'bien'] as const, 'Resultado') : null;
    const nota = resultado === 'afectado' ? text(b.nota, 'qué se ha visto', 500) : optionalText(b.nota, 500);
    await db.batch([
      db
        .prepare(
          'UPDATE no_conformidad_alcance SET resultado = ?, nota = ?, revisado_por = ?, revisado = ? WHERE id = ?',
        )
        .bind(resultado, nota, resultado && u.id, resultado && nowStamp(), linea),
      apuntar(
        ...([db, x.id, 'cambiada'] as const),
        `${z.nombre}: ${resultado === 'afectado' ? 'le pasa lo mismo' : resultado === 'bien' ? 'está bien' : 'por mirar otra vez'}`,
        u.id,
      ),
    ]);
    return reply<'putNoConformidadesByIdAlcanceByLinea'>(c, { ok: true });
  });

  app.delete('/:id/alcance/:linea', async (c) => {
    requirePermiso(c, 'ordenes.planificar');
    const db = c.env.DB;
    const u = c.get('user');
    const x = await buscar(c);
    if (x.estado !== 'abierta') fail(409, 'Ya no está abierta: si hace falta, vuelve a abrirla');
    const linea = param(c, 'linea');
    // Lo que ya se ha mirado es historia: se puede volver a mirar, no borrar. Un enlace se quita desde las dos.
    const r = await db
      .prepare(
        `DELETE FROM no_conformidad_alcance WHERE id = ?1 AND resultado IS NULL AND (no_conformidad_id = ?2 OR relacionada_id = ?2)`,
      )
      .bind(linea, x.id)
      .run();
    if (!r.meta.changes) fail(409, 'Eso ya se ha mirado o no está en la lista');
    await apuntar(db, x.id, 'cambiada', 'A qué más le pasa: quitado de la lista', u.id).run();
    return reply<'deleteNoConformidadesByIdAlcanceByLinea'>(c, { ok: true });
  });

  /** Aceptar algo fuera de lo que se pide lo autoriza alguien, y otra persona si en la organización se pide así. */
  app.post('/:id/autorizacion', async (c) => {
    requirePermiso(c, 'ordenes.planificar');
    const db = c.env.DB;
    const u = c.get('user');
    const x = await buscar(c);
    if (x.estado !== 'abierta' || x.disposicion !== 'concesion' || x.autorizada) fail(409, 'No hay nada que autorizar');
    if (x.autoriza_id !== null && x.autoriza_id !== u.id && !(await suple(db, u.id, x.autoriza_id)))
      fail(403, `Las de este tipo las autoriza ${x.autoriza}`);
    if (x.propuesta_por === u.id && (await ajustesDe(db, orgDe(u))).validar_otra_persona === '1')
      fail(403, 'Lo has propuesto tú: lo tiene que autorizar otra persona');
    const r = await db
      .prepare(
        `UPDATE no_conformidades SET autorizada_por = ?, autorizada = ?
         WHERE id = ? AND disposicion = 'concesion' AND autorizada IS NULL AND disposicion_detalle = ?`,
      )
      .bind(u.id, nowStamp(), x.id, x.disposicion_detalle)
      .run();
    if (!r.meta.changes) fail(409, 'Alguien lo acaba de cambiar: vuelve a mirarlo');
    await db.batch([
      apuntar(db, x.id, 'cambiada', `Autorizado aceptarlo así: ${x.disposicion_detalle}`, u.id),
      auditar(c, {
        ...{ accion: 'calidad.autorizar', modulo: 'mejora', objeto: `no_conformidad:${x.id}` },
        detalle: x.disposicion_detalle,
      }),
    ]);
    return reply<'postNoConformidadesByIdAutorizacion'>(c, { ok: true });
  });
}
