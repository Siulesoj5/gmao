import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe } from '../../../shared/acceso.ts';
import { reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { optionalInteger, optionalNumber, param } from '../../../shared/http.ts';
import { MESES_MINIMOS, type Politica, previsionDe, simular } from '../domain/prevision.ts';

/**
 * Cuánto se va a gastar de un repuesto y qué habría pasado pidiendo de otra forma. Solo hace cuentas: no cambia nada.
 * Se monta en /api/almacen.
 */
export const prevision = new Hono<AppEnv>();

const MESES = 24;
const DIAS = 365;
const DIA = 86_400_000;
const r2 = (n: number) => Math.round(n * 100) / 100;
const mesDe = (ahora: Date, atras: number) =>
  new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth() - atras, 1)).toISOString().slice(0, 7);

prevision.get('/repuestos/:id/prevision', async (c) => {
  const db = c.env.DB;
  const id = param(c);
  const org = orgDe(c.get('user'));
  const q = (n: string) => c.req.query(n) || undefined;
  const r =
    (await db
      .prepare(
        `SELECT r.precio, r.unidad, r.stock_maximo, COALESCE(r.punto_pedido, r.stock_minimo) AS punto,
           p.plazo_entrega_dias AS plazo
         FROM repuestos r LEFT JOIN proveedores p ON p.id = r.proveedor_id WHERE r.id = ?`,
      )
      .bind(id)
      .first<{ precio: number; unidad: string; stock_maximo: number | null; punto: number; plazo: number | null }>()) ??
    fail(404, 'Ese repuesto no existe');
  const ahora = new Date();
  const primero = `${mesDe(ahora, MESES)}-01`;
  const [porDia, antes, pedidas] = await db.batch([
    db
      .prepare(
        `SELECT substr(m.creado, 1, 10) AS dia, SUM(-m.cantidad) AS gastado FROM movimientos m
         JOIN almacenes al ON al.id = m.almacen_id
         WHERE m.repuesto_id = ? AND al.organizacion_id = ? AND al.tipo <> 'terceros'
           AND m.tipo IN ('salida', 'devolucion') AND m.creado >= ? GROUP BY dia`,
      )
      .bind(id, org, primero),
    db
      .prepare(
        `SELECT MIN(m.creado) AS dia FROM movimientos m JOIN almacenes al ON al.id = m.almacen_id
         WHERE m.repuesto_id = ? AND al.organizacion_id = ? AND al.tipo <> 'terceros'`,
      )
      .bind(id, org),
    db
      .prepare(
        `SELECT AVG(cantidad) AS cantidad FROM (SELECT l.cantidad FROM pedido_lineas l JOIN pedidos x ON x.id = l.pedido_id
           WHERE l.repuesto_id = ? AND x.organizacion_id = ? AND x.estado NOT IN ('borrador', 'cancelado')
           ORDER BY l.id DESC LIMIT 3)`,
      )
      .bind(id, org),
  ]);
  const dias = porDia!.results as { dia: string; gastado: number }[];
  const inicio = (antes!.results[0] as { dia: string | null }).dia;
  // El mes en que se empezó a apuntar y el de ahora no están enteros.
  const nombres = Array.from({ length: MESES }, (_, i) => mesDe(ahora, MESES - i)).filter(
    (m) => inicio !== null && m > inicio.slice(0, 7),
  );
  const meses = nombres.map((mes) => ({
    mes,
    gastado: r2(
      Math.max(
        0,
        dias.filter((d) => d.dia.startsWith(mes)).reduce((s, d) => s + d.gastado, 0),
      ),
    ),
  }));
  const serie = meses.map((m) => m.gastado);
  const p = previsionDe(serie);

  const plazo = optionalInteger(q('plazo'), 'Días que tarda en llegar', 0, 730) ?? r.plazo;
  const hoy = Date.parse(ahora.toISOString().slice(0, 10));
  const cuantos = inicio === null ? 0 : Math.min(DIAS, Math.round((hoy - Date.parse(inicio.slice(0, 10))) / DIA));
  const gasto = new Map(dias.map((d) => [d.dia, d.gastado]));
  const diario = Array.from(
    { length: cuantos },
    (_, i) => gasto.get(new Date(hoy - (cuantos - i) * DIA).toISOString().slice(0, 10)) ?? 0,
  );
  const probar = (x: Politica | null) => {
    if (!x || plazo === null || !cuantos || x.cantidad <= 0) return null;
    const s = simular(diario, plazo, x);
    return { ...s, media: r2(s.media), falto: r2(s.falto), dinero: r2(s.media * r.precio) };
  };
  const pedida = (pedidas!.results[0] as { cantidad: number | null }).cantidad;
  const cantidad = r.stock_maximo !== null && r.stock_maximo > r.punto ? r.stock_maximo - r.punto : pedida;
  const punto = optionalNumber(q('punto'), 'Cuándo se pide', 0, 1_000_000);
  const otra = optionalNumber(q('cantidad'), 'Cuánto se pide', 0.0001, 1_000_000);
  return reply<'getAlmacenRepuestosByIdPrevision'>(c, {
    ...{ unidad: r.unidad, precio: r.precio, meses, patron: p.patron, metodo: p.metodo, al_mes: r2(p.al_mes) },
    error: p.error === null ? null : r2(p.error),
    metodos: p.metodos.map((m) => ({ ...m, al_mes: r2(m.al_mes), error: m.error === null ? null : r2(m.error) })),
    pocos_meses: serie.length < MESES_MINIMOS,
    ...{ plazo, dias: cuantos },
    ahora: probar(cantidad === null ? null : { punto: r.punto, cantidad: r2(cantidad) }),
    propuesta: probar(punto === null || otra === null ? null : { punto, cantidad: otra }),
  });
});
