import { comprobarEscritura } from '../../restricciones/domain/reglas.ts';
import { limites } from '../../restricciones/infra/http.ts';
import { Hono } from 'hono';
import { nowStamp } from '../../../shared/http.ts';
import { comprobarCuotaAlta } from '../../derechos/infra/repo.ts';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requireCatalogoComun, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { ApiException, fail } from '../../../shared/errors.ts';
import { optionalText } from '../../../shared/http.ts';
import { camposActivo, COLUMNAS_ACTIVO } from '../../activos/domain/reglas.ts';
import { CAMPOS_REPUESTO, leerCamposRepuesto } from '../../almacen/infra/http.ts';
import { elegirUnidad, leerUnidades } from '../../maestros/infra/http.ts';
import { listarActivos } from '../../activos/infra/d1-repo.ts';
import { numeroCelda, type Opcion, siNo } from '../domain/filas.ts';
import { CARGAS, TIPOS_CARGA } from '../domain/correspondencia.ts';
import { cambiosDeHoja, MAX_CAMBIOS, sentenciasCambiar, serieDeOtra } from './cambiar.ts';
import { filasDe, nombreArchivo, opcion, terminar, validarFilas } from './carga.ts';
import { correspondencias } from './correspondencias.ts';
import { mensajeParecido } from '../../almacen/domain/parecidos.ts';
import { catalogo } from '../../almacen/infra/parecidos.ts';
import { cargarPersonas } from './personas.ts';
import { cargarPlanes } from './planes.ts';

/**
 * Cargar máquinas, repuestos, planes y personas desde una hoja de cálculo. Con `validar: true` es una simulación: solo comprueba y da el
 * informe previo (qué filas fallan y por qué clase de problema). Sin él, si no falla ninguna, las crea todas, guarda la
 * importación y la concilia. Se monta en /api/importar.
 */
export const importar = new Hono<AppEnv>();
importar.route('/correspondencias', correspondencias);
importar.post('/planes', cargarPlanes);
importar.post('/personas', cargarPersonas);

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

/**
 * Columnas: codigo, nombre, clase (código o nombre de la clase de equipo), ubicacion (nombre o ruta), criticidad,
 * fabricante, modelo, anio, numero_serie, fecha_puesta_servicio, valor_reposicion, ciclo_ideal_s, notas,
 * titularidad, fecha_compra, coste_compra, serie_motivo. Con `cambiar`, la fila de una máquina que ya está cambia lo que
 * trae escrito: una celda vacía no borra nada (ADR 0175).
 */
importar.post('/activos', async (c) => {
  requirePermiso(c, 'activos.editar');
  const db = c.env.DB;
  const b = await readOpBody<'postImportarActivos'>(c);
  const { filas, correspondencia } = await filasDe(c, 'activos', b);
  const cambiar = b.cambiar === true;
  const [clases, ubis, existentes, estan] = await Promise.all([
    db.prepare('SELECT id, codigo, nombre FROM tax_clases').all<Opcion & { id: number }>(),
    ubicaciones(db, orgDe(c.get('user'))),
    db.prepare('SELECT codigo FROM activos UNION SELECT codigo FROM activo_alias').all<{ codigo: string }>(),
    cambiar ? listarActivos(db, c.get('user')) : [],
  ]);
  const ocupados = new Set(existentes.results.map((a) => a.codigo.toUpperCase()));
  const porCodigo = new Map(estan.map((a) => [a.codigo.toUpperCase(), a]));
  const conSerie = await db
    .prepare(
      "SELECT fabricante, numero_serie FROM activos WHERE organizacion_id = ? AND numero_serie <> '' AND estado <> 'baja'",
    )
    .bind(orgDe(c.get('user')))
    .all<{ fabricante: string; numero_serie: string }>();
  const series = new Set(conSerie.results.map((a) => `${a.fabricante}|${a.numero_serie}`.toLowerCase()));
  // Un campo restringido (ADR 0031) solo se carga si se puede cambiar.
  const l = await limites(db, c.get('user'), 'activos');
  const motivo = `De una hoja de cálculo${b.archivo ? `: ${nombreArchivo(b.archivo)}` : ''}`.slice(0, 300);
  const { buenas: todas, errores } = validarFilas(
    filas,
    (f) => {
      const codigo = typeof f.codigo === 'number' ? String(f.codigo) : f.codigo;
      const ya = typeof codigo === 'string' ? porCodigo.get(codigo.trim().toUpperCase()) : undefined;
      if (ya) {
        const x = cambiosDeHoja(ya, f, { clases: clases.results, ubis, l });
        const serie = `${x.nueva.fabricante}|${x.nueva.numero_serie}`.toLowerCase();
        const otra = serie !== `${ya.fabricante}|${ya.numero_serie}`.toLowerCase();
        if (x.nueva.numero_serie && otra && !x.nueva.serie_motivo && series.has(serie)) throw serieDeOtra();
        if (x.nueva.numero_serie) series.add(serie);
        return { ...x.nueva, ya: x };
      }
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
      if (a.numero_serie && !a.serie_motivo && series.has(serie)) throw serieDeOtra();
      if (a.numero_serie) series.add(serie);
      return { ...a, ya: null };
    },
    (a) => a.codigo,
  );
  const buenas = todas.filter(({ x }) => !x.ya);
  const estaban = todas.flatMap(({ fila, x }) => (x.ya ? [{ fila, ...x.ya }] : []));
  const cambian = estaban.filter((x) => x.cambios.length);
  if (cambian.length > MAX_CAMBIOS)
    fail(400, `Como mucho, ${String(MAX_CAMBIOS)} máquinas que cambian de una vez: divide la hoja`);
  if (buenas.length)
    await comprobarCuotaAlta(db, orgDe(c.get('user')), 'maquinas', nowStamp().slice(0, 10), buenas.length);
  const r = await terminar(c, {
    tipo: 'activos',
    buscar: (codigos) =>
      db.prepare('SELECT codigo FROM activos WHERE codigo IN (SELECT value FROM json_each(?))').bind(codigos),
    validar: b.validar === true,
    archivo: nombreArchivo(b.archivo),
    total: filas.length,
    buenas: buenas.map(({ fila, x }) => ({ fila, codigo: x.codigo })),
    estaban: estaban.map((x) => ({ fila: x.fila, codigo: x.antes.codigo, campos: x.cambios.map((k) => k.nombre) })),
    errores,
    correspondencia,
    sentencias: () => [
      ...sentenciasCambiar(c, cambian, motivo),
      ...buenas.map(({ x: a }) =>
        db
          .prepare(
            `INSERT INTO activos (${COLUMNAS_ACTIVO.join(', ')}, organizacion_id)
           VALUES (${COLUMNAS_ACTIVO.map(() => '?').join(', ')}, ?)`,
          )
          .bind(...COLUMNAS_ACTIVO.map((k) => a[k]), orgDe(c.get('user'))),
      ),
    ],
  });
  return reply<'postImportarActivos'>(c, r);
});

