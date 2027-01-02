import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { tiene } from '../../../shared/acceso.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { APARTADOS, type Fila, huellaDe, VERSION } from '../domain/expediente.ts';
import { puedeVer, trabajaEn } from './acceso.ts';
import { buscarOrden } from './d1-repo.ts';

/** Todo lo que se hizo en una orden, junto, y si algo ha cambiado desde que se cerró. Se monta en /api/ordenes. */
export const expediente = new Hono<AppEnv>();

async function leer(db: D1Database, orden: number): Promise<{ filas: Fila[][]; huellas: string[] }> {
  const r = await db.batch<Fila>(APARTADOS.map((a) => db.prepare(a.sql).bind(orden)));
  const filas = r.map((x) => x.results);
  return { filas, huellas: await Promise.all(filas.map(huellaDe)) };
}

/** Al cerrar la orden se guarda la huella de cada apartado. Si se vuelve a abrir y a cerrar, vale la última. */
export async function sellar(db: D1Database, orden: number, usuario: number): Promise<void> {
  const { huellas } = await leer(db, orden);
  await db
    .prepare('INSERT INTO orden_sellos (orden_id, version, huellas, usuario_id) VALUES (?, ?, ?, ?)')
    .bind(orden, VERSION, JSON.stringify(Object.fromEntries(APARTADOS.map((a, i) => [a.clave, huellas[i]]))), usuario)
    .run();
}

expediente.get('/:id/expediente', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const o = await buscarOrden(db, param(c), u);
  if (!(await puedeVer(c, o))) fail(404, 'Esa orden no existe');
  type R = OpResponse<'getOrdenesByIdExpediente'>;
  const [{ filas, huellas }, sello, adendas] = await Promise.all([
    leer(db, o.id),
    db
      .prepare(
        `SELECT s.version, s.huellas, s.creado, p.nombre AS usuario FROM orden_sellos s
         LEFT JOIN usuarios p ON p.id = s.usuario_id WHERE s.orden_id = ? ORDER BY s.id DESC LIMIT 1`,
      )
      .bind(o.id)
      .first<{ version: number; huellas: string; creado: string; usuario: string | null }>(),
    db
      .prepare(
        `SELECT x.id, x.texto, x.creado, p.nombre AS usuario FROM orden_adendas x
         LEFT JOIN usuarios p ON p.id = x.usuario_id WHERE x.orden_id = ? ORDER BY x.id`,
      )
      .bind(o.id)
      .all<R['adendas'][number]>(),
  ]);
  // Mientras está abierta otra vez, cambiar es lo normal.
  const vale = sello && o.estado === 'cerrada' && sello.version === VERSION ? sello : null;
  const entonces = (vale ? JSON.parse(vale.huellas) : {}) as Record<string, string>;
  // Un apartado que no existía al cerrarla estaba vacío.
  const vacio = await huellaDe([]);
  return reply<'getOrdenesByIdExpediente'>(c, {
    ...{ id: o.id, titulo: o.titulo, tipo: o.tipo, estado: o.estado },
    sello: vale && { creado: vale.creado, usuario: vale.usuario },
    apartados: APARTADOS.flatMap((a, i) => {
      const suyas = filas[i]!;
      const cambiado = vale !== null && (entonces[a.clave] ?? vacio) !== huellas[i];
      // Quien no ve los documentos sabe que los hay, pero no cuáles.
      const oculto = a.clave === 'documentos' && !tiene(u, 'documentos.ver') && suyas.length > 0;
      if (!suyas.length && !cambiado) return [];
      return [
        {
          ...{ clave: a.clave, nombre: a.nombre, cambiado, oculto, huella: huellas[i]! },
          columnas: a.columnas.map(([nombre, , tipo]) => ({ nombre, tipo: tipo ?? 'texto' })),
          filas: oculto ? [] : suyas.map((f) => a.columnas.map(([, campo]) => f[campo] ?? null)),
        },
      ];
    }),
    adendas: adendas.results,
    puede_anadir: o.estado === 'cerrada' && (await trabajaEn(c, o)),
  });
});

/** Una aclaración o una corrección de una orden cerrada. Se añade: lo que se apuntó no se cambia. */
expediente.post('/:id/adendas', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  if (!tiene(u, 'ordenes.ejecutar') && !tiene(u, 'ordenes.planificar')) fail(403, 'No tienes permiso para esto');
  const o = await buscarOrden(db, param(c), u);
  if (!(await trabajaEn(c, o))) fail(403, 'Solo puede quien trabajó en la orden o quien planifica');
  if (o.estado !== 'cerrada') fail(409, 'Mientras la orden no está cerrada se corrige en la propia orden');
  const texto = text((await readOpBody<'postOrdenesByIdAdendas'>(c)).texto, 'qué hay que aclarar', 2000);
  await db.batch([
    exigir(db, "(SELECT estado = 'cerrada' FROM ordenes WHERE id = ?)", o.id),
    db.prepare('INSERT INTO orden_adendas (orden_id, texto, usuario_id) VALUES (?, ?, ?)').bind(o.id, texto, u.id),
  ]);
  return reply<'postOrdenesByIdAdendas'>(c, { ok: true }, 201);
});
