import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, oneOf, optionalInteger, optionalNumber, optionalText, param, text } from '../../../shared/http.ts';
import { buscarActivo } from '../../activos/infra/d1-repo.ts';
import { limites } from '../../restricciones/infra/http.ts';
import { SQL_MANO_OBRA, SQL_REPUESTOS } from '../domain/coste.ts';
import { comparar, type Supuestos } from '../domain/renovar.ts';

/**
 * Lo que cuesta tener cada máquina en los últimos años, y si sale mejor arreglarla o cambiarla (ADR 0185). Se monta en
 * /api/costes.
 */
export const costeMaquinas = new Hono<AppEnv>();

type Maquina = OpResponse<'getCostesMaquinas'>['maquinas'][number];
const r2 = (n: number) => Math.round(n * 100) / 100;
const DIA = 86_400_000;

costeMaquinas.get('/maquinas', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const anios = optionalInteger(c.req.query('anios'), 'Años', 1, 10) ?? 3;
  const hasta = new Date().toISOString().slice(0, 10);
  const desde = `${Number(hasta.slice(0, 4)) - anios}${hasta.slice(4)}`.replace('-02-29', '-02-28');
  const ver = filtroActivos(u);
  const [filas, gastos, usos, piezas] = await db.batch<Record<string, unknown>>([
    db.prepare(
      `SELECT a.id, a.codigo, a.nombre, a.criticidad, a.valor_reposicion, a.fecha_puesta_servicio AS empieza
       FROM activos a WHERE a.estado <> 'baja' AND ${ver} ORDER BY a.codigo`,
    ),
    // Las órdenes repartidas entre varias máquinas cuentan en cada una por su parte.
    db
      .prepare(
        `SELECT z.activo_id, z.que, z.inversion, SUM(z.importe) AS importe, SUM(z.averia) AS averias FROM (
           SELECT COALESCE(x.activo_id, CASE WHEN x.orden_id IS NULL THEN g.activo_id END) AS activo_id, g.tipo AS que,
             g.inversion, g.t * COALESCE(x.pct, 100) / 100.0 AS importe, g.tipo = 'correctiva' AS averia
           FROM (SELECT o.id, o.activo_id, o.tipo, ${SQL_MANO_OBRA} + MAX(${SQL_REPUESTOS}, COALESCE(o.coste_materiales, 0))
               + COALESCE(o.coste_externo, 0) AS t,
               COALESCE((SELECT i.estado = 'si' FROM orden_inversiones i WHERE i.orden_id = o.id), 0) AS inversion
             FROM ordenes o JOIN activos d ON d.id = o.activo_id
             WHERE o.estado IN ('terminada', 'cerrada') AND o.fin >= ?1 AND d.organizacion_id = ?2) g
             LEFT JOIN orden_reparto_partes x ON x.orden_id = g.id
           UNION ALL SELECT k.activo_id, CASE k.clase WHEN 'recuperacion' THEN 'recuperado' ELSE 'gastos' END,
             k.inversion, k.importe, 0
           FROM cargos k WHERE k.anulado IS NULL AND k.activo_id IS NOT NULL AND k.fecha BETWEEN ?1 AND ?3
             AND k.organizacion_id = ?2) z
         JOIN activos a ON a.id = z.activo_id WHERE ${ver} GROUP BY z.activo_id, z.que, z.inversion`,
      )
      .bind(desde, orgDe(u), hasta),
    db
      .prepare(
        `SELECT x.activo_id, SUM(x.horas) AS n FROM usos x JOIN activos a ON a.id = x.activo_id
         WHERE x.fecha >= ? AND ${ver} GROUP BY x.activo_id`,
      )
      .bind(desde),
    db
      .prepare(
        `SELECT x.activo_id, SUM(x.piezas) AS n FROM produccion x JOIN activos a ON a.id = x.activo_id
         WHERE x.fecha >= ? AND ${ver} GROUP BY x.activo_id`,
      )
      .bind(desde),
  ]);
  const oculto = (await limites(db, u, 'activos')).ocultos.includes('valor_reposicion');
  const g = gastos!.results as unknown as {
    activo_id: number;
    que: 'correctiva' | 'preventiva' | 'mejora' | 'gastos' | 'recuperado';
    inversion: number;
    importe: number;
    averias: number;
  }[];
  const cuenta = (l: { results: unknown[] } | undefined) =>
    new Map((l!.results as { activo_id: number; n: number }[]).map((x) => [x.activo_id, x.n]));
  const [horas, hechas] = [cuenta(usos), cuenta(piezas)];
  const maquinas = (
    filas!.results as unknown as (Pick<Maquina, 'id' | 'codigo' | 'nombre' | 'criticidad' | 'valor_reposicion'> & {
      empieza: string | null;
    })[]
  ).map(({ empieza, ...a }): Maquina => {
    const suyos = g.filter((x) => x.activo_id === a.id);
    const de = (que: (typeof g)[number]['que']) =>
      r2(suyos.filter((x) => x.que === que && !x.inversion).reduce((s, x) => s + x.importe, 0));
    const partes = {
      correctiva: de('correctiva'),
      preventiva: de('preventiva'),
      mejora: de('mejora'),
      gastos: de('gastos'),
    };
    const total = r2(partes.correctiva + partes.preventiva + partes.mejora + partes.gastos);
    // Si es más nueva que el periodo, los años son los que lleva funcionando: al menos, un mes.
    const inicio = empieza && empieza > desde ? empieza : desde;
    const suAnios = Math.max(1 / 12, (Date.parse(hasta) - Date.parse(inicio)) / DIA / 365.25);
    const [h, n] = [horas.get(a.id) ?? 0, hechas.get(a.id) ?? 0];
    const valor = oculto ? null : a.valor_reposicion;
    return {
      ...a,
      ...partes,
      total,
      recuperado: de('recuperado'),
      inversion: r2(suyos.filter((x) => x.inversion && x.que !== 'recuperado').reduce((s, x) => s + x.importe, 0)),
      averias: suyos.reduce((s, x) => s + x.averias, 0),
      anios: r2(suAnios),
      al_anio: r2(total / suAnios),
      horas: r2(h),
      por_hora: h > 0 ? r2(total / h) : null,
      piezas: n,
      por_pieza: n > 0 ? Math.round((total / n) * 10_000) / 10_000 : null,
      valor_reposicion: valor,
      pct_valor: valor ? r2((total / suAnios / valor) * 100) : null,
    };
  });
  return reply<'getCostesMaquinas'>(c, { desde, hasta, maquinas });
});

