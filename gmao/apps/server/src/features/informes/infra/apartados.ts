import { SQL_COSTE_TOTAL, SQL_MANO_OBRA } from '../../costes/domain/coste.ts';
import { CATALOGO, cumple } from '../../indicadores/domain/catalogo.ts';
import { COMPROBACIONES } from '../../indicadores/domain/datos.ts';
import { medir, objetivosDe } from '../../indicadores/infra/medir.ts';
import { definicionesPropias } from '../../indicadores/infra/propios.ts';
import { sumarDias } from '../../preventivo/domain/vencimiento.ts';
import { APARTADOS } from '../domain/informe.ts';

/** Un apartado ya calculado: una tabla con lo que había al preparar el informe. */
export interface Apartado {
  clave: string;
  nombre: string;
  /** De dónde sale y qué deja fuera. */
  nota: string;
  columnas: { nombre: string; numero: boolean }[];
  filas: (string | number | null)[][];
}

interface Ambito {
  org: number;
  desde: string;
  hasta: string;
}
type Cuerpo = Omit<Apartado, 'clave' | 'nombre'>;
const TOPE = 20;
const t = (nombre: string) => ({ nombre, numero: false });
const n = (nombre: string) => ({ nombre, numero: true });
const r2 = (x: number | null) => (x === null ? null : Math.round(x * 100) / 100);
const ACABADA = "o.estado IN ('terminada', 'cerrada') AND substr(o.fin, 1, 10) BETWEEN ?2 AND ?3";
const DE_ORDEN = 'FROM ordenes o JOIN activos a ON a.id = o.activo_id WHERE a.organizacion_id = ?1';
const TIPO = "CASE o.tipo WHEN 'correctiva' THEN 'Averías' WHEN 'preventiva' THEN 'Preventivo' ELSE 'Mejoras' END";
const COMO = { bien: 'En su objetivo', aviso: 'Cerca del límite', mal: 'Lejos de su objetivo' } as const;

async function tabla(
  db: D1Database,
  x: Ambito,
  sql: string,
  columnas: Apartado['columnas'],
  nota: string,
): Promise<Cuerpo> {
  const { results } = await db.prepare(sql).bind(x.org, x.desde, x.hasta).all<Record<string, string | number | null>>();
  return {
    columnas,
    nota: results.length >= TOPE ? `${nota} Salen los ${TOPE} primeros.`.trim() : nota,
    filas: results.map((f) => Object.values(f).map((v) => (typeof v === 'number' ? r2(v) : v))),
  };
}

