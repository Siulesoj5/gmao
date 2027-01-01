import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe } from '../../../shared/acceso.ts';
import { type OpResponse, reply } from '../../../shared/contract.ts';
import { oneOf, optionalId, optionalInteger } from '../../../shared/http.ts';
import { sumarDias } from '../../preventivo/domain/vencimiento.ts';
import { TIPOS_ALMACEN } from '../domain/stock-critico.ts';

/**
 * Cómo va el almacén de un vistazo, de todo o de una parte, y comparado con el mismo tiempo justo antes. Cada cifra dice
 * con cuántos datos se ha calculado; sin datos es `null`, no cero. Se monta en /api/almacen.
 */
export const cuadro = new Hono<AppEnv>();

type Cifra = OpResponse<'getAlmacenCuadro'>['cifras'][number];
const r2 = (n: number) => Math.round(n * 100) / 100;
const pct = (bien: number, de: number) => (de > 0 ? r2((bien / de) * 100) : null);

/** Lo que se mira: los almacenes (`alm`) y los artículos (`art`) que entran. La clase es la última que se guardó. */
const PARTE = `q AS (SELECT ?1 AS org, ?2 AS almacen, ?3 AS titular, ?4 AS familia, ?5 AS proveedor, ?6 AS critico,
    ?7 AS clase, ?8 AS desde, ?9 AS hasta),
  alm AS (SELECT al.id, al.tipo FROM q, almacenes al WHERE al.organizacion_id = q.org
    AND (q.almacen IS NULL OR al.id = q.almacen)
    AND CASE WHEN q.titular IS NULL THEN al.tipo <> 'terceros' ELSE al.tipo = q.titular END),
  art AS (SELECT r.* FROM q, repuestos r WHERE (q.familia IS NULL OR r.familia = q.familia)
    AND (q.proveedor IS NULL OR r.proveedor_id = q.proveedor) AND (q.critico IS NULL OR r.critico = q.critico)
    AND (q.clase IS NULL OR r.id IN (SELECT l.repuesto_id FROM abc_lineas l
      WHERE l.calculo_id = (SELECT MAX(id) FROM abc_calculos WHERE organizacion_id = q.org)
        AND COALESCE(l.clase_revisada, l.clase) = q.clase)))`;

const AHORA = `WITH ${PARTE},
  hay AS (SELECT r.id, r.activo, r.precio, r.stock_minimo, r.stock_critico, COALESCE(SUM(e.cantidad), 0) AS n,
      COALESCE(SUM(CASE WHEN alm.tipo = 'propio' THEN e.cantidad END), 0) AS propio
    FROM art r LEFT JOIN (existencias e JOIN alm ON alm.id = e.almacen_id) ON e.repuesto_id = r.id GROUP BY r.id)
  SELECT SUM(n > 0) AS articulos, SUM(propio * precio) AS valor,
    SUM(activo = 1 AND (stock_minimo > 0 OR stock_critico > 0)) AS vigilados,
    SUM(activo = 1 AND n < MAX(stock_minimo, stock_critico)) AS bajo,
    SUM(activo = 1 AND n <= 0 AND MAX(stock_minimo, stock_critico) > 0) AS agotados,
    (SELECT COUNT(*) FROM q, orden_reservas x JOIN art ON art.id = x.repuesto_id JOIN ordenes o ON o.id = x.orden_id
      JOIN activos a ON a.id = o.activo_id WHERE a.organizacion_id = q.org
        AND o.estado IN ('pendiente', 'asignada', 'en_curso', 'en_espera')
        AND x.cantidad > COALESCE((SELECT SUM(-m.cantidad) FROM movimientos m
          WHERE m.orden_id = x.orden_id AND m.repuesto_id = x.repuesto_id), 0)) AS reservas,
    (SELECT COUNT(*) FROM q, pedidos p WHERE p.organizacion_id = q.org AND p.estado IN ('pedido', 'parcial')
      AND p.fecha_prevista < q.hasta
      AND EXISTS (SELECT 1 FROM pedido_lineas l JOIN art ON art.id = l.repuesto_id WHERE l.pedido_id = p.id)) AS tarde
  FROM hay`;

