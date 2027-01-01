import type { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { isoDate, nowStamp, oneOf, optionalDate, optionalId, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import type { Notificacion } from '../../notificaciones/infra/notificar.ts';
import { comprobarProveedor } from '../../proveedores/infra/http.ts';
import type { apuntar as Apuntar, buscar as Buscar } from './http.ts';

/** Lo que reclama un cliente, o se reclama a un proveedor, por una no conformidad. */
type Reclamacion = OpResponse<'getNoConformidadesById'>['reclamaciones'][number];

export const leerReclamaciones = async (db: D1Database, id: number): Promise<Reclamacion[]> =>
  (
    await db
      .prepare(
        `SELECT z.id, z.de, COALESCE(p.nombre, z.cliente) AS quien, z.proveedor_id, z.referencia, z.texto, z.fecha,
           z.limite, z.estado, z.respuesta, z.contestada, u.nombre AS creado_por
         FROM no_conformidad_reclamaciones z LEFT JOIN proveedores p ON p.id = z.proveedor_id
         LEFT JOIN usuarios u ON u.id = z.creado_por
         WHERE z.no_conformidad_id = ? ORDER BY z.estado <> 'pendiente', z.fecha DESC, z.id DESC`,
      )
      .bind(id)
      .all<Reclamacion>()
  ).results;

export const sinResolver = async (db: D1Database, id: number): Promise<number> =>
  (await db
    .prepare(
      `SELECT COUNT(*) AS n FROM no_conformidad_reclamaciones WHERE no_conformidad_id = ? AND estado = 'pendiente'`,
    )
    .bind(id)
    .first<number>('n'))!;

/** El día que acaba el plazo se avisa una vez a quien lleva la no conformidad, o a quien planifica si no la lleva nadie. */
export async function avisosDeReclamaciones(db: D1Database, hoy: string): Promise<Notificacion[]> {
  const { results } = await db
    .prepare(
      `SELECT z.id, z.de, z.limite, z.no_conformidad_id AS nc, x.titulo, x.organizacion_id, x.responsable_id,
         COALESCE(p.nombre, z.cliente) AS quien
       FROM no_conformidad_reclamaciones z JOIN no_conformidades x ON x.id = z.no_conformidad_id
       LEFT JOIN proveedores p ON p.id = z.proveedor_id
       WHERE z.estado = 'pendiente' AND z.limite <= ? AND x.estado = 'abierta'`,
    )
    .bind(hoy)
    .all<{
      id: number;
      de: Reclamacion['de'];
      limite: string;
      nc: number;
      titulo: string;
      organizacion_id: number;
      responsable_id: number | null;
      quien: string;
    }>();
  return results.map((z) => ({
    ...{ para: z.responsable_id === null ? 'ordenes.planificar' : [z.responsable_id], organizacion: z.organizacion_id },
    texto: (z.de === 'cliente'
      ? `Hay que contestar a ${z.quien} por «${z.titulo}»`
      : `${z.quien} no ha contestado a la reclamación por «${z.titulo}»`
    ).slice(0, 300),
    ...{ tipo: 'accion', enlace: `/no-conformidades/${z.nc}`, clave: `reclamacion-nc:${z.id}:${z.limite}` },
  }));
}

const RESPUESTAS = ['aceptada', 'parcial', 'rechazada', 'retirada'] as const;
const DICHO = {
  ...{ aceptada: 'Reclamación aceptada', parcial: 'Reclamación aceptada en parte' },
  ...{ rechazada: 'Reclamación rechazada', retirada: 'Reclamación retirada' },
};

export function rutasReclamaciones(
  app: Hono<AppEnv>,
  { buscar, apuntar }: { buscar: typeof Buscar; apuntar: typeof Apuntar },
): void {
  app.post('/:id/reclamaciones', async (c) => {
    requirePermiso(c, 'ordenes.planificar');
    const u = c.get('user');
    const db = c.env.DB;
    const x = await buscar(c);
    if (x.estado !== 'abierta') fail(409, 'Ya no está abierta: si hace falta, vuelve a abrirla');
    const b = await readOpBody<'postNoConformidadesByIdReclamaciones'>(c);
    const de = oneOf(b.de, ['cliente', 'proveedor'] as const, 'Quién reclama');
    const cliente = de === 'cliente' ? text(b.cliente, 'qué cliente', 160) : '';
    const proveedor =
      de === 'proveedor' ? (optionalId(b.proveedor_id, 'Proveedor') ?? fail(400, 'Di a qué proveedor')) : null;
    await comprobarProveedor(db, proveedor);
    const texto = text(b.texto, 'qué se reclama', 1000);
    const fecha = isoDate(b.fecha) ?? fail(400, 'Falta la fecha');
    if (fecha > nowStamp().slice(0, 10)) fail(400, 'La fecha no puede ser futura');
    const limite = optionalDate(b.limite, 'Contestar antes del');
    if (limite !== null && limite < fecha) fail(400, 'El plazo acaba antes de la reclamación');
    await db.batch([
      exigir(db, '(SELECT estado FROM no_conformidades WHERE id = ?) = ?', x.id, x.estado),
      db
        .prepare(
          `INSERT INTO no_conformidad_reclamaciones
             (no_conformidad_id, de, cliente, proveedor_id, referencia, texto, fecha, limite, creado_por)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(x.id, de, cliente, proveedor, optionalText(b.referencia, 80), texto, fecha, limite, u.id),
      apuntar(
        ...([db, x.id, 'cambiada'] as const),
        de === 'cliente' ? `Reclama ${cliente}: ${texto}` : `Se reclama al proveedor: ${texto}`,
        u.id,
      ),
      auditar(c, {
        ...{ accion: 'calidad.reclamacion', modulo: 'mejora', objeto: `no_conformidad:${x.id}` },
        detalle: de === 'cliente' ? 'De un cliente' : 'A un proveedor',
      }),
    ]);
    return reply<'postNoConformidadesByIdReclamaciones'>(c, { ok: true }, 201);
  });

  app.put('/:id/reclamaciones/:reclamacion', async (c) => {
    requirePermiso(c, 'ordenes.planificar');
    const u = c.get('user');
    const db = c.env.DB;
    const x = await buscar(c);
    const id = param(c, 'reclamacion');
    const z =
      (await db
        .prepare('SELECT estado, fecha FROM no_conformidad_reclamaciones WHERE id = ? AND no_conformidad_id = ?')
        .bind(id, x.id)
        .first<{ estado: string; fecha: string }>()) ?? fail(404, 'Esa reclamación no existe');
    const b = await readOpBody<'putNoConformidadesByIdReclamacionesByReclamacion'>(c);
    const estado = oneOf(b.estado, RESPUESTAS, 'Respuesta');
    if (z.estado !== 'pendiente') fail(409, 'Ya está contestada: si vuelven a reclamar, apunta otra');
    const respuesta = text(b.respuesta, 'qué se ha contestado', 1000);
    const contestada = isoDate(b.contestada) ?? fail(400, 'Falta cuándo se contestó');
    if (contestada < z.fecha || contestada > nowStamp().slice(0, 10))
      fail(400, 'Se contesta después de reclamar, y no puede ser en el futuro');
    await db.batch([
      exigir(db, '(SELECT estado FROM no_conformidad_reclamaciones WHERE id = ?) = ?', id, 'pendiente'),
      db
        .prepare('UPDATE no_conformidad_reclamaciones SET estado = ?, respuesta = ?, contestada = ? WHERE id = ?')
        .bind(estado, respuesta, contestada, id),
      apuntar(db, x.id, 'cambiada', `${DICHO[estado]}: ${respuesta}`, u.id),
      auditar(c, {
        ...{ accion: 'calidad.reclamacion', modulo: 'mejora', objeto: `no_conformidad:${x.id}` },
        ...{ detalle: DICHO[estado], motivo: respuesta },
      }),
    ]);
    return reply<'putNoConformidadesByIdReclamacionesByReclamacion'>(c, { ok: true });
  });
}
