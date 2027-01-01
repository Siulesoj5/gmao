/**
 * Comprobaciones de los datos de los que salen los indicadores. Cada una devuelve lo que no cuadra; el programa no corrige
 * nada: dice dónde se corrige. `sql` recibe la condición de las máquinas que ve la persona (alias «a») y da `objeto` (el
 * id estable de lo que no cuadra), `activo_id`, `activo`, `que`, `enlace` y `fecha`.
 */
export interface Comprobacion {
  clave: string;
  nombre: string;
  /** Qué hacer con ello, en una frase. */
  arreglo: string;
  /** Un dato que no puede ser, o uno que falta. */
  tipo: 'imposible' | 'repetido' | 'falta';
  sql: (maquinas: string) => string;
}

/** Más horas que estas en un día, de una persona, no se creen sin mirarlas. */
export const MAX_HORAS_PERSONA = 16;
/** Días sin apuntar horas de uso a partir de los que se pregunta si la máquina no trabajó o nadie lo apuntó. */
export const DIAS_SIN_USO = 60;

const MAQUINA = "a.id AS activo_id, a.codigo || ' · ' || a.nombre AS activo";
const ORDEN = `o.id AS objeto, ${MAQUINA}, '/ordenes/' || o.id AS enlace, substr(o.creada, 1, 10) AS fecha`;
const DE_ORDEN = 'FROM ordenes o JOIN activos a ON a.id = o.activo_id';
const ACABADA = "o.estado IN ('terminada', 'cerrada')";
const FALLO = `o.tipo = 'correctiva' AND o.sigue_a IS NULL AND o.parte_de IS NULL AND ${ACABADA}`;
const ABIERTA = "o.estado NOT IN ('terminada', 'cerrada', 'cancelada')";
const TITULO = "'Orden ' || o.id || ': ' || o.titulo";
const FICHA = "'/activos/' || a.id AS enlace";

