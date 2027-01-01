import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, filtroActivos, orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, oneOf, optionalId, optionalText, param } from '../../../shared/http.ts';
import { periodo, type Vigencia } from '../../coberturas/domain/vigencia.ts';
import { comprobarEspecialidad } from '../../maestros/infra/http.ts';
import { type Maquina, queVale, type Regla, TRATOS } from '../domain/alcance.ts';
import { homologacionVigente } from '../domain/homologacion.ts';
import { faltaEmpresa } from './papeles.ts';

/** Qué máquinas puede atender cada proveedor y qué proveedores valen para una máquina. Se monta en /api/alcance. */
export const alcance = new Hono<AppEnv>();
alcance.use('*', conPermiso('proveedores.ver'));

type Fila = OpResponse<'getAlcanceDeById'>['reglas'][number];
type Candidato = OpResponse<'getAlcanceMaquinaById'>[number];

const REGLAS = `SELECT x.id, x.proveedor_id, x.activo_id, x.clase_id, x.fabricante, x.modelo, x.especialidad, x.trato, x.nota,
  a.codigo || ' · ' || a.nombre AS maquina, c.nombre AS clase
  FROM proveedor_alcance x LEFT JOIN activos a ON a.id = x.activo_id LEFT JOIN tax_clases c ON c.id = x.clase_id`;

/** Lo que se ha dicho de un proveedor y a qué máquinas llega. */
alcance.get('/de/:id', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const id = param(c);
  if (!(await db.prepare('SELECT 1 FROM proveedores WHERE id = ?').bind(id).first()))
    fail(404, 'Ese proveedor no existe');
  const [reglas, maquinas] = await Promise.all([
    db
      .prepare(`${REGLAS} WHERE x.proveedor_id = ? AND x.organizacion_id = ? ORDER BY x.trato, x.id`)
      .bind(id, orgDe(u))
      .all<Fila>(),
    db
      .prepare(
        `SELECT a.id, a.codigo, a.nombre, a.clase_id, a.fabricante, a.modelo FROM activos a
         WHERE ${filtroActivos(u)} AND a.estado <> 'baja' ORDER BY a.codigo`,
      )
      .all<Maquina & { codigo: string; nombre: string }>(),
  ]);
  return reply<'getAlcanceDeById'>(c, {
    puede: tiene(u, 'ordenes.planificar'),
    reglas: reglas.results,
    maquinas: maquinas.results.flatMap((m) => {
      const r = queVale(reglas.results, m);
      return r ? [{ id: m.id, codigo: m.codigo, nombre: m.nombre, trato: r.trato }] : [];
    }),
  });
});

const ORDEN = { preferente: 0, alternativo: 2, excluido: 4 } as const;

/**
 * Los proveedores que valen para una máquina: los que tienen una regla, los que tienen un contrato o una garantía suya y
 * los que ya han trabajado en ella. Solo ordena y dice lo que hay: elegir lo hace una persona.
 */
