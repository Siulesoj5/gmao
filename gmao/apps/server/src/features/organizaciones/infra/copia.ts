import { fail } from '../../../shared/errors.ts';
import { codigoEnPrueba, comprobarCopia, type OrgCopia } from '../domain/copia.ts';

/** Cuántas filas se han copiado de cada cosa. */
export interface Copiado {
  ubicaciones: number;
  activos: number;
  almacenes: number;
  existencias: number;
  planes: number;
  puntos: number;
}

const ACTIVO = `nombre, clase_id, fabricante, modelo, anio, criticidad, estado, horas_uso, contador_desfase, notas, numero_serie,
  fecha_puesta_servicio, garantia_hasta, proveedor_id, valor_reposicion, consignacion, epis, ciclo_ideal_s, centro_coste,
  modelo_id, titularidad, fecha_compra, vendedor_id, coste_compra, serie_motivo, titularidad_hasta, titularidad_notas`;
const PLAN = `titulo, instrucciones, especialidad, frecuencia_tipo, frecuencia_valor, ultima_fecha, ultimas_horas, activo,
  gama_id, tipo_inspeccion, proveedor_id, coste_servicio, cada_horas, fija, dia_mes, antelacion_dias, margen_dias, aplazado_a, emision, origen,
  evita, plantilla_id, plantilla_revision`;
const PUNTO = `elemento_id, nombre, magnitud, sentido, valor_alerta, valor_alarma, frecuencia_dias, antelacion_dias,
  especialidad, instrucciones, activo, alerta_contraria, alarma_contraria, muestras`;
const COMPONENTE = `elemento_id, repuesto_id, nombre, numero_serie, montado, horas_montaje, horas_previas, notas`;

/**
 * Copia los datos maestros de una organización real a su entorno de prueba: ubicaciones, máquinas (con su árbol,
 * riesgos, habilitaciones que piden y repuestos), almacenes con sus existencias, planes preventivos, puntos de medida,
 * las piezas montadas y los módulos y ajustes propios. No se copian personas (datos personales), órdenes, medidas ni pedidos.
 *
 * Va todo en un único lote, que D1 hace en una transacción: o se copia todo o nada. Las referencias se rehacen con
 * `copia_de` (la fila de la que viene cada copia). Los códigos llevan el sufijo del entorno (ver domain/copia.ts).
 */
export async function copiarAPrueba(
  db: D1Database,
  origen: OrgCopia,
  destino: OrgCopia,
  transferencia?: number,
): Promise<Copiado> {
  comprobarCopia(origen, destino);
  const lotes = await db.batch(sentenciasCopia(db, origen.id, destino.id, transferencia));
  const n = (i: number) => Number(lotes[i]?.meta.changes ?? 0);
  // Las posiciones son las de `sentenciasCopia`: 0 ubicaciones, 2 máquinas, 9 almacenes, 10 existencias, 11 planes y
  // 12 puntos de medida.
  return { ubicaciones: n(0), activos: n(2), almacenes: n(9), existencias: n(10), planes: n(11), puntos: n(12) };
}

/**
 * Las sentencias de la copia. Sin transferencia es la copia inicial, al crear el entorno. Con transferencia es una
 * ampliación: solo copia lo que aún no tiene copia en el destino (ubicaciones, máquinas y almacenes nuevos, con lo
 * suyo), marca cada copia con la transferencia y no toca los módulos ni los ajustes, que en la prueba pueden haberse
 * cambiado a propósito. Las primeras sentencias van en el mismo orden en los dos casos (ver `copiarAPrueba`).
 */
