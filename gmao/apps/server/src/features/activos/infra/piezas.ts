import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe, requireModulo, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { optionalNumber, optionalText, param } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { buscarActivo } from './d1-repo.ts';

/**
 * La lista de piezas de una máquina y de las que forman parte de ella: qué repuesto lleva, dónde y para qué. Es lo que
 * debería llevar; lo montado de verdad está en los componentes. No cambia nada del almacén. Se monta en /api/activos.
 */
export const piezas = new Hono<AppEnv>();

piezas.get('/:id/piezas', async (c) => {
  requirePermiso(c, 'activos.ver');
  requirePermiso(c, 'almacen.ver');
  requireModulo(c, 'almacen');
  const db = c.env.DB;
  const u = c.get('user');
  const a = await buscarActivo(db, param(c), u);
  // UNION, y no UNION ALL: si hubiera un ciclo en los datos, no se queda dando vueltas.
  const { results: maquinas } = await db
    .prepare(
      `WITH RECURSIVE arbol (id) AS (SELECT ?1 UNION SELECT h.id FROM activos h JOIN arbol ON h.padre_id = arbol.id)
       SELECT a.id, a.codigo, a.nombre, a.padre_id FROM activos a JOIN arbol ON arbol.id = a.id
       WHERE ${filtroActivos(u)} AND (a.estado <> 'baja' OR a.id = ?1) ORDER BY a.codigo`,
    )
    .bind(a.id)
    .all<{ id: number; codigo: string; nombre: string; padre_id: number | null }>();
  const { results: lineas } = await db
    .prepare(
      `SELECT x.activo_id, x.repuesto_id, r.codigo, r.descripcion, r.unidad, x.cantidad, x.posicion, x.funcion, x.notas,
         (SELECT COALESCE(SUM(e.cantidad), 0) FROM existencias e JOIN almacenes al ON al.id = e.almacen_id
          WHERE e.repuesto_id = r.id AND al.organizacion_id = ?) AS existencias
       FROM repuestos_activos x JOIN repuestos r ON r.id = x.repuesto_id
       WHERE x.activo_id IN (SELECT value FROM json_each(?)) ORDER BY x.posicion = '', x.posicion, r.codigo`,
    )
    .bind(orgDe(u), JSON.stringify(maquinas.map((m) => m.id)))
    .all<OpResponse<'getActivosByIdPiezas'>[number]['piezas'][number] & { activo_id: number }>();
  const nodos: OpResponse<'getActivosByIdPiezas'> = [];
  const poner = (id: number, nivel: number) => {
    const m = maquinas.find((x) => x.id === id);
    if (!m || nodos.some((n) => n.id === id)) return;
    nodos.push({
      ...{ id: m.id, codigo: m.codigo, nombre: m.nombre, nivel },
      piezas: lineas.filter((l) => l.activo_id === id).map(({ activo_id: _, ...l }) => (void _, l)),
    });
    for (const h of maquinas) if (h.padre_id === id) poner(h.id, nivel + 1);
  };
  poner(a.id, 0);
  return reply<'getActivosByIdPiezas'>(c, nodos);
});

piezas.put('/:id/piezas', async (c) => {
  requirePermiso(c, 'activos.editar');
  requirePermiso(c, 'almacen.ver');
  requireModulo(c, 'almacen');
  const db = c.env.DB;
  const a = await buscarActivo(db, param(c), c.get('user'));
  const b = await readOpBody<'putActivosByIdPiezas'>(c);
  if (b.version !== a.version) fail(409, 'Otra persona ha cambiado esta máquina: ábrela otra vez');
  if (!Array.isArray(b.piezas) || b.piezas.length > 500) return fail(400, 'Revisa la lista de piezas');
  const lista = b.piezas.map((p) => ({
    repuesto_id: Number(p?.repuesto_id) || fail(400, 'Falta el repuesto'),
    cantidad: optionalNumber(p.cantidad, 'Cantidad', 0.001, 100_000) ?? 1,
    posicion: optionalText(p.posicion, 60),
    funcion: optionalText(p.funcion, 120),
    notas: optionalText(p.notas, 300),
  }));
  const ids = new Set(lista.map((p) => p.repuesto_id));
  if (ids.size !== lista.length)
    fail(400, 'Hay un repuesto dos veces: pon una sola línea con la cantidad total y todas sus posiciones');
  const hay = await db
    .prepare('SELECT COUNT(*) AS n FROM repuestos WHERE id IN (SELECT value FROM json_each(?))')
    .bind(JSON.stringify([...ids]))
    .first<{ n: number }>();
  if (hay!.n !== ids.size) fail(400, 'Ese repuesto no existe');
  await db.batch([
    exigir(db, '(SELECT version FROM activos WHERE id = ?) = ?', a.id, a.version),
    db.prepare('UPDATE activos SET version = version + 1 WHERE id = ?').bind(a.id),
    db.prepare('DELETE FROM repuestos_activos WHERE activo_id = ?').bind(a.id),
    db
      .prepare(
        `INSERT INTO repuestos_activos (activo_id, repuesto_id, cantidad, posicion, funcion, notas)
         SELECT ?, value ->> 'repuesto_id', value ->> 'cantidad', value ->> 'posicion', value ->> 'funcion',
           value ->> 'notas' FROM json_each(?)`,
      )
      .bind(a.id, JSON.stringify(lista)),
    auditar(c, {
      accion: 'activo.piezas',
      objeto: `activo:${a.id}`,
      detalle: `${a.codigo}: ${lista.length} piezas`,
    }),
  ]);
  return reply<'putActivosByIdPiezas'>(c, { ok: true });
});
