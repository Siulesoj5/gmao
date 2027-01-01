import type { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, oneOf, optionalId, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { type Notificacion, sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { laboralesDe, type NuevaOrden, sentenciasCrearOrden } from '../../ordenes/infra/crear.ts';
import { type Clase, CLASES, DE_MAQUINA, PETICIONES } from '../domain/peticiones.ts';
import type { apuntar as Apuntar, buscar as Buscar } from './http.ts';

/** Lo que se pide a otros por una no conformidad: parar una máquina, apartar material, revisar un procedimiento. */
type Peticion = OpResponse<'getNoConformidadesById'>['peticiones'][number];

export const leerPeticiones = async (db: D1Database, u: SessionUser, id: number): Promise<Peticion[]> =>
  (
    await db
      .prepare(
        `SELECT z.id, z.clase, z.texto, z.activo_id, a.codigo AS activo_codigo, z.estado, z.respuesta, z.orden_id,
           z.pedida_por AS pedida_por_id, p.nombre AS pedida_por, z.pedida, r.nombre AS contestada_por, z.contestada
         FROM no_conformidad_peticiones z LEFT JOIN activos a ON a.id = z.activo_id
         LEFT JOIN usuarios p ON p.id = z.pedida_por LEFT JOIN usuarios r ON r.id = z.contestada_por
         WHERE z.no_conformidad_id = ? ORDER BY z.estado <> 'pendiente', z.id DESC`,
      )
      .bind(id)
      .all<Omit<Peticion, 'puede_contestar' | 'puede_retirar'> & { pedida_por_id: number | null }>()
  ).results.map(({ pedida_por_id, ...z }) => ({
    ...z,
    puede_contestar: z.estado === 'pendiente' && tiene(u, PETICIONES[z.clase].permiso),
    puede_retirar: z.estado === 'pendiente' && (pedida_por_id === u.id || tiene(u, 'ordenes.planificar')),
  }));

export const sinContestar = async (db: D1Database, id: number): Promise<number> =>
  (await db
    .prepare(`SELECT COUNT(*) AS n FROM no_conformidad_peticiones WHERE no_conformidad_id = ? AND estado = 'pendiente'`)
    .bind(id)
    .first<number>('n'))!;

/** Parar una máquina o apartar material no espera: si al día siguiente nadie ha contestado, se vuelve a avisar. */
export async function avisosDePeticiones(db: D1Database, hoy: string): Promise<Notificacion[]> {
  const { results } = await db
    .prepare(
      `SELECT z.id, z.clase, z.no_conformidad_id AS nc, x.titulo, x.organizacion_id
       FROM no_conformidad_peticiones z JOIN no_conformidades x ON x.id = z.no_conformidad_id
       WHERE z.estado = 'pendiente' AND z.clase IN ('parar', 'apartar') AND z.pedida < ? AND x.estado = 'abierta'`,
    )
    .bind(hoy)
    .all<{ id: number; clase: Clase; nc: number; titulo: string; organizacion_id: number }>();
  return results.map((z) => ({
    ...{ para: PETICIONES[z.clase].permiso, organizacion: z.organizacion_id, tipo: 'alarma' },
    texto: `Nadie ha contestado: hay que ${PETICIONES[z.clase].que} por «${z.titulo}»`,
    ...{ enlace: `/no-conformidades/${z.nc}`, clave: `peticion:${z.id}:${hoy}` },
  }));
}

export function rutasPeticiones(
  app: Hono<AppEnv>,
  { buscar, apuntar }: { buscar: typeof Buscar; apuntar: typeof Apuntar },
): void {
  /** Lo urgente lo pide también quien trabaja en ello. Lo demás, quien planifica. */
  app.post('/:id/peticiones', async (c) => {
    const u = c.get('user');
    if (!tiene(u, 'ordenes.ejecutar') && !tiene(u, 'ordenes.planificar')) fail(403, 'No tienes permiso para esto');
    const db = c.env.DB;
    const x = await buscar(c);
    const b = await readOpBody<'postNoConformidadesByIdPeticiones'>(c);
    const clase = oneOf(b.clase, CLASES, 'Qué se pide');
    const p = PETICIONES[clase];
    if (!p.urgente) requirePermiso(c, 'ordenes.planificar');
    if (x.estado !== 'abierta') fail(409, 'Ya no está abierta: si hace falta, vuelve a abrirla');
    const texto = text(b.texto, 'qué hace falta', 500);
    let activo: number | null = null;
    if (DE_MAQUINA.includes(clase)) {
      activo = optionalId(b.activo_id, 'Máquina') ?? x.activo_id ?? fail(400, 'Di de qué máquina');
      if (
        !(await db
          .prepare(`SELECT 1 FROM activos a WHERE a.id = ? AND a.estado <> 'baja' AND ${filtroActivos(u)}`)
          .bind(activo)
          .first())
      )
        fail(400, 'Esa máquina no existe o está dada de baja');
    }
    await db.batch([
      exigir(db, '(SELECT estado FROM no_conformidades WHERE id = ?) = ?', x.id, x.estado),
      db
        .prepare(
          `INSERT INTO no_conformidad_peticiones (no_conformidad_id, clase, texto, activo_id, pedida_por)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(x.id, clase, texto, activo, u.id),
      apuntar(db, x.id, 'cambiada', `Se ha pedido ${p.que}: ${texto}`, u.id),
      ...sentenciasNotificar(db, {
        ...{ para: p.permiso, organizacion: orgDe(u), salvo: u.id, tipo: p.urgente ? 'alarma' : 'accion' },
        ...{ enlace: `/no-conformidades/${x.id}`, texto: `Hay que ${p.que} por «${x.titulo}»: ${texto}`.slice(0, 300) },
      }),
    ]);
    return reply<'postNoConformidadesByIdPeticiones'>(c, { ok: true }, 201);
  });

  app.put('/:id/peticiones/:peticion', async (c) => {
    const db = c.env.DB;
    const u = c.get('user');
    const x = await buscar(c);
    const id = param(c, 'peticion');
    const z =
      (await db
        .prepare(
          `SELECT z.clase, z.texto, z.activo_id, z.estado, z.pedida_por, a.estado AS maquina
           FROM no_conformidad_peticiones z LEFT JOIN activos a ON a.id = z.activo_id
           WHERE z.id = ? AND z.no_conformidad_id = ?`,
        )
        .bind(id, x.id)
        .first<{
          clase: Clase;
          texto: string;
          activo_id: number | null;
          estado: string;
          pedida_por: number | null;
          maquina: string | null;
        }>()) ?? fail(404, 'Esa petición no existe');
    const b = await readOpBody<'putNoConformidadesByIdPeticionesByPeticion'>(c);
    const estado = oneOf(b.estado, ['hecha', 'rechazada', 'retirada'] as const, 'Respuesta');
    const p = PETICIONES[z.clase];
    if (estado !== 'retirada') requirePermiso(c, p.permiso);
    else if (z.pedida_por !== u.id) requirePermiso(c, 'ordenes.planificar');
    if (z.estado !== 'pendiente') fail(409, 'Ya está contestada');
    const respuesta = estado === 'rechazada' ? text(b.respuesta, 'por qué no', 500) : optionalText(b.respuesta, 500);
    // Decir que está parada sin que lo esté es lo que no puede pasar.
    if (estado === 'hecha' && z.clase === 'parar' && z.maquina === 'servicio')
      fail(409, 'La máquina sigue en servicio: márcala antes como parada en su ficha');
    const crea = estado === 'hecha' && z.clase === 'orden';
    const orden: NuevaOrden = {
      ...{ activo_id: z.activo_id!, tipo: 'correctiva', modalidad: 'diferido', prioridad: 3, estado: 'pendiente' },
      ...{ titulo: z.texto.slice(0, 160), descripcion: `Por la no conformidad ${x.id}: ${x.titulo}\n${z.texto}` },
      ...{ solicitante_id: z.pedida_por, comentario: `Por la no conformidad ${x.id}` },
    };
    const creada = '(SELECT MAX(id) FROM ordenes)';
    const quienes = [...new Set([z.pedida_por, x.responsable_id])].filter((i) => i !== null);
    await db.batch([
      exigir(db, '(SELECT estado FROM no_conformidad_peticiones WHERE id = ?) = ?', id, 'pendiente'),
      ...(crea ? sentenciasCrearOrden(db, orden, await laboralesDe(db, orden)) : []),
      db
        .prepare(
          `UPDATE no_conformidad_peticiones SET estado = ?, respuesta = ?, contestada_por = ?, contestada = ?,
             orden_id = ${crea ? creada : 'NULL'} WHERE id = ?`,
        )
        .bind(estado, respuesta, u.id, nowStamp(), id),
      apuntar(
        ...([db, x.id, 'cambiada'] as const),
        `${{ hecha: 'Hecho lo que se pidió', rechazada: 'No se hace lo que se pidió', retirada: 'Ya no se pide' }[estado]}, ${p.que}${respuesta ? `: ${respuesta}` : ''}`,
        u.id,
      ),
      ...(estado === 'retirada'
        ? []
        : sentenciasNotificar(db, {
            ...{ para: quienes, salvo: u.id, tipo: 'accion', enlace: `/no-conformidades/${x.id}` },
            texto: (estado === 'hecha'
              ? `Hecho lo que pediste por «${x.titulo}»: ${p.que}`
              : `No se va a ${p.que} por «${x.titulo}»: ${respuesta}`
            ).slice(0, 300),
          })),
      auditar(c, {
        ...{ accion: 'calidad.peticion', modulo: 'mejora', objeto: `no_conformidad:${x.id}` },
        detalle: `${p.que}: ${estado}`,
        motivo: respuesta,
      }),
    ]);
    return reply<'putNoConformidadesByIdPeticionesByPeticion'>(c, { ok: true });
  });
}