type Fila = Supuestos & Omit<OpResponse<'getCostesMaquinasByIdComparaciones'>[number], keyof Supuestos | 'resultado'>;

costeMaquinas.get('/maquinas/:id/comparaciones', async (c) => {
  const a = await buscarActivo(c.env.DB, param(c), c.get('user'));
  const { results } = await c.env.DB.prepare(
    `SELECT x.id, x.interes, x.seguir_arreglo, x.seguir_venta, x.seguir_anual, x.seguir_sube, x.seguir_anios,
       x.cambiar_precio, x.cambiar_anual, x.cambiar_anios, x.cambiar_final, x.notas, x.creado, p.nombre AS usuario,
       x.decision, x.decision_motivo, x.decidido, q.nombre AS decidido_por
     FROM maquina_comparaciones x LEFT JOIN usuarios p ON p.id = x.usuario_id
       LEFT JOIN usuarios q ON q.id = x.decidido_por_id
     WHERE x.activo_id = ? ORDER BY x.id DESC LIMIT 50`,
  )
    .bind(a.id)
    .all<Fila>();
  return reply<'getCostesMaquinasByIdComparaciones'>(
    c,
    results.map((x) => ({ ...x, resultado: comparar(x) })),
  );
});

costeMaquinas.post('/maquinas/:id/comparaciones', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const db = c.env.DB;
  const a = await buscarActivo(db, param(c), c.get('user'));
  const b = await readOpBody<'postCostesMaquinasByIdComparaciones'>(c);
  const dinero = (v: unknown, campo: string) => optionalNumber(v, campo, 0, 1e9) ?? 0;
  const anios = (v: unknown, campo: string) => optionalInteger(v, campo, 1, 50) ?? fail(400, `Falta: ${campo}`);
  const s: Supuestos = {
    interes: optionalNumber(b.interes, 'Interés', 0, 50) ?? 0,
    seguir_arreglo: dinero(b.seguir_arreglo, 'Arreglo'),
    seguir_venta: dinero(b.seguir_venta, 'Lo que darían por ella'),
    seguir_anual: dinero(b.seguir_anual, 'Mantenimiento al año'),
    seguir_sube: optionalNumber(b.seguir_sube, 'Lo que sube cada año', 0, 100) ?? 0,
    seguir_anios: anios(b.seguir_anios, 'cuántos años más aguantaría'),
    cambiar_precio: optionalNumber(b.cambiar_precio, 'Precio', 0.01, 1e9) ?? fail(400, 'Falta lo que cuesta la nueva'),
    cambiar_anual: dinero(b.cambiar_anual, 'Mantenimiento al año de la nueva'),
    cambiar_anios: anios(b.cambiar_anios, 'cuántos años duraría la nueva'),
    cambiar_final: dinero(b.cambiar_final, 'Valor al final'),
  };
  if (s.cambiar_final > s.cambiar_precio) fail(400, 'Al final no puede valer más de lo que cuesta nueva');
  const claves = Object.keys(s) as (keyof Supuestos)[];
  const r = await db
    .prepare(
      `INSERT INTO maquina_comparaciones (activo_id, notas, usuario_id, ${claves.join(', ')})
       VALUES (?, ?, ?, ${claves.map(() => '?').join(', ')}) RETURNING id`,
    )
    .bind(a.id, optionalText(b.notas, 500), c.get('user').id, ...claves.map((k) => s[k]))
    .first<{ id: number }>();
  return reply<'postCostesMaquinasByIdComparaciones'>(c, { id: r!.id }, 201);
});