function sentenciasCopia(db: D1Database, o: number, d: number, transferencia?: number): D1PreparedStatement[] {
  const t = transferencia === undefined ? 'NULL' : String(transferencia);
  /** Que la fila `x` de origen aún no tenga copia en el destino. */
  const sinCopia = (tabla: string, x: string) =>
    `NOT EXISTS (SELECT 1 FROM ${tabla} n WHERE n.organizacion_id = ${d} AND n.copia_de = ${x}.id)`;
  /** Las copias que hace esta transferencia (o la copia inicial). */
  const deEsta = `organizacion_id = ${d} AND transferencia_id IS ${t}`;
  // El sufijo se calcula igual que en codigoEnPrueba: «-P<id>», recortando el código para que quepa.
  const sufijo = codigoEnPrueba('', d).length;
  const codigo = (max: number) => `substr(codigo, 1, ${max - sufijo}) || '-P${d}'`;
  const nuevaUbicacion = (col: string) =>
    `(SELECT n.id FROM ubicaciones n WHERE n.organizacion_id = ${d} AND n.copia_de = ${col})`;
  const nuevoActivo = (col: string) =>
    `(SELECT n.id FROM activos n WHERE n.organizacion_id = ${d} AND n.copia_de = ${col})`;
  const nuevoAlmacen = (col: string) =>
    `(SELECT n.id FROM almacenes n WHERE n.organizacion_id = ${d} AND n.copia_de = ${col})`;
  // Lo que cuelga de una máquina se copia solo para las máquinas que copia esta transferencia.
  const deOrigen = `IN (SELECT copia_de FROM activos WHERE ${deEsta})`;

  return [
    // Ubicaciones: primero colgando de las de origen (así no chocan nombres iguales de sitios distintos) y luego se
    // cuelgan de sus copias.
    db.prepare(
      `INSERT INTO ubicaciones (nombre, padre_id, descripcion, tipo, activo, organizacion_id, copia_de, transferencia_id)
       SELECT nombre, padre_id, descripcion, tipo, activo, ${d}, id, ${t} FROM ubicaciones x
       WHERE organizacion_id = ${o} AND ${sinCopia('ubicaciones', 'x')}`,
    ),
    db.prepare(`UPDATE ubicaciones SET padre_id = ${nuevaUbicacion('ubicaciones.padre_id')} WHERE ${deEsta}`),
    db.prepare(
      `INSERT INTO activos (codigo, ${ACTIVO}, ubicacion_id, padre_id, organizacion_id, copia_de, transferencia_id)
       SELECT ${codigo(40)}, ${ACTIVO}, ${nuevaUbicacion('x.ubicacion_id')}, padre_id, ${d}, id, ${t}
       FROM activos x WHERE organizacion_id = ${o} AND ${sinCopia('activos', 'x')}`,
    ),
    db.prepare(`UPDATE activos SET padre_id = ${nuevoActivo('activos.padre_id')} WHERE ${deEsta}`),
    db.prepare(
      `INSERT INTO activo_riesgos (activo_id, riesgo)
       SELECT ${nuevoActivo('x.activo_id')}, x.riesgo FROM activo_riesgos x WHERE x.activo_id ${deOrigen}`,
    ),
    db.prepare(
      `INSERT INTO activo_habilitaciones (activo_id, tipo)
       SELECT ${nuevoActivo('x.activo_id')}, x.tipo FROM activo_habilitaciones x WHERE x.activo_id ${deOrigen}`,
    ),
    db.prepare(
      `INSERT INTO plantillas_tecnicas (organizacion_id, clase_id, version, campos, motivo)
       SELECT ${d}, clase_id, version, campos, motivo FROM plantillas_tecnicas x WHERE organizacion_id = ${o}
       AND NOT EXISTS (SELECT 1 FROM plantillas_tecnicas n WHERE n.organizacion_id = ${d} AND n.clase_id = x.clase_id
         AND n.version = x.version)`,
    ),
    db.prepare(
      `INSERT INTO activo_atributos (activo_id, clave, tipo, unidad, nombre, estado, valor)
       SELECT ${nuevoActivo('x.activo_id')}, x.clave, x.tipo, x.unidad, x.nombre, x.estado, x.valor
       FROM activo_atributos x WHERE x.activo_id ${deOrigen}`,
    ),
    db.prepare(
      `INSERT INTO repuestos_activos (repuesto_id, activo_id, cantidad, posicion, funcion, notas)
       SELECT x.repuesto_id, ${nuevoActivo('x.activo_id')}, x.cantidad, x.posicion, x.funcion, x.notas FROM repuestos_activos x
       WHERE x.activo_id ${deOrigen}`,
    ),
    db.prepare(
      `INSERT INTO almacenes (codigo, nombre, ubicacion_id, activo, tipo, propietario_id, temp_min, temp_max, peligros, organizacion_id,
         copia_de, transferencia_id)
       SELECT ${codigo(20)}, nombre, ${nuevaUbicacion('x.ubicacion_id')}, activo, tipo, propietario_id, temp_min, temp_max, peligros,
         ${d}, id, ${t} FROM almacenes x WHERE organizacion_id = ${o} AND ${sinCopia('almacenes', 'x')}`,
    ),
    db.prepare(
      `INSERT INTO existencias (repuesto_id, almacen_id, cantidad, hueco, cabe)
       SELECT e.repuesto_id, ${nuevoAlmacen('e.almacen_id')}, e.cantidad, e.hueco, e.cabe FROM existencias e
       WHERE e.almacen_id IN (SELECT copia_de FROM almacenes WHERE ${deEsta})`,
    ),
    db.prepare(
      `INSERT INTO planes (activo_id, ${PLAN})
       SELECT ${nuevoActivo('p.activo_id')}, ${PLAN} FROM planes p WHERE p.activo_id ${deOrigen}`,
    ),
    db.prepare(
      `INSERT INTO puntos_medida (activo_id, ${PUNTO})
       SELECT ${nuevoActivo('p.activo_id')}, ${PUNTO} FROM puntos_medida p WHERE p.activo_id ${deOrigen}`,
    ),
    // Solo las piezas que lleva puestas ahora: las que se quitaron son historial, como las órdenes.
    db.prepare(
      `INSERT INTO componentes (activo_id, ${COMPONENTE})
       SELECT ${nuevoActivo('x.activo_id')}, ${COMPONENTE} FROM componentes x
       WHERE x.desmontado IS NULL AND x.activo_id ${deOrigen}`,
    ),
    ...(transferencia === undefined
      ? [
          db.prepare(
            `INSERT OR REPLACE INTO organizacion_modulos (organizacion_id, modulo, activo)
             SELECT ${d}, modulo, activo FROM organizacion_modulos WHERE organizacion_id = ${o}`,
          ),
          db.prepare(
            `INSERT OR REPLACE INTO organizacion_ajustes (organizacion_id, clave, valor)
             SELECT ${d}, clave, valor FROM organizacion_ajustes WHERE organizacion_id = ${o}`,
          ),
        ]
      : []),
    db.prepare(
      `INSERT OR IGNORE INTO ubicacion_tipos (organizacion_id, codigo, nombre, nivel, activo)
       SELECT ${d}, codigo, nombre, nivel, activo FROM ubicacion_tipos WHERE organizacion_id = ${o}`,
    ),
    db.prepare(`UPDATE organizaciones SET copiado = datetime('now') WHERE id = ${d}`),
  ];
}

