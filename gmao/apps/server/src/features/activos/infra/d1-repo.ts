import { filtroActivos, orgDe } from '../../../shared/acceso.ts';
import type { OpResponse } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import type { SessionUser } from '../../../shared/user.ts';

/** Quién mira: su organización y, si los tiene, sus permisos por activo. */
type Ambito = Pick<SessionUser, 'org' | 'activos'>;

export type Activo = OpResponse<'getActivosById'>;

/** La ruta completa de cada ubicación («Nave 1 › Torneado»), para enseñarla junto a la máquina. */
const RUTAS = `WITH RECURSIVE ru (id, ruta) AS (
  SELECT id, nombre FROM ubicaciones WHERE padre_id IS NULL
  UNION ALL SELECT u.id, ru.ruta || ' › ' || u.nombre FROM ubicaciones u JOIN ru ON u.padre_id = ru.id)`;

const COLUMNAS = `a.id, a.codigo, a.nombre, a.clase_id, c.nombre AS clase, a.fabricante, a.modelo, a.anio, a.ubicacion_id,
  COALESCE(ru.ruta, '') AS ubicacion, a.criticidad, a.estado, a.horas_uso, a.notas, a.numero_serie,
  a.fecha_puesta_servicio, a.garantia_hasta, a.proveedor_id, pr.nombre AS proveedor, a.valor_reposicion,
  a.ciclo_ideal_s, a.consignacion, a.epis, a.padre_id, pa.codigo AS padre_codigo, a.centro_coste, a.modelo_id, a.version,
  a.responsable_id, um.nombre AS responsable, a.operativo_id, uo.nombre AS operativo, a.titularidad, a.fecha_compra,
  a.vendedor_id, pv.nombre AS vendedor, a.coste_compra, a.serie_motivo,
  a.titularidad_hasta, a.titularidad_notas, fi.foto_id, a.contador_desfase,
  (SELECT e.nivel FROM criticidad_evaluaciones e WHERE e.activo_id = a.id ORDER BY e.id DESC LIMIT 1) AS criticidad_nivel,
  (SELECT COUNT(*) FROM ordenes o WHERE o.activo_id = a.id AND o.estado NOT IN ('cerrada', 'cancelada')) AS ordenes_abiertas`;

const DESDE = `FROM activos a LEFT JOIN tax_clases c ON c.id = a.clase_id LEFT JOIN ru ON ru.id = a.ubicacion_id
  LEFT JOIN proveedores pr ON pr.id = a.proveedor_id LEFT JOIN activos pa ON pa.id = a.padre_id
  LEFT JOIN usuarios um ON um.id = a.responsable_id LEFT JOIN usuarios uo ON uo.id = a.operativo_id
  LEFT JOIN proveedores pv ON pv.id = a.vendedor_id
  LEFT JOIN activo_fichas fi ON fi.activo_id = a.id`;

export async function listarActivos(db: D1Database, u: Ambito): Promise<Activo[]> {
  const { results } = await db
    .prepare(`${RUTAS} SELECT ${COLUMNAS} ${DESDE} WHERE ${filtroActivos(u)} ORDER BY a.codigo`)
    .all<Activo>();
  return results;
}

/** Una máquina que la persona puede ver; si es de otra organización o no tiene permiso, como si no existiera. */
export async function buscarActivo(db: D1Database, id: number, u: Ambito): Promise<Activo> {
  return (
    (await db
      .prepare(`${RUTAS} SELECT ${COLUMNAS} ${DESDE} WHERE a.id = ? AND ${filtroActivos(u)}`)
      .bind(id)
      .first<Activo>()) ?? fail(404, 'Ese activo no existe')
  );
}

/** Por su código de ahora o, si nadie lo tiene, por uno que tuvo: una etiqueta QR antigua sigue sirviendo. */
export async function activoPorCodigo(db: D1Database, codigo: string, u: Ambito): Promise<Activo> {
  return (
    (await db
      .prepare(
        `${RUTAS} SELECT ${COLUMNAS} ${DESDE} WHERE a.id = COALESCE(
           (SELECT id FROM activos WHERE codigo = ?1), (SELECT activo_id FROM activo_alias WHERE codigo = ?1))
         AND ${filtroActivos(u)}`,
      )
      .bind(codigo.toUpperCase())
      .first<Activo>()) ?? fail(404, 'No hay ningún activo con ese código')
  );
}