const CALCULO: Record<string, (db: D1Database, x: Ambito) => Promise<Cuerpo>> = {
  async indicadores(db, x) {
    const dias = (Date.parse(x.hasta) - Date.parse(x.desde)) / 86_400_000 + 1;
    const antes = { desde: sumarDias(x.desde, -dias), hasta: sumarDias(x.desde, -1) };
    const definiciones = [...CATALOGO, ...(await definicionesPropias(db, x.org))].filter(
      (d) => d.permiso === 'indicadores.ver',
    );
    const comun = {
      ...{ activo: null, organizacion: x.org, maquinas: `a.organizacion_id = ${Math.trunc(x.org)}` },
      definiciones,
    };
    const [ahora, previo, objetivos] = await Promise.all([
      medir(db, { ...comun, desde: x.desde, hasta: x.hasta }),
      medir(db, { ...comun, ...antes }),
      objetivosDe(db, x.org, x.hasta),
    ]);
    return {
      columnas: [
        t('Indicador'),
        n('Valor'),
        t('Unidad'),
        n('Los mismos días de antes'),
        n('Objetivo'),
        n('Objetivo, hasta'),
        t('Cómo va'),
        t('Datos'),
      ],
      nota: 'Lo que no se puede calcular sale vacío: no es un cero.',
      filas: [...ahora].map(([codigo, r]) => {
        const d = definiciones.find((y) => y.codigo === codigo)!;
        const o = objetivos.get(codigo) ?? null;
        const va = cumple(d.sentido, r.valor, o);
        return [
          ...[
            d.nombre,
            r.valor,
            d.unidad,
            previo.get(codigo)?.valor ?? null,
            o?.meta ?? null,
            o?.hasta ?? null,
            va ? COMO[va] : '',
          ],
          { valido: 'Completos', parcial: 'Falta parte', no_evaluable: 'No se puede calcular' }[r.estado],
        ];
      }),
    };
  },
  ordenes: (db, x) =>
    tabla(
      db,
      x,
      `SELECT ${TIPO} AS tipo, SUM(substr(o.creada, 1, 10) BETWEEN ?2 AND ?3) AS abiertas, SUM(${ACABADA}) AS acabadas,
         SUM(substr(o.creada, 1, 10) <= ?3 AND (o.fin IS NULL OR substr(o.fin, 1, 10) > ?3)) AS quedan,
         COALESCE(SUM(CASE WHEN ${ACABADA} THEN o.horas_trabajo END), 0) AS horas
       ${DE_ORDEN} AND o.estado <> 'cancelada' GROUP BY o.tipo ORDER BY o.tipo`,
      [t('Tipo'), n('Abiertas'), n('Terminadas'), n('Sin terminar el último día'), n('Horas de trabajo')],
      'Sin las canceladas.',
    ),
  paradas: (db, x) =>
    tabla(
      db,
      x,
      `SELECT a.codigo || ' · ' || a.nombre AS maquina, SUM(o.horas_parada) AS horas, COUNT(*) AS averias ${DE_ORDEN}
         AND o.tipo = 'correctiva' AND ${ACABADA} AND o.horas_parada > 0
       GROUP BY a.id ORDER BY horas DESC, a.codigo LIMIT ${TOPE}`,
      [t('Máquina'), n('Horas de parada'), n('Averías')],
      'Averías terminadas que dicen cuánto estuvo parada la máquina.',
    ),
  preventivo: (db, x) =>
    tabla(
      db,
      x,
      `SELECT a.codigo || ' · ' || a.nombre AS maquina, o.titulo, o.plan_limite, substr(o.fin, 1, 10) AS hecha ${DE_ORDEN}
         AND o.plan_id IS NOT NULL AND o.estado <> 'cancelada' AND o.plan_limite BETWEEN ?2 AND ?3
         AND (o.fin IS NULL OR substr(o.fin, 1, 10) > o.plan_limite)
       ORDER BY o.plan_limite, o.id LIMIT ${TOPE}`,
      [t('Máquina'), t('Trabajo'), t('Último día'), t('Se hizo')],
      'Lo que había que hacer en estos días y se hizo tarde o no se ha hecho.',
    ),
  costes: (db, x) =>
    tabla(
      db,
      x,
      `SELECT ${TIPO} AS tipo, SUM(${SQL_MANO_OBRA}) AS mano, SUM(COALESCE(o.coste_materiales, 0)) AS material,
         SUM(COALESCE(o.coste_externo, 0)) AS externo, SUM(${SQL_COSTE_TOTAL}) AS total
       ${DE_ORDEN} AND ${ACABADA} GROUP BY o.tipo ORDER BY o.tipo`,
      [t('Tipo'), n('Mano de obra (€)'), n('Materiales (€)'), n('Proveedores (€)'), n('Total (€)')],
      'Órdenes terminadas en estos días. Los gastos sin orden y los contratos se ven en Costes.',
    ),
  almacen: (db, x) =>
    tabla(
      db,
      x,
      `SELECT r.codigo || ' · ' || r.descripcion AS repuesto, SUM(e.cantidad) AS hay, r.stock_minimo
       FROM almacenes al JOIN existencias e ON e.almacen_id = al.id JOIN repuestos r ON r.id = e.repuesto_id
       WHERE al.organizacion_id = ?1 AND r.activo = 1 AND r.stock_minimo > 0 AND ?2 <= ?3
       GROUP BY r.id HAVING SUM(e.cantidad) < r.stock_minimo ORDER BY r.critico DESC, r.codigo LIMIT ${TOPE}`,
      [t('Repuesto'), n('Hay'), n('Mínimo')],
      'Lo que había al preparar el informe, no al acabar el periodo.',
    ),
  proveedores: (db, x) =>
    tabla(
      db,
      x,
      `SELECT p.nombre, COUNT(*) AS trabajos, SUM(o.tipo = 'correctiva') AS averias FROM ordenes o
       JOIN activos a ON a.id = o.activo_id JOIN proveedores p ON p.id = o.proveedor_id
       WHERE a.organizacion_id = ?1 AND ${ACABADA} GROUP BY p.id ORDER BY trabajos DESC, p.nombre LIMIT ${TOPE}`,
      [t('Proveedor'), n('Trabajos terminados'), n('De ellos, averías')],
      '',
    ),
  calidad: (db, x) =>
    tabla(
      db,
      x,
      `SELECT x.titulo, CASE x.gravedad WHEN 'critica' THEN 'Crítica' WHEN 'mayor' THEN 'Mayor' WHEN 'menor' THEN 'Menor'
           ELSE '' END AS gravedad, substr(x.creado, 1, 10) AS desde, x.fecha_objetivo
       FROM no_conformidades x WHERE x.organizacion_id = ?1 AND x.estado <> 'duplicada'
         AND substr(x.creado, 1, 10) <= ?3 AND (x.cerrada IS NULL OR substr(x.cerrada, 1, 10) > ?3) AND ?2 <= ?3
       ORDER BY x.creado LIMIT ${TOPE}`,
      [t('No conformidad'), t('Gravedad'), t('Desde'), t('Fecha para resolverla')],
      'Las que seguían abiertas el último día.',
    ),
  mejora: (db, x) =>
    tabla(
      db,
      x,
      `SELECT x.titulo, u.nombre, x.fecha_limite FROM acciones x LEFT JOIN usuarios u ON u.id = x.responsable_id
       WHERE x.organizacion_id = ?1 AND x.estado IN ('pendiente', 'en_curso') AND substr(x.creado, 1, 10) <= ?3 AND ?2 <= ?3
       ORDER BY x.fecha_limite IS NULL, x.fecha_limite LIMIT ${TOPE}`,
      [t('Acción'), t('Quién'), t('Fecha límite')],
      'Las que estaban abiertas al preparar el informe.',
    ),
  async datos(db, x) {
    const maquinas = `a.organizacion_id = ${Math.trunc(x.org)}`;
    const filas = await db.batch<{ n: number }>(
      COMPROBACIONES.map((r) =>
        db
          .prepare(
            `SELECT COUNT(*) AS n FROM (${r.sql(maquinas)}) d WHERE NOT EXISTS (SELECT 1 FROM datos_revisados v
               WHERE v.organizacion_id = ? AND v.regla = ? AND v.objeto_id = d.objeto AND v.buena = 1)`,
          )
          .bind(x.org, r.clave),
      ),
    );
    return {
      columnas: [t('Qué no cuadra'), n('Cuántos')],
      nota: 'Datos que pueden hacer que las cifras de este informe no sean exactas.',
      filas: COMPROBACIONES.map((r, i): [string, number] => [r.nombre, filas[i]!.results[0]!.n]).filter(
        (f) => f[1] > 0,
      ),
    };
  },
};

/** Calcula los apartados de un informe, en su orden. */
export const calcular = (db: D1Database, claves: readonly string[], x: Ambito): Promise<Apartado[]> =>
  Promise.all(
    claves
      .filter((k) => k in CALCULO)
      .map(async (clave) => ({ clave, nombre: APARTADOS[clave]!.nombre, ...(await CALCULO[clave]!(db, x)) })),
  );
