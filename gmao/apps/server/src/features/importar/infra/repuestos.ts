import { sqlSinonimos } from '../../maestros/infra/fichas.ts';
import type { Context } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { requireCatalogoComun, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type Cambio, diferencias } from '../../../shared/cambios.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { ApiException, fail } from '../../../shared/errors.ts';
import { optionalText } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { mensajeParecido } from '../../almacen/domain/parecidos.ts';
import { CAMPOS_REPUESTO, leerCamposRepuesto } from '../../almacen/infra/http.ts';
import { catalogo } from '../../almacen/infra/parecidos.ts';
import { elegirUnidad, leerUnidades } from '../../maestros/infra/http.ts';
import { numeroCelda, type Opcion, siNo } from '../domain/filas.ts';
import { MAX_CAMBIOS } from './cambiar.ts';
import { filasDe, nombreArchivo, opcion, terminar, validarFilas } from './carga.ts';

/** Cargar repuestos con una hoja y cambiar los que ya están (ADR 0186). */

type Campos = ReturnType<typeof leerCamposRepuesto>;
type Ficha = Record<(typeof CAMPOS_REPUESTO)[number], string | number | null> & {
  id: number;
  codigo: string;
  unidad: string;
  precio: number;
  proveedor: string | null;
  familia_nombre: string | null;
};
interface CambioDeRepuesto {
  antes: Ficha;
  nueva: Campos;
  cambios: Cambio[];
}

const TEXTOS = ['descripcion', 'fabricante', 'referencia_fabricante', 'referencia_proveedor', 'notas'] as const;
const NUMEROS = ['stock_minimo', 'stock_maximo', 'punto_pedido'] as const;
const NOMBRES = {
  ...{ descripcion: 'Descripción', clase: 'Clase', familia: 'Familia', unidad: 'Unidad', fabricante: 'Fabricante' },
  ...{ referencia_fabricante: 'Referencia del fabricante', proveedor: 'Proveedor' },
  ...{ referencia_proveedor: 'Referencia del proveedor', stock_minimo: 'Stock mínimo', stock_maximo: 'Stock máximo' },
  ...{ punto_pedido: 'Punto de pedido', critico: 'Crítico', notas: 'Notas' },
  ...{ epi: 'EPI', talla: 'Talla', vida_meses: 'Cada cuántos meses se cambia' },
};
const vacia = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && !v.trim());
const claseDe = (v: unknown) => (typeof v === 'string' ? v.trim().toLowerCase() : v);
const referencia = (r: { fabricante: unknown; referencia_fabricante: unknown }) =>
  `${String(r.fabricante)}|${String(r.referencia_fabricante)}`.toUpperCase();

/**
 * Columnas: codigo, descripcion, clase, familia (código o nombre), unidad, fabricante, referencia_fabricante, proveedor
 * (código o nombre), referencia_proveedor, precio, stock_minimo, stock_maximo, punto_pedido, critico (sí/no), notas y
 * parecido_motivo (en qué se diferencia, si se parece a otro: ADR 0180). Con `cambiar`, la fila de un repuesto que ya
 * está cambia lo que trae escrito: una celda vacía no borra nada.
 */
