import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { oneOf, optionalId, optionalInteger, optionalNumber, optionalText } from '../../../shared/http.ts';
import { limites } from '../../restricciones/infra/http.ts';
import { segunPesos } from '../domain/reparto.ts';
import { gastoDelAnio } from './gasto.ts';

/**
 * Los gastos que son de todo el taller (la luz, el compresor, un contrato general) repartidos entre las máquinas, para
 * saber lo que cuesta cada una con todo. Solo es una cuenta: ningún gasto cambia de sitio. Se monta en /api/costes.
 */
export const comunes = new Hono<AppEnv>();

const CLAVES = ['iguales', 'gasto', 'valor', 'horas', 'piezas', 'mano'] as const;
type Datos = OpResponse<'getCostesComunes'>;
const r2 = (n: number) => Math.round(n * 100) / 100;

function pedirAnio(v: unknown): number {
  return optionalInteger(v, 'Año', 2000, 2100) ?? new Date().getUTCFullYear();
}

/** Lo que hay que repartir, y de cada máquina en uso, lo que puede servir para repartirlo. */
async function cuentas(c: Context<AppEnv>, anio: number) {
  const u = c.get('user');
  const db = c.env.DB;
  // Con solo unas máquinas a la vista, a esas les tocaría lo de todas.
  if (u.activos) fail(403, 'Para repartir los gastos de todas hay que ver todas las máquinas');
  const [gasto, limite, [filas, usos, piezas]] = await Promise.all([
    gastoDelAnio(db, u, anio),
    limites(db, u, 'activos'),
    db.batch<Record<string, unknown>>([
      db.prepare(
        `SELECT a.id, a.codigo, a.nombre, a.valor_reposicion AS valor FROM activos a
         WHERE a.estado <> 'baja' AND ${filtroActivos(u)} ORDER BY a.codigo`,
      ),
      ...(['horas FROM usos', 'piezas FROM produccion'] as const).map((x) => {
        const [que, , tabla] = x.split(' ') as [string, string, string];
        return db
          .prepare(
            `SELECT x.activo_id, SUM(x.${que}) AS n FROM ${tabla} x JOIN activos a ON a.id = x.activo_id
             WHERE x.fecha BETWEEN ?1 || '-01-01' AND ?1 || '-12-31' AND ${filtroActivos(u)} GROUP BY x.activo_id`,
          )
          .bind(String(anio));
      }),
    ]),
  ]);
  const de = (r: { results: unknown[] } | undefined) =>
    new Map((r!.results as { activo_id: number; n: number }[]).map((x) => [x.activo_id, x.n]));
  const [h, n] = [de(usos), de(piezas)];
  const oculto = limite.ocultos.includes('valor_reposicion');
  return {
    comun: r2(gasto.sinMaquina),
    maquinas: (filas!.results as { id: number; codigo: string; nombre: string; valor: number | null }[]).map((a) => ({
      ...{ id: a.id, codigo: a.codigo, nombre: a.nombre },
      gasto: r2(gasto.activos.get(a.id)?.total ?? 0),
      valor: oculto ? null : a.valor,
      horas: r2(h.get(a.id) ?? 0),
      piezas: n.get(a.id) ?? 0,
    })),
  };
}

comunes.get('/comunes', async (c) => {
  const anio = pedirAnio(c.req.query('anio'));
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const hay = await cuentas(c, anio);
  const ULTIMOS =
    '(SELECT id FROM repartos_comunes WHERE organizacion_id = ?1 AND anio = ?2 ORDER BY id DESC LIMIT 10)';
  const [cabezas, partes] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `SELECT x.id, x.clave, x.importe, x.motivo, x.creado, p.nombre AS usuario FROM repartos_comunes x
         LEFT JOIN usuarios p ON p.id = x.usuario_id WHERE x.id IN ${ULTIMOS} ORDER BY x.id DESC`,
      )
      .bind(org, anio),
    db
      .prepare(
        `SELECT x.reparto_id, x.activo_id, a.codigo, x.peso, x.importe FROM reparto_comun_partes x
         JOIN activos a ON a.id = x.activo_id WHERE x.reparto_id IN ${ULTIMOS} ORDER BY a.codigo`,
      )
      .bind(org, anio),
  ]);
  const suyas = partes!.results as ({ reparto_id: number } & Datos['guardados'][number]['partes'][number])[];
  return reply<'getCostesComunes'>(c, {
    anio,
    ...hay,
    guardados: (cabezas!.results as Omit<Datos['guardados'][number], 'partes'>[]).map((g) => ({
      ...g,
      partes: suyas
        .filter((p) => p.reparto_id === g.id)
        .map((p) => ({ activo_id: p.activo_id, codigo: p.codigo, peso: p.peso, importe: p.importe })),
    })),
  });
});

comunes.post('/comunes', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const b = await readOpBody<'postCostesComunes'>(c);
  const anio = pedirAnio(b.anio);
  const clave = oneOf(b.clave, CLAVES, 'Según qué se reparte');
  const motivo = optionalText(b.motivo, 300);
  const { comun, maquinas } = await cuentas(c, anio);
  if (!(comun > 0)) fail(409, `En ${anio} no hay gastos de todas que repartir`);
  const aMano = new Map<number, number>();
  if (clave === 'mano') {
    if (!Array.isArray(b.pesos)) fail(400, 'Di cuánto le toca a cada máquina');
    for (const p of b.pesos) {
      const id = optionalId(p?.activo_id, 'Máquina') ?? fail(400, 'Falta la máquina');
      if (!maquinas.some((m) => m.id === id)) fail(404, 'Esa máquina no existe');
      aMano.set(id, optionalNumber(p?.peso, 'Lo que le toca', 0, 1_000_000_000) ?? 0);
    }
  }
  const pesos = maquinas.map((m) =>
    clave === 'iguales' ? 1 : clave === 'mano' ? (aMano.get(m.id) ?? 0) : (m[clave] ?? 0),
  );
  if (!pesos.some((p) => p > 0)) fail(409, 'Ninguna máquina tiene ese dato: reparte de otra forma');
  const importes = segunPesos(comun, pesos);
  const partes = maquinas
    .map((m, i) => ({ activo_id: m.id, peso: pesos[i]!, importe: importes[i]! }))
    .filter((p) => p.peso > 0);
  const r = await db.batch<{ id: number }>([
    db
      .prepare(
        `INSERT INTO repartos_comunes (organizacion_id, anio, clave, importe, motivo, usuario_id)
         VALUES (?, ?, ?, ?, ?, ?) RETURNING id`,
      )
      .bind(orgDe(u), anio, clave, comun, motivo, u.id),
    db
      .prepare(
        `INSERT INTO reparto_comun_partes (reparto_id, activo_id, peso, importe)
         SELECT (SELECT max(id) FROM repartos_comunes), value ->> 'activo_id', value ->> 'peso', value ->> 'importe'
         FROM json_each(?)`,
      )
      .bind(JSON.stringify(partes)),
    auditar(c, {
      ...{ accion: 'costes.comunes', modulo: 'costes', objeto: `anio:${anio}`, motivo },
      detalle: `${comun.toLocaleString('es-ES')} € entre ${partes.length} máquinas (${clave})`,
    }),
  ]);
  return reply<'postCostesComunes'>(c, { id: r[0]!.results[0]!.id }, 201);
});