/** Lo gastado y lo que había al empezar y al acabar, al precio medio de ahora. */
const MOVIDO = `WITH ${PARTE}
  SELECT COALESCE(SUM(gastado), 0) AS gastado, COALESCE(SUM(MAX(0, al_empezar + cambio) * precio), 0) AS fin,
    COALESCE(SUM(MAX(0, al_empezar) * precio), 0) AS inicio
  FROM (SELECT r.precio,
      SUM(CASE WHEN substr(m.creado, 1, 10) >= q.desde AND m.tipo IN ('salida', 'devolucion')
        AND substr(m.creado, 1, 10) < q.hasta THEN -m.cantidad * m.precio ELSE 0 END) AS gastado,
      SUM(CASE WHEN substr(m.creado, 1, 10) < q.desde THEN m.cantidad ELSE 0 END) AS al_empezar,
      SUM(CASE WHEN substr(m.creado, 1, 10) >= q.desde AND substr(m.creado, 1, 10) < q.hasta THEN m.cantidad ELSE 0 END)
        AS cambio
    FROM q, art r JOIN movimientos m ON m.repuesto_id = r.id JOIN alm ON alm.id = m.almacen_id GROUP BY r.id)`;

/** Las veces que un artículo vigilado se ha quedado a cero. Un traslado no cuenta: sigue habiendo en la casa. */
const ROTURAS = `WITH ${PARTE},
  saldos AS (SELECT m.repuesto_id, m.creado, m.cantidad,
      SUM(m.cantidad) OVER (PARTITION BY m.repuesto_id ORDER BY m.creado, m.id) AS saldo
    FROM art JOIN movimientos m ON m.repuesto_id = art.id JOIN alm ON alm.id = m.almacen_id
    WHERE art.activo = 1 AND MAX(art.stock_minimo, art.stock_critico) > 0 AND m.tipo <> 'traslado')
  SELECT COUNT(*) AS roturas, COUNT(DISTINCT s.repuesto_id) AS articulos FROM q, saldos s
  WHERE s.saldo <= 0.0001 AND s.saldo - s.cantidad > 0.0001
    AND substr(s.creado, 1, 10) >= q.desde AND substr(s.creado, 1, 10) < q.hasta`;

const CONTADO = `WITH ${PARTE}
  SELECT COUNT(*) AS n, COALESCE(SUM(l.contada = l.habia), 0) AS bien
  FROM q, alm JOIN recuentos r ON r.almacen_id = alm.id JOIN recuento_lineas l ON l.recuento_id = r.id
    JOIN art ON art.id = l.repuesto_id
  WHERE l.contada IS NOT NULL AND substr(l.contada_en, 1, 10) >= q.desde AND substr(l.contada_en, 1, 10) < q.hasta`;

const PEDIDO = `WITH ${PARTE}
  SELECT COUNT(p.fecha_prevista) AS con_dia, COALESCE(SUM(p.fecha_recepcion <= p.fecha_prevista), 0) AS a_tiempo,
    COUNT(p.fecha_pedido) AS n, AVG(julianday(p.fecha_recepcion) - julianday(p.fecha_pedido)) AS dias
  FROM q, pedidos p WHERE p.organizacion_id = q.org AND p.estado = 'recibido'
    AND p.fecha_recepcion >= q.desde AND p.fecha_recepcion < q.hasta
    AND EXISTS (SELECT 1 FROM pedido_lineas l JOIN art ON art.id = l.repuesto_id WHERE l.pedido_id = p.id)`;