export async function cargarRepuestos(c: Context<AppEnv>) {
  requirePermiso(c, 'almacen.gestionar');
  requireCatalogoComun(c);
  const db = c.env.DB;
  const b = await readOpBody<'postImportarRepuestos'>(c);
  const { filas, correspondencia } = await filasDe(c, 'repuestos', b);
  const [familias, proveedores, unidades, existentes, parecidos, movidos] = await Promise.all([
    db
      .prepare(
        `SELECT codigo AS id, codigo, nombre, ${sqlSinonimos('familias', 'familias_repuesto.codigo')} AS otros FROM familias_repuesto WHERE activo = 1`,
      )
      .all<Opcion>(),
    db.prepare('SELECT id, codigo, nombre FROM proveedores WHERE activo = 1').all<Opcion>(),
    leerUnidades(db),
    db
      .prepare(
        `SELECT r.id, r.precio, ${CAMPOS_REPUESTO.map((k) => `r.${k}`).join(', ')}, p.nombre AS proveedor,
           f.nombre AS familia_nombre
         FROM repuestos r LEFT JOIN proveedores p ON p.id = r.proveedor_id
           LEFT JOIN familias_repuesto f ON f.codigo = r.familia`,
      )
      .all<Ficha>(),
    catalogo(db),
    b.cambiar === true
      ? db
          .prepare('SELECT id FROM repuestos r WHERE EXISTS (SELECT 1 FROM movimientos m WHERE m.repuesto_id = r.id)')
          .all<{ id: number }>()
      : { results: [] },
  ]);
  const porCodigo = new Map(existentes.results.map((r) => [r.codigo.toUpperCase(), r]));
  const refs = new Map(
    existentes.results.filter((r) => r.referencia_fabricante).map((r) => [referencia(r), r.codigo] as const),
  );
  const conMovimientos = new Set(movidos.results.map((m) => m.id));
  /** La misma pieza no está dos veces: la referencia del fabricante no se repite. */
  const referenciaLibre = (r: Campos) => {
    if (!r.referencia_fabricante) return;
    const otro = refs.get(referencia(r));
    if (otro !== undefined && otro !== r.codigo)
      throw new ApiException(
        409,
        `Ya hay un repuesto con la referencia ${r.referencia_fabricante} de ese fabricante: ${otro}`,
      );
    refs.set(referencia(r), r.codigo);
  };
  const precioDe = (v: unknown) => {
    const precio = Number(numeroCelda(v) ?? 0);
    if (!Number.isFinite(precio) || precio < 0 || precio > 1_000_000) throw new ApiException(400, 'Precio no válido');
    return precio;
  };

  /** Lo que cambia en uno que ya está. Lo que no se puede arrastrar sin más (unidad, precio) se dice en su fila. */
  const cambiosDe = (r: Ficha, f: Record<string, unknown>): CambioDeRepuesto => {
    if (!r.activo) fail(400, `El repuesto ${r.codigo} está retirado: no se cambia desde una hoja`);
    const trae = (k: string) => !vacia(f[k]);
    const escrito: Record<string, unknown> = {};
    for (const k of TEXTOS) if (trae(k)) escrito[k] = typeof f[k] === 'number' ? String(f[k]) : f[k];
    for (const k of NUMEROS) if (trae(k)) escrito[k] = numeroCelda(f[k]);
    if (trae('familia')) escrito.familia = opcion(f.familia, familias.results, 'familia');
    if (trae('proveedor')) escrito.proveedor_id = opcion(f.proveedor, proveedores.results, 'proveedor');
    if (trae('critico')) escrito.critico = siNo(f.critico);
    if (trae('clase')) escrito.clase = claseDe(f.clase);
    if (trae('unidad')) escrito.unidad = elegirUnidad(unidades, f.unidad, [r.unidad]);
    const nueva = leerCamposRepuesto({ ...r, critico: Boolean(r.critico), activo: true, ...escrito, ...fijos(r) });
    nueva.codigo = r.codigo;
    if (nueva.unidad !== r.unidad && conMovimientos.has(r.id))
      fail(400, `Ya tiene entradas o salidas en «${r.unidad}»: con otra unidad, sus cantidades no valdrían`);
    if (trae('precio') && Math.abs(precioDe(f.precio) - r.precio) >= 0.005)
      fail(400, 'El precio de uno que ya está lo calculan sus entradas: quita esa celda');
    referenciaLibre(nueva);
    const nombre = (l: readonly Opcion[], id: unknown, ya: string | null) => l.find((x) => x.id === id)?.nombre ?? ya;
    return {
      antes: r,
      nueva,
      cambios: diferencias(
        { ...r, familia: r.familia_nombre ?? r.familia },
        {
          ...nueva,
          familia:
            nueva.familia === r.familia
              ? (r.familia_nombre ?? r.familia)
              : nombre(familias.results, nueva.familia, null),
          proveedor:
            nueva.proveedor_id === r.proveedor_id ? r.proveedor : nombre(proveedores.results, nueva.proveedor_id, null),
        },
        NOMBRES,
      ),
    };
  };

  const { buenas: todas, errores } = validarFilas(
    filas,
    (f) => {
      const codigo = typeof f.codigo === 'number' ? String(f.codigo) : f.codigo;
      const ya = typeof codigo === 'string' ? porCodigo.get(codigo.trim().toUpperCase()) : undefined;
      if (ya && b.cambiar === true) {
        const x = cambiosDe(ya, f);
        return { ...x.nueva, precio: ya.precio, parecido_motivo: '', ya: x };
      }
      // La familia, el proveedor y la unidad salen de los que se acaban de leer: no hace falta buscarlos en cada fila.
      const r = leerCamposRepuesto({
        ...f,
        clase: vacia(f.clase) ? undefined : claseDe(f.clase),
        familia: opcion(f.familia, familias.results, 'familia'),
        proveedor_id: opcion(f.proveedor, proveedores.results, 'proveedor'),
        stock_minimo: numeroCelda(f.stock_minimo),
        stock_maximo: numeroCelda(f.stock_maximo),
        punto_pedido: numeroCelda(f.punto_pedido),
        critico: siNo(f.critico),
        activo: true,
      });
      r.unidad = elegirUnidad(unidades, r.unidad) || 'ud';
      if (porCodigo.has(r.codigo.toUpperCase()))
        throw new ApiException(409, `Ya hay un repuesto con el código ${r.codigo}`);
      const precio = precioDe(f.precio);
      const parecido_motivo = optionalText(f.parecido_motivo, 300);
      const otros = parecidos.buscar(r);
      referenciaLibre(r);
      if (otros.length && !parecido_motivo)
        throw new ApiException(409, `${mensajeParecido(otros.map((o) => o.x.codigo))} en la columna parecido_motivo`);
      // Las filas que vienen detrás también se comparan con esta.
      parecidos.poner({ ...r, id: 0, activo: 1 });
      return { ...r, precio, parecido_motivo: otros.length ? parecido_motivo : '', ya: null };
    },
    (r) => r.codigo,
  );
  const buenas = todas.filter(({ x }) => !x.ya);
  const estaban = todas.flatMap(({ fila, x }) => (x.ya ? [{ fila, ...x.ya }] : []));
  const cambian = estaban.filter((x) => x.cambios.length);
  if (cambian.length > MAX_CAMBIOS)
    fail(400, `Como mucho, ${String(MAX_CAMBIOS)} repuestos que cambian de una vez: divide la hoja`);
  const motivo = `De una hoja de cálculo${b.archivo ? `: ${nombreArchivo(b.archivo)}` : ''}`.slice(0, 300);
  const consolidar = b.validar !== true && !errores.length;
  const cambiar = consolidar ? await sentenciasCambiar(c, cambian, motivo) : [];
  const res = await terminar(c, {
    tipo: 'repuestos',
    buscar: (codigos) =>
      db.prepare('SELECT codigo FROM repuestos WHERE codigo IN (SELECT value FROM json_each(?))').bind(codigos),
    validar: b.validar === true,
    archivo: nombreArchivo(b.archivo),
    total: filas.length,
    buenas: buenas.map(({ fila, x }) => ({ fila, codigo: x.codigo })),
    estaban: estaban.map((x) => ({ fila: x.fila, codigo: x.antes.codigo, campos: x.cambios.map((k) => k.nombre) })),
    errores,
    correspondencia,
    sentencias: () => [
      ...cambiar,
      ...buenas.map(({ x: r }) =>
        db
          .prepare(
            `INSERT INTO repuestos (${CAMPOS_REPUESTO.join(', ')}, precio, parecido_motivo)
           VALUES (${CAMPOS_REPUESTO.map(() => '?').join(', ')}, ?, ?)`,
          )
          .bind(...CAMPOS_REPUESTO.map((k) => r[k]), r.precio, r.parecido_motivo),
      ),
    ],
  });
  return reply<'postImportarRepuestos'>(c, res);
}

