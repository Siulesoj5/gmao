import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { tiene } from '../../../shared/acceso.ts';
import { type OpResponse, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { parejas as repuestosRepetidos } from '../../almacen/domain/parecidos.ts';
import { parejas as proveedoresRepetidos } from '../../proveedores/domain/repetidos.ts';
import { LISTAS, NOMBRES_LISTAS } from '../domain/listas.ts';
import { type Ejemplo, juntarPegas, repasarLista } from '../domain/repaso.ts';
import { ambitoDe, leerTablas, visibles } from './fichas.ts';

/** Qué hay repetido, a medias o sin usar en los datos maestros (ADR 0195). En /api/maestros, antes de las listas. */
export const repasoMaestros = new Hono<AppEnv>();

type Grupo = OpResponse<'getMaestrosRepaso'>[number];
/** Lo rechazado hace más de un año ya no dice nada. */
const DIAS_RECHAZADO = 365;

async function repasarRepuestos(db: D1Database): Promise<Grupo> {
  const { results } = await db
    .prepare(
      `SELECT r.id, r.codigo, r.descripcion, r.fabricante, r.referencia_fabricante, r.talla, r.parecido_motivo, r.activo,
         r.familia, r.proveedor_id,
         EXISTS (SELECT 1 FROM movimientos m WHERE m.repuesto_id = r.id)
           OR EXISTS (SELECT 1 FROM repuestos_activos x WHERE x.repuesto_id = r.id)
           OR EXISTS (SELECT 1 FROM pedido_lineas l WHERE l.repuesto_id = r.id) AS usado
       FROM repuestos r WHERE r.activo = 1 ORDER BY r.id`,
    )
    .all<
      Parameters<typeof repuestosRepetidos>[0][number] & {
        id: number;
        codigo: string;
        descripcion: string;
        parecido_motivo: string;
        familia: string | null;
        proveedor_id: number | null;
        usado: 0 | 1;
      }
    >();
  const de = (r: { id: number; codigo: string; descripcion: string }, nota = ''): Ejemplo => ({
    ...{ id: r.id, codigo: r.codigo, nombre: r.descripcion, nota },
  });
  const falta = (r: (typeof results)[number]) =>
    [!r.familia && 'familia', r.proveedor_id === null && 'proveedor'].filter(Boolean).join(' y ');
  return {
    ...{ clave: 'repuestos', nombre: 'Repuestos', tipo: 'repuestos', cuantos: results.length },
    pegas: juntarPegas({
      // Los que se dieron de alta diciendo en qué se diferencian ya están mirados.
      repetido: repuestosRepetidos(results.filter((r) => !r.parecido_motivo)).map((p) =>
        de(p.a, `se parece a ${p.b.codigo}`),
      ),
      incompleto: results.filter(falta).map((r) => de(r, `falta ${falta(r)}`)),
      sin_usar: results.filter((r) => !r.usado).map((r) => de(r)),
    }),
  };
}

async function repasarProveedores(db: D1Database): Promise<Grupo> {
  const [{ results }, distintos] = await Promise.all([
    db
      .prepare(
        `SELECT p.id, p.codigo, p.nombre, p.nif, p.telefono, p.email, p.web FROM proveedores p WHERE p.activo = 1
         ORDER BY p.nombre`,
      )
      .all<{
        id: number;
        codigo: string;
        nombre: string;
        nif: string;
        telefono: string;
        email: string;
        web: string;
      }>(),
    db.prepare('SELECT a_id, b_id FROM proveedor_distintos').all<{ a_id: number; b_id: number }>(),
  ]);
  const falta = (p: (typeof results)[number]) =>
    [!p.nif && 'NIF', !p.telefono && !p.email && 'teléfono o correo'].filter(Boolean).join(' y ');
  const de = (p: { id: number; codigo: string; nombre: string }, nota = ''): Ejemplo => ({
    ...{ id: p.id, codigo: p.codigo, nombre: p.nombre, nota },
  });
  return {
    ...{ clave: 'proveedores', nombre: 'Proveedores', tipo: 'proveedores', cuantos: results.length },
    pegas: juntarPegas({
      repetido: proveedoresRepetidos(results, distintos.results).map((p) => de(p.a, `se parece a «${p.b.nombre}»`)),
      incompleto: results.filter(falta).map((p) => de(p, `falta ${falta(p)}`)),
    }),
  };
}

repasoMaestros.get('/repaso', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  if (!tiene(u, 'maestros.gestionar') && !tiene(u, 'catalogos.gestionar'))
    fail(403, 'No tienes permiso para repasar las tablas maestras');
  const listas = NOMBRES_LISTAS.map((clave) => ({ ...LISTAS[clave], clave }));
  const [tablas, ambito, { results: rechazados }, repuestos, proveedores] = await Promise.all([
    leerTablas(db, listas),
    ambitoDe(db, u),
    db
      .prepare(
        `SELECT lista, codigo, nombre_antes, nombre_nuevo, motivo_resolucion FROM maestro_renombres
         WHERE estado = 'rechazado' AND resuelto >= datetime('now', ?) ORDER BY id DESC`,
      )
      .bind(`-${DIAS_RECHAZADO} days`)
      .all<{ lista: string; codigo: string; nombre_antes: string; nombre_nuevo: string; motivo_resolucion: string }>(),
    tiene(u, 'almacen.ver') ? repasarRepuestos(db) : null,
    tiene(u, 'proveedores.ver') ? repasarProveedores(db) : null,
  ]);
  const grupos = listas.map((l, i): Grupo => {
    const filas = visibles(tablas[i]!, ambito);
    const suyos = rechazados.filter((r) => r.lista === l.clave && filas.some((f) => f.codigo === r.codigo));
    return {
      ...{ clave: l.clave, nombre: l.nombre, tipo: 'lista' },
      ...repasarLista(
        l,
        filas,
        suyos.map((r) => ({
          ...{ id: null, codigo: r.codigo, nombre: r.nombre_antes },
          nota: `no se aceptó llamarlo «${r.nombre_nuevo}»: ${r.motivo_resolucion}`,
        })),
      ),
    };
  });
  return reply<'getMaestrosRepaso'>(
    c,
    [repuestos, proveedores, ...grupos].filter((x) => x !== null),
  );
});
