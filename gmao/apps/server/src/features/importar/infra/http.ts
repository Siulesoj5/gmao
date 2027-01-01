import { comprobarEscritura } from '../../restricciones/domain/reglas.ts';
import { limites } from '../../restricciones/infra/http.ts';
import { type Context, Hono } from 'hono';
import { nowStamp } from '../../../shared/http.ts';
import { comprobarCuotaAlta } from '../../derechos/infra/repo.ts';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requireCatalogoComun, requirePermiso, tiene } from '../../../shared/acceso.ts';
import type { Permiso } from '../../usuarios/domain/roles.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { ApiException } from '../../../shared/errors.ts';
import { camposActivo, COLUMNAS_ACTIVO } from '../../activos/domain/reglas.ts';
import { CAMPOS_REPUESTO, leerCamposRepuesto } from '../../almacen/infra/http.ts';
import { elegirUnidad, leerUnidades } from '../../maestros/infra/http.ts';
import { buscarOpcion, leerFilas, numeroCelda, type Opcion, siNo } from '../domain/filas.ts';
import { aplicarCorrespondencia, type TipoCarga } from '../domain/correspondencia.ts';
import { correspondenciaDe, correspondencias } from './correspondencias.ts';

/**
 * Cargar máquinas y repuestos desde una hoja de cálculo. Con `validar: true` es una simulación: solo comprueba y da el
 * informe previo (qué filas fallan y por qué clase de problema). Sin él, si no falla ninguna, las crea todas, guarda la
 * importación y la concilia. Se monta en /api/importar.
 */
export const importar = new Hono<AppEnv>();
importar.route('/correspondencias', correspondencias);

type Resultado = OpResponse<'postImportarActivos'>;
type ErrorFila = Resultado['errores'][number];

/** Una columna de desplegable con un valor que no existe: es un problema de referencia, no del dato en sí. */
class ErrorReferencia extends ApiException {}

/** Qué clase de problema tiene una fila, para el informe previo: dato, duplicado o referencia. */
function clase(e: ApiException): ErrorFila['tipo'] {
  if (e instanceof ErrorReferencia) return 'referencia';
  return e.status === 409 ? 'duplicado' : 'dato';
}