export async function codigoLibre(db: D1Database, codigo: string, id = 0): Promise<void> {
  if (await db.prepare('SELECT 1 FROM activos WHERE codigo = ? AND id != ?').bind(codigo, id).first()) {
    fail(409, `Ya hay un activo con el código ${codigo}`);
  }
  if (await db.prepare('SELECT 1 FROM activo_alias WHERE codigo = ? AND activo_id != ?').bind(codigo, id).first())
    fail(409, `Otra máquina tuvo el código ${codigo} y su etiqueta sigue llevando a ella: elige otro`);
}

/**
 * La clase es obligatoria: de ella salen los elementos con los que se clasifican las averías. Una máquina de antes que
 * no la tiene se puede seguir guardando sin ella (`sinClase`).
 */
export async function claseExiste(db: D1Database, claseId: number | null, sinClase = false): Promise<void> {
  if (claseId === null) {
    if (!sinClase) fail(400, 'Falta la clase de equipo');
    return;
  }
  if (!(await db.prepare('SELECT 1 FROM tax_clases WHERE id = ?').bind(claseId).first())) {
    fail(400, 'Esa clase de equipo no existe');
  }
}

export async function ubicacionExiste(db: D1Database, id: number | null, u: Ambito): Promise<void> {
  if (
    id !== null &&
    !(await db.prepare('SELECT 1 FROM ubicaciones WHERE id = ? AND organizacion_id = ?').bind(id, orgDe(u)).first())
  ) {
    fail(400, 'Esa ubicación no existe: elígela de la lista');
  }
}

/**
 * La máquina de la que cuelga (árbol de activos) tiene que ser de la misma organización, y no puede ser ella misma
 * ni una de las que cuelgan de ella.
 */
export async function comprobarPadreActivo(db: D1Database, id: number, padre: number | null, u: Ambito) {
  if (padre === null) return;
  if (padre === id) fail(400, 'Una máquina no puede colgar de sí misma');
  const { results } = await db
    .prepare('SELECT id, padre_id FROM activos WHERE organizacion_id = ?')
    .bind(orgDe(u))
    .all<{ id: number; padre_id: number | null }>();
  if (!results.some((r) => r.id === padre)) fail(400, 'La máquina de la que cuelga no existe');
  const porId = new Map(results.map((r) => [r.id, r.padre_id]));
  const vistos = new Set<number>();
  for (let n: number | null | undefined = padre; n != null && !vistos.has(n); n = porId.get(n)) {
    if (n === id) fail(400, 'Una máquina no puede colgar de una de las suyas');
    vistos.add(n);
  }
}

/**
 * Dos máquinas del mismo fabricante con el mismo número de serie suelen ser la misma apuntada dos veces. Puede ser
 * correcto, pero entonces hay que decir por qué.
 */
export async function serieRepetida(
  db: D1Database,
  f: { numero_serie: string; fabricante: string; serie_motivo: string },
  id: number,
  u: Ambito,
): Promise<void> {
  if (!f.numero_serie) f.serie_motivo = '';
  if (!f.numero_serie || f.serie_motivo) return;
  const otra = await db
    .prepare(
      `SELECT a.codigo, ${filtroActivos(u)} AS visible FROM activos a
       WHERE a.organizacion_id = ? AND a.numero_serie = ? AND lower(a.fabricante) = lower(?) AND a.id <> ?
         AND a.estado <> 'baja' ORDER BY visible DESC LIMIT 1`,
    )
    .bind(orgDe(u), f.numero_serie, f.fabricante, id)
    .first<{ codigo: string; visible: number }>();
  if (otra)
    fail(
      409,
      `${otra.visible ? otra.codigo : 'Otra máquina'} tiene el mismo número de serie. Si son dos máquinas distintas, di por qué`,
    );
}

/** Existe y está en uso, o es el que ya tenía la máquina (`actual`) aunque se haya dado de baja. */
export async function centroCosteExiste(
  db: D1Database,
  codigo: string | null,
  actual: string | null = null,
): Promise<void> {
  if (
    codigo &&
    codigo !== actual &&
    !(await db.prepare('SELECT 1 FROM centros_coste WHERE codigo = ? AND activo = 1').bind(codigo).first())
  )
    fail(400, 'Ese centro de coste no existe');
}

/** Cómo se leen el sitio y la máquina de la que forma parte, para el historial. */
export async function nombresDe(
  db: D1Database,
  ubicacion: number | null,
  padre: number | null,
): Promise<{ ubicacion: string; conjunto: string }> {
  const n = await db
    .prepare(
      `${RUTAS} SELECT COALESCE((SELECT ruta FROM ru WHERE id = ?), '') AS ubicacion,
         COALESCE((SELECT codigo FROM activos WHERE id = ?), '') AS conjunto`,
    )
    .bind(ubicacion, padre)
    .first<{ ubicacion: string; conjunto: string }>();
  return n!;
}
