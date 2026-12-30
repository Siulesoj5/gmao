import { comprobarEscritura } from '../../restricciones/domain/reglas.ts';
import { limites } from '../../restricciones/infra/http.ts';
import { Hono } from 'hono';
import { nowStamp } from '../../../shared/http.ts';
import { comprobarCuotaAlta } from '../../derechos/infra/repo.ts';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requireCatalogoComun, requirePermiso } from '../../../shared/acceso.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { ApiException } from '../../../shared/errors.ts';
import { camposActivo, COLUMNAS_ACTIVO } from '../../activos/domain/reglas.ts';
import { CAMPOS_REPUESTO, leerCamposRepuesto } from '../../almacen/infra/http.ts';
import { elegirUnidad, leerUnidades } from '../../maestros/infra/http.ts';
import { buscarOpcion, leerFilas, numeroCelda, type Opcion, siNo } from '../domain/filas.ts';

/**
 * Cargar máquinas y repuestos desde una hoja de cálculo. Con `validar: true` solo comprueba y dice qué filas fallan;
 * sin él, si no falla ninguna, las crea todas. Se monta en /api/importar.
 */
export const importar = new Hono<AppEnv>();

interface Resultado {
  total: number;
  validas: number;
  errores: { fila: number; error: string }[];
  creadas: number;
}

/** Valida fila a fila; cada error lleva el número de fila de la hoja (la 1 es la de los títulos). */
function validarFilas<T>(
  filas: Record<string, unknown>[],
  leer: (f: Record<string, unknown>) => T,
  clave: (x: T) => string,
): { buenas: T[]; errores: Resultado['errores'] } {
  const buenas: T[] = [];
  const errores: Resultado['errores'] = [];
  const vistos = new Map<string, number>();
  for (const [i, f] of filas.entries()) {
    const fila = i + 2;
    try {
      const x = leer(f);
      const k = clave(x).toUpperCase();
      const antes = vistos.get(k);
      if (antes !== undefined) {
        errores.push({ fila, error: `El código ${clave(x)} ya está en la fila ${antes}` });
        continue;
      }
      vistos.set(k, fila);
      buenas.push(x);
    } catch (e) {
      if (!(e instanceof ApiException)) throw e;
      errores.push({ fila, error: e.message });
    }
  }
  return { buenas, errores };
}

async function ubicaciones(db: D1Database, org: number): Promise<Opcion[]> {
  const { results } = await db
    .prepare('SELECT id, nombre, padre_id FROM ubicaciones WHERE activo = 1 AND organizacion_id = ?')
    .bind(org)
    .all<{ id: number; nombre: string; padre_id: number | null }>();
  const porId = new Map(results.map((u) => [u.id, u]));
  const ruta = (u: (typeof results)[number]): string => {
    const partes = [u.nombre];
    let p = u.padre_id === null ? undefined : porId.get(u.padre_id);
    for (let n = 0; p && n < 10; n++, p = p.padre_id === null ? undefined : porId.get(p.padre_id))
      partes.unshift(p.nombre);
    return partes.join(' › ');
  };
  return results.map((u) => ({ id: u.id, nombre: u.nombre, ruta: ruta(u) }));
}

function opcion(valor: unknown, opciones: readonly Opcion[], que: string): number | string | null {
  const r = buscarOpcion(valor, opciones, que);
  if (r.error) throw new ApiException(400, r.error);
  return r.id;
}

async function terminar(
  db: D1Database,
  validar: boolean,
  total: number,
  buenas: unknown[],
  errores: Resultado['errores'],
  sentencias: () => D1PreparedStatement[],
): Promise<Resultado> {
  let creadas = 0;
  if (!validar && errores.length === 0) {
    // D1 ejecuta cada lote en una transacción: o entran todas o ninguna.
    await db.batch(sentencias());
    creadas = buenas.length;
  }
  return { total, validas: buenas.length, errores, creadas };
}

/**
 * Columnas: codigo, nombre, clase (código o nombre de la clase de equipo), ubicacion (nombre o ruta), criticidad,
 * fabricante, modelo, anio, numero_serie, fecha_puesta_servicio, valor_reposicion, ciclo_ideal_s, notas.
 */