/**
 * Columnas: codigo, descripcion, familia (código o nombre), unidad, fabricante, referencia_fabricante, proveedor
 * (código o nombre), referencia_proveedor, precio, stock_minimo, stock_maximo, punto_pedido, critico (sí/no), notas y
 * parecido_motivo (en qué se diferencia, si se parece a otro: ADR 0180).
 */
importar.post('/repuestos', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  requireCatalogoComun(c);
  const db = c.env.DB;
  const b = await readOpBody<'postImportarRepuestos'>(c);
  const { filas, correspondencia } = await filasDe(c, 'repuestos', b);
  const [familias, proveedores, unidades, existentes, parecidos] = await Promise.all([
    db.prepare('SELECT codigo AS id, codigo, nombre FROM familias_repuesto WHERE activo = 1').all<Opcion>(),
    db.prepare('SELECT id, codigo, nombre FROM proveedores WHERE activo = 1').all<Opcion>(),
    leerUnidades(db),
    db.prepare('SELECT codigo, fabricante, referencia_fabricante FROM repuestos').all<{
      codigo: string;
      fabricante: string;
      referencia_fabricante: string;
    }>(),
    catalogo(db),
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
      const parecido_motivo = optionalText(f.parecido_motivo, 300);
      const otros = parecidos.buscar(r);
      if (otros.length && !parecido_motivo)
        throw new ApiException(409, `${mensajeParecido(otros.map((o) => o.x.codigo))} en la columna parecido_motivo`);
      // Las filas que vienen detrás también se comparan con esta.
      parecidos.poner({ ...r, id: 0, activo: 1 });
      return { ...r, precio, parecido_motivo: otros.length ? parecido_motivo : '' };
    },
    (r) => r.codigo,
  );
  const res = await terminar(c, {
    tipo: 'repuestos',
    buscar: (codigos) =>
      db.prepare('SELECT codigo FROM repuestos WHERE codigo IN (SELECT value FROM json_each(?))').bind(codigos),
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
            `INSERT INTO repuestos (${CAMPOS_REPUESTO.join(', ')}, precio, parecido_motivo)
           VALUES (${CAMPOS_REPUESTO.map(() => '?').join(', ')}, ?, ?)`,
          )
          .bind(...CAMPOS_REPUESTO.map((k) => r[k]), r.precio, r.parecido_motivo),
      ),
  });
  return reply<'postImportarRepuestos'>(c, res);
});

/** Las cargas consolidadas de la organización, las últimas primero, con su conciliación. */
importar.get('/historial', async (c) => {
  const u = c.get('user');
  if (!TIPOS_CARGA.some((t) => tiene(u, CARGAS[t].permiso))) requirePermiso(c, 'activos.editar');
  const { results } = await c.env.DB.prepare(
    `SELECT i.id, i.tipo, i.archivo, i.filas, i.creadas, i.cambiadas, i.encontradas, i.creada, p.nombre AS creada_por,
            k.nombre AS correspondencia
       FROM importaciones i LEFT JOIN usuarios p ON p.id = i.creada_por
       LEFT JOIN correspondencias_importacion k ON k.id = i.correspondencia_id
      WHERE i.organizacion_id = ? ORDER BY i.id DESC LIMIT 100`,
  )
    .bind(orgDe(u))
    .all<OpResponse<'getImportarHistorial'>[number]>();
  return reply<'getImportarHistorial'>(c, results);
});