/** Lo que la hoja no trae y se queda como está. */
const fijos = (r: Ficha) => ({
  revisar_al_recibir: Boolean(r.revisar_al_recibir),
  proxima_calibracion: r.proxima_calibracion,
  stock_critico: r.stock_critico,
});

/**
 * Todos de una vez, si nadie los ha tocado desde que se leyeron, con lo de antes y lo de después. El proveedor de la
 * ficha es el habitual en la lista de proveedores del repuesto, como al cambiarlo solo.
 */
async function sentenciasCambiar(
  c: Context<AppEnv>,
  cambian: readonly CambioDeRepuesto[],
  motivo: string,
): Promise<D1PreparedStatement[]> {
  if (!cambian.length) return [];
  const db = c.env.DB;
  const lote = JSON.stringify(cambian.map((x) => ({ ...x.nueva, id: x.antes.id })));
  const antes = JSON.stringify(cambian.map((x) => x.antes));
  const conProveedor = cambian.filter(
    ({ antes: a, nueva: n }) =>
      n.proveedor_id !== null &&
      (n.proveedor_id !== a.proveedor_id || n.referencia_proveedor !== a.referencia_proveedor),
  );
  const ids = JSON.stringify(conProveedor.map((x) => x.antes.id));
  const { results: hay } = await db
    .prepare(
      `SELECT id, repuesto_id, proveedor_id FROM repuesto_proveedores
       WHERE repuesto_id IN (SELECT value FROM json_each(?)) ORDER BY habitual DESC, id`,
    )
    .bind(ids)
    .all<{ id: number; repuesto_id: number; proveedor_id: number }>();
  const habitual = JSON.stringify(
    conProveedor.map(({ antes: a, nueva: n }) => ({
      ...{ repuesto: a.id, proveedor: n.proveedor_id, referencia: n.referencia_proveedor },
      ...{ marca: n.fabricante, del_fabricante: n.referencia_fabricante },
      fila: hay.find((h) => h.repuesto_id === a.id && h.proveedor_id === n.proveedor_id)?.id ?? null,
    })),
  );
  return [
    exigir(
      db,
      `NOT EXISTS (SELECT 1 FROM json_each(?) j LEFT JOIN repuestos r ON r.id = j.value ->> 'id'
         WHERE ${CAMPOS_REPUESTO.map((k) => `r.${k} IS NOT j.value ->> '${k}'`).join(' OR ')})`,
      antes,
    ),
    db
      .prepare(
        `UPDATE repuestos SET ${CAMPOS_REPUESTO.map((k) => `${k} = j.value ->> '${k}'`).join(', ')}
         FROM json_each(?) j WHERE repuestos.id = j.value ->> 'id'`,
      )
      .bind(lote),
    db
      .prepare(
        'UPDATE repuesto_proveedores SET habitual = 0 WHERE repuesto_id IN (SELECT value FROM json_each(?)) AND habitual = 1',
      )
      .bind(ids),
    db
      .prepare(
        `UPDATE repuesto_proveedores SET habitual = 1, referencia_proveedor = j.value ->> 'referencia'
         FROM json_each(?) j WHERE repuesto_proveedores.id = j.value ->> 'fila'`,
      )
      .bind(habitual),
    db
      .prepare(
        `INSERT INTO repuesto_proveedores (repuesto_id, proveedor_id, marca, referencia_fabricante,
           referencia_proveedor, habitual)
         SELECT value ->> 'repuesto', value ->> 'proveedor', value ->> 'marca', value ->> 'del_fabricante',
           value ->> 'referencia', 1 FROM json_each(?) WHERE value ->> 'fila' IS NULL`,
      )
      .bind(habitual),
    ...cambian.map((x) =>
      auditar(c, {
        ...{ accion: 'repuesto.cambio', modulo: 'almacen', objeto: `repuesto:${String(x.antes.id)}` },
        ...{ motivo, cambios: x.cambios, detalle: x.antes.codigo },
      }),
    ),
  ];
}