/** Valida fila a fila; cada error lleva el número de fila de la hoja (la 1 es la de los títulos). */
function validarFilas<T>(
  filas: Record<string, unknown>[],
  leer: (f: Record<string, unknown>) => T,
  clave: (x: T) => string,
): { buenas: { fila: number; x: T }[]; errores: ErrorFila[] } {
  const buenas: { fila: number; x: T }[] = [];
  const errores: Resultado['errores'] = [];
  const vistos = new Map<string, number>();
  for (const [i, f] of filas.entries()) {
    const fila = i + 2;
    try {
      const x = leer(f);
      const k = clave(x).toUpperCase();
      const antes = vistos.get(k);
      if (antes !== undefined) {
        errores.push({ fila, tipo: 'duplicado', error: `El código ${clave(x)} ya está en la fila ${antes}` });
        continue;
      }
      vistos.set(k, fila);
      buenas.push({ fila, x });
    } catch (e) {
      if (!(e instanceof ApiException)) throw e;
      errores.push({ fila, tipo: clase(e), error: e.message });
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
  if (r.error) throw new ErrorReferencia(400, r.error);
  return r.id;
}

interface Carga {
  tipo: 'activos' | 'repuestos';
  tabla: string;
  validar: boolean;
  archivo: string;
  total: number;
  buenas: { fila: number; codigo: string }[];
  errores: ErrorFila[];
  correspondencia: Resultado['correspondencia'];
  sentencias: () => D1PreparedStatement[];
}

/**
 * Las filas de la carga, pasadas por la correspondencia si se pide una (ADR 0200): así un programa que migra puede
 * mandar sus filas tal como las exporta. Las columnas que no se usan se dicen en el informe.
 */
async function filasDe(
  c: Context<AppEnv>,
  tipo: TipoCarga,
  b: { filas?: unknown; correspondencia_id?: unknown },
): Promise<{ filas: Record<string, unknown>[]; correspondencia: Resultado['correspondencia'] }> {
  const filas = leerFilas(b.filas);
  const k = await correspondenciaDe(c, tipo, b.correspondencia_id);
  if (!k) return { filas, correspondencia: null };
  const r = aplicarCorrespondencia(tipo, filas, k);
  return { filas: r.filas, correspondencia: { id: k.id, nombre: k.nombre, sin_usar: r.sin_usar } };
}

/**
 * Termina una carga. Siempre devuelve el informe previo: cuántas filas están bien y qué problema tiene cada una, por
 * clase. Si se pide consolidar y no hay ningún problema, crea todas las fichas y la importación en un solo lote (D1
 * ejecuta cada lote en una transacción: o entran todas o ninguna). Después concilia: vuelve a buscar cada código
 * creado y dice si falta alguno.
 */
async function terminar(c: Context<AppEnv>, k: Carga): Promise<Resultado> {
  const db = c.env.DB;
  const u = c.get('user');
  const resumen = {
    datos: k.errores.filter((e) => e.tipo === 'dato').length,
    duplicados: k.errores.filter((e) => e.tipo === 'duplicado').length,
    referencias: k.errores.filter((e) => e.tipo === 'referencia').length,
  };
  const base = {
    total: k.total,
    validas: k.buenas.length,
    errores: k.errores,
    resumen,
    correspondencia: k.correspondencia,
  };
  if (k.validar || k.errores.length > 0) return { ...base, creadas: 0, importacion_id: null, conciliacion: null };
  const org = orgDe(u);
  const altas = JSON.stringify(k.buenas.map((b) => [b.fila, b.codigo]));
  // Dentro del lote, la importación recién creada es la última: el lote no deja entrar a otra petición en medio.
  const ultima = '(SELECT MAX(id) FROM importaciones)';
  const res = await db.batch([
    ...k.sentencias(),
    db
      .prepare(
        `INSERT INTO importaciones (organizacion_id, tipo, archivo, filas, creadas, creada, creada_por, correspondencia_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(org, k.tipo, k.archivo, k.total, k.buenas.length, nowStamp(), u.id, k.correspondencia?.id ?? null),
    db
      .prepare(
        `INSERT INTO importacion_altas (importacion_id, fila, codigo)
         SELECT ${ultima}, json_extract(value, '$[0]'), json_extract(value, '$[1]') FROM json_each(?)`,
      )
      .bind(altas),
    db.prepare(`SELECT ${ultima} AS id`),
  ]);
  const id = (res.at(-1)!.results[0] as { id: number }).id;
  // Conciliación posterior: lo que se ha creado tiene que estar, con el código de su fila.
  const codigos = JSON.stringify(k.buenas.map((b) => b.codigo));
  const { results } = await db
    .prepare(`SELECT codigo FROM ${k.tabla} WHERE codigo IN (SELECT value FROM json_each(?))`)
    .bind(codigos)
    .all<{ codigo: string }>();
  const hay = new Set(results.map((x) => x.codigo.toUpperCase()));
  const faltan = k.buenas.filter((b) => !hay.has(b.codigo.toUpperCase())).map((b) => b.codigo);
  await db
    .prepare('UPDATE importaciones SET encontradas = ? WHERE id = ?')
    .bind(k.buenas.length - faltan.length, id)
    .run();
  await auditar(c, {
    accion: 'importacion.consolidar',
    modulo: k.tipo === 'activos' ? 'activos' : 'almacen',
    objeto: `importacion:${String(id)}`,
    detalle: `${String(k.buenas.length)} ${k.tipo} desde ${k.archivo || 'una hoja'}${k.correspondencia ? ` con «${k.correspondencia.nombre}»` : ''}${faltan.length ? `; faltan ${String(faltan.length)}` : ''}`,
  }).run();
  return {
    ...base,
    creadas: k.buenas.length,
    importacion_id: id,
    conciliacion: { esperadas: k.buenas.length, encontradas: k.buenas.length - faltan.length, faltan },
  };
}

/** El nombre del archivo, si viene: solo para reconocer la carga en el historial. */
function nombreArchivo(v: unknown): string {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string' || v.length > 200) throw new ApiException(400, 'Nombre de archivo no válido');
  return v.trim();
}

/**
 * Columnas: codigo, nombre, clase (código o nombre de la clase de equipo), ubicacion (nombre o ruta), criticidad,
 * fabricante, modelo, anio, numero_serie, fecha_puesta_servicio, valor_reposicion, ciclo_ideal_s, notas,
 * titularidad, fecha_compra, coste_compra, serie_motivo.
 */
importar.post('/activos', async (c) => {
  requirePermiso(c, 'activos.editar');
  const db = c.env.DB;
  const b = await readOpBody<'postImportarActivos'>(c);
  const { filas, correspondencia } = await filasDe(c, 'activos', b);
  const [clases, ubis, existentes] = await Promise.all([
    db.prepare('SELECT id, codigo, nombre FROM tax_clases').all<Opcion & { id: number }>(),
    ubicaciones(db, orgDe(c.get('user'))),
    db.prepare('SELECT codigo FROM activos UNION SELECT codigo FROM activo_alias').all<{ codigo: string }>(),
  ]);
  const ocupados = new Set(existentes.results.map((a) => a.codigo.toUpperCase()));
  const conSerie = await db
    .prepare(
      "SELECT fabricante, numero_serie FROM activos WHERE organizacion_id = ? AND numero_serie <> '' AND estado <> 'baja'",
    )
    .bind(orgDe(c.get('user')))
    .all<{ fabricante: string; numero_serie: string }>();
  const series = new Set(conSerie.results.map((a) => `${a.fabricante}|${a.numero_serie}`.toLowerCase()));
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
          coste_compra: numeroCelda(f.coste_compra),
          ...{ responsable_id: null, operativo_id: null, vendedor_id: null },
          titularidad: typeof f.titularidad === 'string' ? f.titularidad.trim().toLowerCase() : '',
        }),
        null,
        l,
      );
      if (a.clase_id === null) throw new ApiException(400, 'Falta la clase de equipo');
      if (ocupados.has(a.codigo)) throw new ApiException(409, `Ya hay una máquina con el código ${a.codigo}`);
      const serie = `${a.fabricante}|${a.numero_serie}`.toLowerCase();
      if (a.numero_serie && !a.serie_motivo && series.has(serie))
        throw new ApiException(
          409,
          'Otra máquina tiene el mismo número de serie: si son dos distintas, di por qué en serie_motivo',
        );
      if (a.numero_serie) series.add(serie);
      return a;
    },
    (a) => a.codigo,
  );
  if (buenas.length)
    await comprobarCuotaAlta(db, orgDe(c.get('user')), 'maquinas', nowStamp().slice(0, 10), buenas.length);
  const r = await terminar(c, {
    tipo: 'activos',
    tabla: 'activos',
    validar: b.validar === true,
    archivo: nombreArchivo(b.archivo),
    total: filas.length,
    buenas: buenas.map(({ fila, x }) => ({ fila, codigo: x.codigo })),
    errores,
    correspondencia,
    sentencias: () =>
      buenas.map(({ x: a }) =>
        db
          .prepare(
            `INSERT INTO activos (${COLUMNAS_ACTIVO.join(', ')}, organizacion_id)
           VALUES (${COLUMNAS_ACTIVO.map(() => '?').join(', ')}, ?)`,
          )
          .bind(...COLUMNAS_ACTIVO.map((k) => a[k]), orgDe(c.get('user'))),
      ),
  });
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
  const { filas, correspondencia } = await filasDe(c, 'repuestos', b);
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
  const res = await terminar(c, {
    tipo: 'repuestos',
    tabla: 'repuestos',
    validar: b.validar === true,
    archivo: nombreArchivo(b.archivo),
    total: filas.length,
    buenas: buenas.map(({ fila, x }) => ({ fila, codigo: x.codigo })),
    errores,
    correspondencia,
    sentencias: () =>
      buenas.map(({ x: r }) =>
        db
          .prepare(
            `INSERT INTO repuestos (${CAMPOS_REPUESTO.join(', ')}, precio)
           VALUES (${CAMPOS_REPUESTO.map(() => '?').join(', ')}, ?)`,
          )
          .bind(...CAMPOS_REPUESTO.map((k) => r[k]), r.precio),
      ),
  });
  return reply<'postImportarRepuestos'>(c, res);
});

/** Las cargas consolidadas de la organización, las últimas primero, con su conciliación. */
importar.get('/historial', async (c) => {
  const u = c.get('user');
  if (!['activos.editar', 'almacen.gestionar'].some((p) => tiene(u, p as Permiso))) requirePermiso(c, 'activos.editar');
  const { results } = await c.env.DB.prepare(
    `SELECT i.id, i.tipo, i.archivo, i.filas, i.creadas, i.encontradas, i.creada, p.nombre AS creada_por,
            k.nombre AS correspondencia
       FROM importaciones i LEFT JOIN usuarios p ON p.id = i.creada_por
       LEFT JOIN correspondencias_importacion k ON k.id = i.correspondencia_id
      WHERE i.organizacion_id = ? ORDER BY i.id DESC LIMIT 100`,
  )
    .bind(orgDe(u))
    .all<OpResponse<'getImportarHistorial'>[number]>();
  return reply<'getImportarHistorial'>(c, results);
});