alcance.get('/maquina/:id', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const org = orgDe(u);
  const hoy = nowStamp().slice(0, 10);
  const m =
    (await db
      .prepare(`SELECT a.id, a.clase_id, a.fabricante, a.modelo FROM activos a WHERE a.id = ? AND ${filtroActivos(u)}`)
      .bind(param(c))
      .first<Maquina>()) ?? fail(404, 'Esa máquina no existe');
  const especialidad = optionalText(c.req.query('especialidad'), 40);
  const [reglas, cubren, trabajos] = await Promise.all([
    db.prepare(`${REGLAS} WHERE x.organizacion_id = ?`).bind(org).all<Fila>(),
    db
      .prepare(
        `SELECT x.proveedor_id, x.clase, x.estado, x.desde, x.hasta, x.renueva_meses, x.preaviso_dias, x.max_intervenciones
         FROM cobertura_activos k JOIN coberturas x ON x.id = k.cobertura_id WHERE k.activo_id = ? AND x.estado = 'vigente'`,
      )
      .bind(m.id)
      .all<Vigencia & { proveedor_id: number; clase: 'contrato' | 'garantia' }>(),
    db
      .prepare(
        `SELECT proveedor_id, COUNT(*) AS n, MAX(fin) AS ultimo FROM ordenes
         WHERE activo_id = ? AND proveedor_id IS NOT NULL AND estado IN ('terminada', 'cerrada') GROUP BY proveedor_id`,
      )
      .bind(m.id)
      .all<{ proveedor_id: number; n: number; ultimo: string | null }>(),
  ]);
  const clases = new Map<number, Set<'contrato' | 'garantia'>>();
  for (const x of cubren.results) {
    const { vence } = periodo(x, hoy);
    if (x.desde > hoy || (vence && vence < hoy)) continue;
    clases.set(x.proveedor_id, (clases.get(x.proveedor_id) ?? new Set()).add(x.clase));
  }
  const suyas = new Map<number, Fila>();
  for (const id of new Set(reglas.results.map((r) => r.proveedor_id))) {
    const de = reglas.results.filter((r) => r.proveedor_id === id);
    // Sin decir la especialidad, una regla que solo es para una también se enseña, diciendo para cuál.
    const r =
      queVale(de, m, especialidad) ??
      (especialidad
        ? null
        : (de.filter((x) => x.trato !== 'excluido').find((x) => queVale([x], m, x.especialidad)) ?? null));
    if (r) suyas.set(id, r);
  }
  const hechos = new Map(trabajos.results.map((x) => [x.proveedor_id, x]));
  const ids = [...new Set([...suyas.keys(), ...clases.keys(), ...hechos.keys()])];
  const { results } = await db
    .prepare(
      `SELECT p.id, p.nombre, p.homologado, p.homologado_hasta, ${faltaEmpresa('?1', 'p.id', '?2')} AS falta
       FROM json_each(?3) j JOIN proveedores p ON p.id = j.value WHERE p.activo = 1 ORDER BY p.nombre`,
    )
    .bind(org, hoy, JSON.stringify(ids))
    .all<{ id: number; nombre: string; homologado: 0 | 1; homologado_hasta: string | null; falta: 0 | 1 }>();
  const salida = results.map((p): Candidato => {
    const r = suyas.get(p.id);
    return {
      ...{ proveedor_id: p.id, proveedor: p.nombre, trato: r?.trato ?? null },
      ...{ especialidad: r?.especialidad ?? '', nota: r?.nota ?? '' },
      ...{ homologado: homologacionVigente(p, hoy), papeles: !p.falta },
      ...{ contrato: !!clases.get(p.id)?.has('contrato'), garantia: !!clases.get(p.id)?.has('garantia') },
      ...{ trabajos: hechos.get(p.id)?.n ?? 0, ultimo: hechos.get(p.id)?.ultimo ?? null },
    };
  });
  const puesto = (x: Candidato) => (x.trato ? ORDEN[x.trato] : x.contrato || x.garantia ? 1 : 3);
  return reply<'getAlcanceMaquinaById'>(
    c,
    salida.sort((a, b) => puesto(a) - puesto(b) || b.trabajos - a.trabajos),
  );
});

