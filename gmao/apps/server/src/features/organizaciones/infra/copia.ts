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
  modelo_id`;
const PLAN = `titulo, instrucciones, especialidad, frecuencia_tipo, frecuencia_valor, ultima_fecha, ultimas_horas, activo,
  gama_id, tipo_inspeccion, proveedor_id, cada_horas, fija, dia_mes, antelacion_dias, margen_dias, aplazado_a, origen,
  evita`;
const PUNTO = `elemento_id, nombre, magnitud, sentido, valor_alerta, valor_alarma, frecuencia_dias, antelacion_dias,
  especialidad, instrucciones, activo`;
const COMPONENTE = `elemento_id, repuesto_id, nombre, numero_serie, montado, horas_montaje, horas_previas, notas`;

/**
 * Copia los datos maestros de una organización real a su entorno de prueba: ubicaciones, máquinas (con su árbol,
 * riesgos, habilitaciones que piden y repuestos), almacenes con sus existencias, planes preventivos, puntos de medida,
 * las piezas montadas y los módulos y ajustes propios. No se copian personas (datos personales), órdenes, medidas ni pedidos.
 *
 * Va todo en un único lote, que D1 hace en una transacción: o se copia todo o nada. Las referencias se rehacen con
 * `copia_de` (la fila de la que viene cada copia). Los códigos llevan el sufijo del entorno (ver domain/copia.ts).
 */
export async function copiarAPrueba(db: D1Database, origen: OrgCopia, destino: OrgCopia): Promise<Copiado> {
  comprobarCopia(origen, destino);
  const o = origen.id;
  const d = destino.id;
  // El sufijo se calcula igual que en codigoEnPrueba: «-P<id>», recortando el código para que quepa.
  const sufijo = codigoEnPrueba('', d).length;
  const codigo = (max: number) => `substr(codigo, 1, ${max - sufijo}) || '-P${d}'`;
  const nuevaUbicacion = (col: string) =>
    `(SELECT n.id FROM ubicaciones n WHERE n.organizacion_id = ${d} AND n.copia_de = ${col})`;
  const nuevoActivo = (col: string) =>
    `(SELECT n.id FROM activos n WHERE n.organizacion_id = ${d} AND n.copia_de = ${col})`;
  const nuevoAlmacen = (col: string) =>
    `(SELECT n.id FROM almacenes n WHERE n.organizacion_id = ${d} AND n.copia_de = ${col})`;
  const deOrigen = `IN (SELECT id FROM activos WHERE organizacion_id = ${o})`;

  const lotes = await db.batch([
    // Ubicaciones: primero colgando de las de origen (así no chocan nombres iguales de sitios distintos) y luego se
    // cuelgan de sus copias.
    db.prepare(
      `INSERT INTO ubicaciones (nombre, padre_id, descripcion, activo, organizacion_id, copia_de)
       SELECT nombre, padre_id, descripcion, activo, ${d}, id FROM ubicaciones WHERE organizacion_id = ${o}`,
    ),
    db.prepare(
      `UPDATE ubicaciones SET padre_id = ${nuevaUbicacion('ubicaciones.padre_id')} WHERE organizacion_id = ${d}`,
    ),
    db.prepare(
      `INSERT INTO activos (codigo, ${ACTIVO}, ubicacion_id, padre_id, organizacion_id, copia_de)
       SELECT ${codigo(40)}, ${ACTIVO}, ${nuevaUbicacion('activos.ubicacion_id')}, padre_id, ${d}, id
       FROM activos WHERE organizacion_id = ${o}`,
    ),
    db.prepare(`UPDATE activos SET padre_id = ${nuevoActivo('activos.padre_id')} WHERE organizacion_id = ${d}`),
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
       SELECT ${d}, clase_id, version, campos, motivo FROM plantillas_tecnicas WHERE organizacion_id = ${o}`,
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
      `INSERT INTO almacenes (codigo, nombre, ubicacion_id, activo, tipo, propietario_id, organizacion_id, copia_de)
       SELECT ${codigo(20)}, nombre, ${nuevaUbicacion('almacenes.ubicacion_id')}, activo, tipo, propietario_id, ${d}, id
       FROM almacenes WHERE organizacion_id = ${o}`,
    ),
    db.prepare(
      `INSERT INTO existencias (repuesto_id, almacen_id, cantidad, hueco)
       SELECT e.repuesto_id, ${nuevoAlmacen('e.almacen_id')}, e.cantidad, e.hueco FROM existencias e
       WHERE e.almacen_id IN (SELECT id FROM almacenes WHERE organizacion_id = ${o})`,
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
    db.prepare(
      `INSERT OR REPLACE INTO organizacion_modulos (organizacion_id, modulo, activo)
       SELECT ${d}, modulo, activo FROM organizacion_modulos WHERE organizacion_id = ${o}`,
    ),
    db.prepare(
      `INSERT OR REPLACE INTO organizacion_ajustes (organizacion_id, clave, valor)
       SELECT ${d}, clave, valor FROM organizacion_ajustes WHERE organizacion_id = ${o}`,
    ),
    db.prepare(`UPDATE organizaciones SET copiado = datetime('now') WHERE id = ${d}`),
  ]);
  const n = (i: number) => Number(lotes[i]?.meta.changes ?? 0);
  return { ubicaciones: n(0), activos: n(2), almacenes: n(7), existencias: n(8), planes: n(9), puntos: n(10) };
}