export const COMPROBACIONES: readonly Comprobacion[] = [
  {
    clave: 'fechas_al_reves',
    nombre: 'Órdenes que acaban antes de empezar',
    arreglo: 'Mira el historial de la orden. Si la fecha está mal, apúntalo aquí para no fiarse de su duración.',
    tipo: 'imposible',
    sql: (m) => `SELECT ${ORDEN}, ${TITULO} AS que ${DE_ORDEN} WHERE ${m} AND o.fin < o.inicio`,
  },
  {
    clave: 'parada_larga',
    nombre: 'Más horas de parada que tiempo ha durado la avería',
    arreglo: 'Devuelve el parte de la orden y corrige las horas de parada.',
    tipo: 'imposible',
    sql: (m) => `SELECT ${ORDEN}, ${TITULO} || ' (' || round(o.horas_parada, 1) || ' h de parada)' AS que ${DE_ORDEN}
      WHERE ${m} AND ${FALLO}
        AND o.horas_parada > (unixepoch(o.fin) - unixepoch(COALESCE(o.detectada, o.creada))) / 3600.0 + 24`,
  },
  {
    clave: 'horas_persona',
    nombre: `Más de ${MAX_HORAS_PERSONA} horas de una persona en un día`,
    arreglo: 'Corrige los partes de ese día en sus órdenes.',
    tipo: 'imposible',
    sql: (m) => `SELECT MAX(p.id) AS objeto, ${MAQUINA}, '/ordenes/' || o.id AS enlace, p.fecha,
        round(SUM(p.horas), 1) || ' h de ' || u.nombre AS que
      FROM orden_partes p JOIN ordenes o ON o.id = p.orden_id JOIN activos a ON a.id = o.activo_id
      JOIN usuarios u ON u.id = p.usuario_id
      WHERE ${m} AND p.fecha >= date('now', '-365 days') GROUP BY p.usuario_id, p.fecha
      HAVING SUM(p.horas) > ${MAX_HORAS_PERSONA}`,
  },
  {
    clave: 'horas_maquina',
    nombre: 'Más de 24 horas de uso de una máquina en un día',
    arreglo: 'Corrige el apunte de horas en la ficha de la máquina. Si son de varios días, dilo aquí.',
    tipo: 'imposible',
    sql: (m) => `SELECT MAX(h.id) AS objeto, ${MAQUINA}, ${FICHA}, h.fecha, round(SUM(h.horas), 1) || ' h de uso' AS que
      FROM usos h JOIN activos a ON a.id = h.activo_id
      WHERE ${m} AND h.fecha >= date('now', '-365 days') GROUP BY h.activo_id, h.fecha HAVING SUM(h.horas) > 24`,
  },
  {
    clave: 'averia_repetida',
    nombre: 'Averías que parecen la misma',
    arreglo: 'Si es la misma, únelas desde la orden. Si no, di que está bien así.',
    tipo: 'repetido',
    sql: (m) => `SELECT ${ORDEN}, ${TITULO} || ' (como la ' || MIN(x.id) || ')' AS que ${DE_ORDEN}
      JOIN ordenes x ON x.activo_id = o.activo_id AND x.creada >= datetime(o.creada, '-1 day') AND x.creada <= o.creada
      WHERE ${m} AND o.creada >= datetime('now', '-365 days') AND x.id < o.id AND o.tipo = 'correctiva'
        AND x.tipo = 'correctiva' AND o.estado <> 'cancelada' AND x.estado <> 'cancelada'
        AND o.sigue_a IS NULL AND o.parte_de IS NULL AND x.sigue_a IS NULL AND x.parte_de IS NULL
        AND lower(trim(o.titulo)) = lower(trim(x.titulo)) GROUP BY o.id`,
  },
  {
    clave: 'serie_repetida',
    nombre: 'Máquinas con el mismo número de serie',
    arreglo: 'Mira la placa de cada una. Si es la misma máquina dada de alta dos veces, da de baja una.',
    tipo: 'repetido',
    sql: (m) => `SELECT a.id AS objeto, ${MAQUINA}, ${FICHA}, substr(a.creado, 1, 10) AS fecha,
        'Serie ' || a.numero_serie || ', como ' || p.codigo AS que
      FROM activos a JOIN (SELECT MIN(a.id) AS id, a.numero_serie, lower(a.fabricante) AS fabricante FROM activos a
          WHERE ${m} AND a.numero_serie <> '' AND a.serie_motivo = '' AND a.estado <> 'baja'
          GROUP BY a.numero_serie, lower(a.fabricante) HAVING COUNT(*) > 1) r
        ON r.numero_serie = a.numero_serie AND r.fabricante = lower(a.fabricante) AND r.id <> a.id
      JOIN activos p ON p.id = r.id WHERE ${m} AND a.estado <> 'baja'`,
  },
  {
    clave: 'parada_sin_averia',
    nombre: 'Máquinas paradas sin ninguna avería abierta',
    arreglo: 'Ponla en servicio en su ficha, o abre la avería que la tiene parada.',
    tipo: 'imposible',
    sql: (m) => `SELECT a.id AS objeto, ${MAQUINA}, ${FICHA}, NULL AS fecha, 'Sale parada' AS que FROM activos a
      WHERE ${m} AND a.estado = 'parada'
        AND NOT EXISTS (SELECT 1 FROM ordenes o WHERE o.activo_id = a.id AND ${ABIERTA})`,
  },
  {
    clave: 'averia_en_servicio',
    nombre: 'Averías con la máquina parada, y la máquina sale en servicio',
    arreglo: 'Si ya trabaja, termina la orden. Si no, pon la máquina como parada en su ficha.',
    tipo: 'imposible',
    sql: (m) => `SELECT ${ORDEN}, ${TITULO} AS que ${DE_ORDEN}
      WHERE ${m} AND a.estado = 'servicio' AND o.maquina_parada = 1 AND ${ABIERTA}`,
  },
  {
    clave: 'plan_de_baja',
    nombre: 'Planes en marcha de máquinas dadas de baja',
    arreglo: 'Para el plan o pásalo a la máquina que la sustituye.',
    tipo: 'imposible',
    sql: (
      m,
    ) => `SELECT p.id AS objeto, ${MAQUINA}, '/preventivo/planes/' || p.id AS enlace, NULL AS fecha, p.titulo AS que
      FROM planes p JOIN activos a ON a.id = p.activo_id WHERE ${m} AND p.activo = 1 AND a.estado = 'baja'`,
  },
  {
    clave: 'sin_parada',
    nombre: 'Averías sin horas de parada',
    arreglo: 'Pon las horas en el parte, aunque sean cero. Sin ellas no entran en el tiempo medio de reparación.',
    tipo: 'falta',
    sql: (m) => `SELECT ${ORDEN}, ${TITULO} AS que ${DE_ORDEN}
      WHERE ${m} AND ${FALLO} AND o.horas_parada IS NULL AND o.creada >= datetime('now', '-365 days')`,
  },
  {
    clave: 'sin_clasificar',
    nombre: 'Averías sin decir qué falló',
    arreglo: 'Elige la parte que falló en el parte de la orden.',
    tipo: 'falta',
    sql: (m) => `SELECT ${ORDEN}, ${TITULO} AS que ${DE_ORDEN}
      WHERE ${m} AND ${FALLO} AND o.elemento_id IS NULL AND o.creada >= datetime('now', '-365 days')`,
  },
  {
    clave: 'sin_uso',
    nombre: `Máquinas sin horas de uso apuntadas desde hace ${DIAS_SIN_USO} días`,
    arreglo: 'Si no ha trabajado, di que está bien así. Si ha trabajado, apunta sus horas.',
    tipo: 'falta',
    sql: (m) => `SELECT a.id AS objeto, ${MAQUINA}, ${FICHA}, MAX(h.fecha) AS fecha, 'Último apunte' AS que
      FROM usos h JOIN activos a ON a.id = h.activo_id WHERE ${m} AND a.estado = 'servicio'
      GROUP BY a.id HAVING MAX(h.fecha) < date('now', '-${DIAS_SIN_USO} days')`,
  },
  {
    clave: 'sin_clase',
    nombre: 'Máquinas sin clase o sin sitio',
    arreglo: 'Complétalo en su ficha: sin clase no se puede comparar con las de su tipo.',
    tipo: 'falta',
    sql: (m) => `SELECT a.id AS objeto, ${MAQUINA}, ${FICHA}, substr(a.creado, 1, 10) AS fecha,
        CASE WHEN a.clase_id IS NULL AND a.ubicacion_id IS NULL THEN 'Sin clase y sin sitio'
          WHEN a.clase_id IS NULL THEN 'Sin clase' ELSE 'Sin sitio' END AS que
      FROM activos a WHERE ${m} AND a.estado <> 'baja' AND (a.clase_id IS NULL OR a.ubicacion_id IS NULL)`,
  },
];