const buscar = async (db: D1Database, id: number, filtro: string) => {
  const x =
    (await db
      .prepare(
        `SELECT x.id, x.decision, a.id AS activo_id, a.codigo FROM maquina_comparaciones x
         JOIN activos a ON a.id = x.activo_id WHERE x.id = ? AND ${filtro}`,
      )
      .bind(id)
      .first<{ id: number; decision: string | null; activo_id: number; codigo: string }>()) ??
    fail(404, 'Esa comparación no existe');
  if (x.decision) fail(409, 'Ya se decidió: si los números han cambiado, haz otra');
  return x;
};

/** Qué se hace con la máquina y por qué, aunque no sea lo que sale más barato. */
costeMaquinas.post('/comparaciones/:id/decidir', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const x = await buscar(db, param(c), filtroActivos(u));
  const b = await readOpBody<'postCostesComparacionesByIdDecidir'>(c);
  const decision = oneOf(b.decision, ['seguir', 'cambiar'], 'Qué se hace');
  const motivo = text(b.motivo, 'por qué', 500);
  await db.batch([
    db
      .prepare(
        `UPDATE maquina_comparaciones SET decision = ?, decision_motivo = ?, decidido = ?, decidido_por_id = ?
         WHERE id = ? AND decision IS NULL`,
      )
      .bind(decision, motivo, nowStamp(), u.id, x.id),
    auditar(c, {
      ...{ organizacion_id: orgDe(u), accion: 'costes.renovar', modulo: 'costes', objeto: `activo:${x.activo_id}` },
      ...{ detalle: `${x.codigo}: ${decision === 'seguir' ? 'se sigue con ella' : 'se cambia por otra'}`, motivo },
    }),
  ]);
  return reply<'postCostesComparacionesByIdDecidir'>(c, { ok: true });
});

costeMaquinas.delete('/comparaciones/:id', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const x = await buscar(c.env.DB, param(c), filtroActivos(c.get('user')));
  await c.env.DB.prepare('DELETE FROM maquina_comparaciones WHERE id = ? AND decision IS NULL').bind(x.id).run();
  return reply<'deleteCostesComparacionesById'>(c, { ok: true });
});