cuadro.get('/cuadro', async (c) => {
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const f = c.req.query();
  const meses = optionalInteger(f['meses'], 'Meses', 1, 24) ?? 12;
  const almacen = optionalId(f['almacen_id'] || null, 'Almacén');
  const titular = f['titular'] ? oneOf(f['titular'], TIPOS_ALMACEN, 'De quién es') : null;
  const clase = f['clase'] ? oneOf(f['clase'], ['A', 'B', 'C'] as const, 'Clase') : null;
  const critico = f['critico'] ? Number(oneOf(f['critico'], ['0', '1'] as const, 'Crítico')) : null;
  // Días completos, sin contar hoy: los dos periodos duran lo mismo.
  const hoy = new Date().toISOString().slice(0, 10);
  const dias = Math.round((meses * 365) / 12);
  const desde = sumarDias(hoy, -dias);
  const parte = [
    ...[org, almacen, titular, f['familia'] || null, optionalId(f['proveedor_id'] || null, 'Proveedor')],
    ...[critico, clase],
  ];
  const con = (sql: string, a: string, b: string) => db.prepare(sql).bind(...parte, a, b);
  const PERIODO = [MOVIDO, ROTURAS, CONTADO, PEDIDO];
  const res = await db.batch<Record<string, number | null>>([
    con(AHORA, desde, hoy),
    ...PERIODO.map((sql) => con(sql, desde, hoy)),
    ...PERIODO.map((sql) => con(sql, sumarDias(desde, -dias), desde)),
  ]);
  const fila = (i: number) => res[i]!.results[0] ?? {};
  const de = (x: Record<string, number | null>, k: string) => x[k] ?? 0;
  const ahora = fila(0);
  // Los mínimos y los pedidos son de toda la casa: de un solo almacén no se sabe.
  const entera = almacen === null && titular === null;
  const vigilados = de(ahora, 'vigilados');
  const periodo = (i: number): Record<string, [number | null, number | null]> => {
    const [mov, rot, cont, ped] = [fila(i), fila(i + 1), fila(i + 2), fila(i + 3)];
    const media = (de(mov, 'inicio') + de(mov, 'fin')) / 2;
    return {
      gastado: [r2(de(mov, 'gastado')), null],
      rotacion: [media > 0 ? r2((de(mov, 'gastado') * 365) / dias / media) : null, null],
      roturas: [entera && vigilados ? de(rot, 'roturas') : null, entera ? vigilados : null],
      sin_roturas: [entera ? pct(vigilados - de(rot, 'articulos'), vigilados) : null, entera ? vigilados : null],
      exactitud: [pct(de(cont, 'bien'), de(cont, 'n')), de(cont, 'n')],
      a_tiempo: [entera ? pct(de(ped, 'a_tiempo'), de(ped, 'con_dia')) : null, entera ? de(ped, 'con_dia') : null],
      espera: [entera && ped['dias'] !== null ? r2(de(ped, 'dias')) : null, entera ? de(ped, 'n') : null],
    };
  };
  const [este, antes] = [periodo(1), periodo(1 + PERIODO.length)];
  const fija = (clave: string, valor: number | null, base: number | null = null) => ({
    clave,
    valor,
    antes: null,
    base,
  });
  const opciones = await db.batch<{ id: number | string; nombre: string }>([
    db.prepare('SELECT id, nombre FROM almacenes WHERE organizacion_id = ? AND activo = 1 ORDER BY nombre').bind(org),
    db.prepare('SELECT codigo AS id, nombre FROM familias_repuesto WHERE activo = 1 ORDER BY nombre'),
    db.prepare('SELECT id, nombre FROM proveedores WHERE id IN (SELECT proveedor_id FROM repuestos) ORDER BY nombre'),
    db.prepare('SELECT id, nombre FROM abc_calculos WHERE organizacion_id = ? ORDER BY id DESC LIMIT 1').bind(org),
  ]);
  const lista = (i: number) => opciones[i]!.results.map((x) => ({ id: String(x.id), nombre: x.nombre }));
  return reply<'getAlmacenCuadro'>(c, {
    ...{ desde, hasta: hoy, antes_desde: sumarDias(desde, -dias) },
    cifras: [
      fija('articulos', de(ahora, 'articulos')),
      fija('valor', r2(de(ahora, 'valor'))),
      fija('bajo', entera && vigilados ? de(ahora, 'bajo') : null, entera ? vigilados : null),
      fija('agotados', entera && vigilados ? de(ahora, 'agotados') : null, entera ? vigilados : null),
      fija('reservas', entera ? de(ahora, 'reservas') : null),
      fija('tarde', entera ? de(ahora, 'tarde') : null),
      ...Object.entries(este).map(([clave, [valor, base]]) => ({ clave, valor, antes: antes[clave]![0], base })),
    ] as Cifra[],
    ...{ almacenes: lista(0), familias: lista(1), proveedores: lista(2) },
    clasificacion: opciones[3]!.results[0]?.nombre ?? null,
  });
});