importar.post('/activos', async (c) => {
  requirePermiso(c, 'activos.editar');
  const db = c.env.DB;
  const b = await readOpBody<'postImportarActivos'>(c);
  const filas = leerFilas(b.filas);
  const [clases, ubis, existentes] = await Promise.all([
    db.prepare('SELECT id, codigo, nombre FROM tax_clases').all<Opcion & { id: number }>(),
    ubicaciones(db, orgDe(c.get('user'))),
    db.prepare('SELECT codigo FROM activos UNION SELECT codigo FROM activo_alias').all<{ codigo: string }>(),
  ]);
  const ocupados = new Set(existentes.results.map((a) => a.codigo.toUpperCase()));
  // Un campo restringido (ADR 0031) solo se carga si se puede cambiar.
  const l = await limites(db, c.get('user'), 'activos');
  const { buenas, errores } = validarFilas(
    filas,
    (f) => {
      const a = comprobarEscritura(
        'activos',
        camposActivo({
          ...f,
          clase_id: opcion(f.clase, clases.results, 'clase de equipo'),
          ubicacion_id: opcion(f.ubicacion, ubis, 'ubicación'),
          criticidad:
            typeof f.criticidad === 'string' && f.criticidad.trim() ? f.criticidad.trim().toUpperCase() : undefined,
          anio: numeroCelda(f.anio),
          valor_reposicion: numeroCelda(f.valor_reposicion),
          ciclo_ideal_s: numeroCelda(f.ciclo_ideal_s),
          estado: 'servicio',
          proveedor_id: null,
          padre_id: null,
          centro_coste: null,
          modelo_id: null,
        }),
        null,
        l,
      );
      if (a.clase_id === null) throw new ApiException(400, 'Falta la clase de equipo');
      if (ocupados.has(a.codigo)) throw new ApiException(409, `Ya hay una máquina con el código ${a.codigo}`);
      return a;
    },
    (a) => a.codigo,
  );
  if (buenas.length)
    await comprobarCuotaAlta(db, orgDe(c.get('user')), 'maquinas', nowStamp().slice(0, 10), buenas.length);
  const r = await terminar(db, b.validar === true, filas.length, buenas, errores, () =>
    buenas.map((a) =>
      db
        .prepare(
          `INSERT INTO activos (${COLUMNAS_ACTIVO.join(', ')}, organizacion_id)
           VALUES (${COLUMNAS_ACTIVO.map(() => '?').join(', ')}, ?)`,
        )
        .bind(...COLUMNAS_ACTIVO.map((k) => a[k]), orgDe(c.get('user'))),
    ),
  );
  return reply<'postImportarActivos'>(c, r);
});

/**
 * Columnas: codigo, descripcion, familia (código o nombre), unidad, fabricante, referencia_fabricante, proveedor
 * (código o nombre), referencia_proveedor, precio, stock_minimo, stock_maximo, punto_pedido, critico (sí/no), notas.
 */
importar.post('/repuestos', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  requireCatalogoComun(c);
  const db = c.env.DB;
  const b = await readOpBody<'postImportarRepuestos'>(c);
  const filas = leerFilas(b.filas);
  const [familias, proveedores, unidades, existentes] = await Promise.all([
    db.prepare('SELECT codigo AS id, codigo, nombre FROM familias_repuesto WHERE activo = 1').all<Opcion>(),
    db.prepare('SELECT id, codigo, nombre FROM proveedores WHERE activo = 1').all<Opcion>(),
    leerUnidades(db),
    db.prepare('SELECT codigo, fabricante, referencia_fabricante FROM repuestos').all<{
      codigo: string;
      fabricante: string;
      referencia_fabricante: string;
    }>(),
  ]);
  const ocupados = new Set(existentes.results.map((r) => r.codigo.toUpperCase()));
  const refs = new Set(
    existentes.results
      .filter((r) => r.referencia_fabricante)
      .map((r) => `${r.fabricante.toUpperCase()}|${r.referencia_fabricante.toUpperCase()}`),
  );
  const { buenas, errores } = validarFilas(
    filas,
    (f) => {
      // La familia, el proveedor y la unidad salen de los que se acaban de leer: no hace falta buscarlos en cada fila.
      const r = leerCamposRepuesto({
        ...f,
        familia: opcion(f.familia, familias.results, 'familia'),
        proveedor_id: opcion(f.proveedor, proveedores.results, 'proveedor'),
        stock_minimo: numeroCelda(f.stock_minimo),
        stock_maximo: numeroCelda(f.stock_maximo),
        punto_pedido: numeroCelda(f.punto_pedido),
        critico: siNo(f.critico),
        activo: true,
      });
      r.unidad = elegirUnidad(unidades, r.unidad) || 'ud';
      if (ocupados.has(r.codigo)) throw new ApiException(409, `Ya hay un repuesto con el código ${r.codigo}`);
      if (
        r.referencia_fabricante &&
        refs.has(`${r.fabricante.toUpperCase()}|${r.referencia_fabricante.toUpperCase()}`)
      ) {
        throw new ApiException(
          409,
          `Ya hay un repuesto con la referencia ${r.referencia_fabricante} de ese fabricante`,
        );
      }
      const precio = Number(numeroCelda(f.precio) ?? 0);
      if (!Number.isFinite(precio) || precio < 0 || precio > 1_000_000) throw new ApiException(400, 'Precio no válido');
      return { ...r, precio };
    },
    (r) => r.codigo,
  );
  const res = await terminar(db, b.validar === true, filas.length, buenas, errores, () =>
    buenas.map((r) =>
      db
        .prepare(
          `INSERT INTO repuestos (${CAMPOS_REPUESTO.join(', ')}, precio)
           VALUES (${CAMPOS_REPUESTO.map(() => '?').join(', ')}, ?)`,
        )
        .bind(...CAMPOS_REPUESTO.map((k) => r[k]), r.precio),
    ),
  );
  return reply<'postImportarRepuestos'>(c, res);
});