alcance.post('/', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const u = c.get('user');
  const db = c.env.DB;
  const org = orgDe(u);
  const b = await readOpBody<'postAlcance'>(c);
  const proveedor = optionalId(b.proveedor_id, 'Proveedor') ?? fail(400, 'Falta el proveedor');
  const trato = oneOf(b.trato, TRATOS, 'Qué se dice de él');
  const activo = optionalId(b.activo_id, 'Máquina');
  const clase = optionalId(b.clase_id, 'Clase de máquina');
  const fabricante = optionalText(b.fabricante, 120);
  const modelo = fabricante ? optionalText(b.modelo, 120) : '';
  if ([activo, clase, fabricante || null].filter((x) => x !== null).length !== 1)
    fail(400, 'Elige una máquina, una clase o un fabricante');
  const nota = optionalText(b.nota, 300);
  if (trato === 'excluido' && !nota) fail(400, 'Di por qué no puede atenderlas');
  const especialidad = optionalText(b.especialidad, 40);
  await comprobarEspecialidad(db, especialidad);
  const [p, a, k] = await Promise.all([
    db.prepare('SELECT nombre FROM proveedores WHERE id = ?').bind(proveedor).first<string>('nombre'),
    activo &&
      db
        .prepare(`SELECT 1 FROM activos a WHERE a.id = ? AND ${filtroActivos(u)}`)
        .bind(activo)
        .first(),
    clase && db.prepare('SELECT 1 FROM tax_clases WHERE id = ?').bind(clase).first(),
  ]);
  if (!p) fail(404, 'Ese proveedor no existe');
  if (activo && !a) fail(404, 'Esa máquina no existe');
  if (clase && !k) fail(400, 'Esa clase no existe');
  const r = await db
    .prepare(
      `INSERT OR IGNORE INTO proveedor_alcance (organizacion_id, proveedor_id, activo_id, clase_id, fabricante, modelo,
         especialidad, trato, nota, creado_por) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(org, proveedor, activo, clase, fabricante, modelo, especialidad, trato, nota, u.id)
    .run();
  if (!r.meta.changes) fail(409, 'Ya hay algo dicho de eso mismo: quítalo antes');
  await auditar(c, {
    ...{ accion: 'alcance.poner', modulo: 'proveedores', objeto: `proveedor:${proveedor}` },
    detalle: `${trato}: ${activo ? `máquina ${activo}` : clase ? `clase ${clase}` : `${fabricante} ${modelo}`.trim()}`,
  }).run();
  return reply<'postAlcance'>(c, { ok: true }, 201);
});

alcance.delete('/:id', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const r =
    (await db
      .prepare('DELETE FROM proveedor_alcance WHERE id = ? AND organizacion_id = ? RETURNING proveedor_id, trato')
      .bind(param(c), orgDe(c.get('user')))
      .first<{ proveedor_id: number; trato: string }>()) ?? fail(404, 'Eso ya no está');
  await auditar(c, {
    ...{ accion: 'alcance.quitar', modulo: 'proveedores', objeto: `proveedor:${r.proveedor_id}` },
    detalle: r.trato,
  }).run();
  return reply<'deleteAlcanceById'>(c, { ok: true });
});

/** No se encarga una orden a quien está excluido para esa máquina y esa especialidad. */
export async function exigirNoExcluido(db: D1Database, orden: number, proveedores: readonly number[]): Promise<void> {
  const [maquina, reglas] = await Promise.all([
    db
      .prepare(
        `SELECT a.id, a.clase_id, a.fabricante, a.modelo, a.organizacion_id, o.especialidad
         FROM ordenes o JOIN activos a ON a.id = o.activo_id WHERE o.id = ?`,
      )
      .bind(orden)
      .first<Maquina & { organizacion_id: number; especialidad: string | null }>(),
    db
      .prepare(
        `SELECT x.*, p.nombre FROM json_each(?) j JOIN proveedor_alcance x ON x.proveedor_id = j.value
         JOIN proveedores p ON p.id = x.proveedor_id`,
      )
      .bind(JSON.stringify(proveedores))
      .all<Regla & { proveedor_id: number; organizacion_id: number; nombre: string; nota: string }>(),
  ]);
  for (const id of proveedores) {
    const suyas = reglas.results.filter((r) => r.proveedor_id === id && r.organizacion_id === maquina!.organizacion_id);
    const r = queVale(suyas, maquina!, maquina!.especialidad ?? '');
    if (r?.trato === 'excluido') fail(409, `${r.nombre} no puede atender esta máquina: ${r.nota}`);
  }
}