/**
 * El manifiesto de una ampliación: cuánto de cada cosa copiaría ahora, sin copiar nada. Cuenta lo de origen que aún no
 * tiene copia en el destino y, de las máquinas y almacenes nuevos, lo que cuelga de ellos.
 */
export async function manifiestoAmpliacion(db: D1Database, o: number, d: number): Promise<Copiado> {
  const sinCopia = (tabla: string) =>
    `SELECT x.id FROM ${tabla} x WHERE x.organizacion_id = ${o}
       AND NOT EXISTS (SELECT 1 FROM ${tabla} n WHERE n.organizacion_id = ${d} AND n.copia_de = x.id)`;
  const fila = await db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM (${sinCopia('ubicaciones')})) AS ubicaciones,
         (SELECT COUNT(*) FROM (${sinCopia('activos')})) AS activos,
         (SELECT COUNT(*) FROM (${sinCopia('almacenes')})) AS almacenes,
         (SELECT COUNT(*) FROM existencias WHERE almacen_id IN (${sinCopia('almacenes')})) AS existencias,
         (SELECT COUNT(*) FROM planes WHERE activo_id IN (${sinCopia('activos')})) AS planes,
         (SELECT COUNT(*) FROM puntos_medida WHERE activo_id IN (${sinCopia('activos')})) AS puntos`,
    )
    .first<Copiado>();
  return fila!;
}

/** Lo que hay en el destino copiado por una transferencia, para conciliarla con su manifiesto. */
export async function copiadoPor(db: D1Database, d: number, transferencia: number): Promise<Copiado> {
  const de = (tabla: string) =>
    `SELECT id FROM ${tabla} WHERE organizacion_id = ${d} AND transferencia_id = ${transferencia}`;
  const fila = await db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM (${de('ubicaciones')})) AS ubicaciones,
         (SELECT COUNT(*) FROM (${de('activos')})) AS activos,
         (SELECT COUNT(*) FROM (${de('almacenes')})) AS almacenes,
         (SELECT COUNT(*) FROM existencias WHERE almacen_id IN (${de('almacenes')})) AS existencias,
         (SELECT COUNT(*) FROM planes WHERE activo_id IN (${de('activos')})) AS planes,
         (SELECT COUNT(*) FROM puntos_medida WHERE activo_id IN (${de('activos')})) AS puntos`,
    )
    .first<Copiado>();
  return fila!;
}

/**
 * Deshacer una ampliación: borra del destino lo que copió, solo si nadie ha trabajado con ello (órdenes, lecturas o
 * movimientos de almacén). Lo que cuelga de las máquinas se borra con ellas.
 */
export async function deshacerAmpliacion(db: D1Database, d: number, transferencia: number): Promise<void> {
  const de = (tabla: string) =>
    `SELECT id FROM ${tabla} WHERE organizacion_id = ${d} AND transferencia_id = ${transferencia}`;
  const usado = await db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM ordenes WHERE activo_id IN (${de('activos')}))
       + (SELECT COUNT(*) FROM lecturas WHERE punto_id IN (SELECT id FROM puntos_medida WHERE activo_id IN (${de('activos')})))
       + (SELECT COUNT(*) FROM movimientos WHERE almacen_id IN (${de('almacenes')})) AS n`,
    )
    .first<number>('n');
  if (usado) fail(409, 'Ya se ha trabajado en la prueba con lo que copió: no se puede deshacer');
  try {
    await db.batch([
      db.prepare(`DELETE FROM existencias WHERE almacen_id IN (${de('almacenes')})`),
      db.prepare(`DELETE FROM almacenes WHERE organizacion_id = ${d} AND transferencia_id = ${transferencia}`),
      db.prepare(`DELETE FROM activos WHERE organizacion_id = ${d} AND transferencia_id = ${transferencia}`),
      db.prepare(`DELETE FROM ubicaciones WHERE organizacion_id = ${d} AND transferencia_id = ${transferencia}`),
    ]);
  } catch (e) {
    // Algo de fuera de la transferencia apunta a lo copiado (una máquina nueva de la prueba en una ubicación copiada…).
    if (e instanceof Error && /FOREIGN KEY/i.test(e.message))
      fail(409, 'En la prueba hay datos que dependen de lo que copió: no se puede deshacer');
    throw e;
  }
}
