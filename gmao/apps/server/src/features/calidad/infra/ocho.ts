import type { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { optionalId, optionalText } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { ochoPasos, type ParaOchoPasos } from '../domain/cierre.ts';
import type { apuntar as Apuntar, buscar as Buscar } from './http.ts';

/** Resolver una no conformidad en equipo y en ocho pasos (ADR 0193). */
type Ocho = NonNullable<OpResponse<'getNoConformidadesById'>['ocho']>;
const MAXIMO = 15;

const equipoDe = async (db: D1Database, id: number): Promise<Ocho['equipo']> =>
  (
    await db
      .prepare(
        `SELECT e.usuario_id, u.nombre, e.papel, e.lidera FROM no_conformidad_equipo e
         JOIN usuarios u ON u.id = e.usuario_id WHERE e.no_conformidad_id = ? ORDER BY e.lidera DESC, u.nombre`,
      )
      .bind(id)
      .all<Omit<Ocho['equipo'][number], 'lidera'> & { lidera: number }>()
  ).results.map((p) => ({ ...p, lidera: p.lidera === 1 }));

/** Cómo va cada paso, o null si esta no se lleva así. */
export async function leerOcho(
  db: D1Database,
  x: { id: number; analisis_estado: string | null } & Pick<ParaOchoPasos, 'evidencia' | 'contencion' | 'analisis_id'>,
  acciones: ParaOchoPasos['acciones'],
): Promise<Ocho | null> {
  const o = await db
    .prepare(
      `SELECT o.prevencion, o.lecciones, COALESCE(an.causa_raiz, '') AS causa FROM no_conformidad_ocho o
       JOIN no_conformidades x ON x.id = o.no_conformidad_id LEFT JOIN analisis an ON an.id = x.analisis_id
       WHERE o.no_conformidad_id = ? AND o.activo = 1`,
    )
    .bind(x.id)
    .first<Pick<Ocho, 'prevencion' | 'lecciones' | 'causa'>>();
  if (!o) return null;
  const equipo = await equipoDe(db, x.id);
  const pasos = ochoPasos({ ...x, ...o, equipo, acciones, analisis_abierto: x.analisis_estado === 'abierto' });
  return { ...o, equipo, pasos: pasos.map((falta, i) => ({ paso: i + 1, falta })) };
}

export function rutasOcho(
  app: Hono<AppEnv>,
  { buscar, apuntar }: { buscar: typeof Buscar; apuntar: typeof Apuntar },
): void {
  app.put('/:id/ocho-pasos', async (c) => {
    requirePermiso(c, 'ordenes.planificar');
    const db = c.env.DB;
    const u = c.get('user');
    const x = await buscar(c);
    if (x.estado !== 'abierta') fail(409, 'Ya no está abierta: si hace falta, vuelve a abrirla');
    const b = await readOpBody<'putNoConformidadesByIdOchoPasos'>(c);
    const abierta = exigir(db, '(SELECT estado FROM no_conformidades WHERE id = ?) = ?', x.id, x.estado);
    const anotar = (detalle: string) => [
      apuntar(db, x.id, 'cambiada', detalle, u.id),
      auditar(c, { accion: 'calidad.ocho_pasos', modulo: 'mejora', objeto: `no_conformidad:${x.id}`, detalle }),
    ];
    if (b.activo === false) {
      // Lo escrito se guarda, por si se vuelve a seguir.
      await db.batch([
        abierta,
        db.prepare('UPDATE no_conformidad_ocho SET activo = 0 WHERE no_conformidad_id = ?').bind(x.id),
        ...anotar('Deja de llevarse en ocho pasos'),
      ]);
      return reply<'putNoConformidadesByIdOchoPasos'>(c, { ok: true });
    }
    const antes = await equipoDe(db, x.id);
    const pedido = b.equipo?.map((p) => ({
      usuario_id: optionalId(p.usuario_id, 'Persona') ?? fail(400, 'Di quién es cada uno'),
      papel: optionalText(p.papel, 80),
      lidera: p.lidera === true,
    }));
    const equipo = pedido ?? antes;
    if (equipo.length > MAXIMO) fail(400, `Como mucho, ${MAXIMO} personas`);
    const ids = [...new Set(equipo.map((p) => p.usuario_id))];
    if (ids.length !== equipo.length) fail(400, 'Hay alguien dos veces en el equipo');
    if (equipo.filter((p) => p.lidera).length > 1) fail(400, 'El equipo lo lleva una sola persona');
    const nuevos = ids.filter((id) => !antes.some((p) => p.usuario_id === id));
    if (nuevos.length) {
      const hay = await db
        .prepare(
          `SELECT COUNT(DISTINCT u.id) AS n FROM usuarios u JOIN relaciones r ON r.usuario_id = u.id
           WHERE u.id IN (SELECT value FROM json_each(?)) AND u.activo = 1 AND r.organizacion_id = ?
             AND r.estado = 'activa' AND (r.hasta IS NULL OR r.hasta > datetime('now'))`,
        )
        .bind(JSON.stringify(nuevos), orgDe(u))
        .first<number>('n');
      if (hay !== nuevos.length) fail(400, 'Alguna de esas personas no existe');
    }
    const prevencion = b.prevencion === undefined ? null : optionalText(b.prevencion, 2000);
    const lecciones = b.lecciones === undefined ? null : optionalText(b.lecciones, 2000);
    const avisar = nuevos.filter((id) => id !== u.id);
    await db.batch([
      abierta,
      db
        .prepare(
          `INSERT INTO no_conformidad_ocho (no_conformidad_id, prevencion, lecciones)
           VALUES (?1, COALESCE(?2, ''), COALESCE(?3, ''))
           ON CONFLICT (no_conformidad_id) DO UPDATE SET activo = 1, prevencion = COALESCE(?2, prevencion),
             lecciones = COALESCE(?3, lecciones)`,
        )
        .bind(x.id, prevencion, lecciones),
      db.prepare('DELETE FROM no_conformidad_equipo WHERE no_conformidad_id = ?').bind(x.id),
      db
        .prepare(
          `INSERT INTO no_conformidad_equipo (no_conformidad_id, usuario_id, papel, lidera)
           SELECT ?, value ->> 'usuario_id', value ->> 'papel', value ->> 'lidera' FROM json_each(?)`,
        )
        .bind(x.id, JSON.stringify(equipo.map((p) => ({ ...p, lidera: p.lidera ? 1 : 0 })))),
      ...(avisar.length
        ? sentenciasNotificar(db, {
            ...{ para: avisar, tipo: 'accion', enlace: `/no-conformidades/${x.id}` },
            texto: `Estás en el equipo que resuelve «${x.titulo}»`,
          })
        : []),
      ...anotar(
        [
          pedido && 'El equipo',
          prevencion !== null && 'Qué se cambia para que no vuelva a pasar',
          lecciones !== null && 'Qué se ha aprendido',
        ]
          .filter(Boolean)
          .join(', ') || 'Se lleva en ocho pasos',
      ),
    ]);
    return reply<'putNoConformidadesByIdOchoPasos'>(c, { ok: true });
  });
}
