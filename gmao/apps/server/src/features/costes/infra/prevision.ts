import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { optionalNumber, optionalText, param, text } from '../../../shared/http.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { preventivoPorAnios } from '../../preventivo/infra/coste-previsto.ts';
import { ANIOS, media, nada, type Parte, suma } from '../domain/prevision.ts';
import { comprometido } from './cargos.ts';
import { gastoDelAnio } from './gasto.ts';
import { presupuestosDe, totalPresupuesto } from './presupuestos.ts';

/**
 * Lo que costará el mantenimiento los próximos años, y las previsiones guardadas con lo que se supuso (ADR 0196). No
 * cambia ningún precio ni el presupuesto. Se monta en /api/costes.
 */
export const prevision = new Hono<AppEnv>();

type Anio = OpResponse<'getCostesPrevision'>['anios'][number];
type Linea = Anio['lineas'][number];

/** Las cuentas de hoy: los planes y los contratos, por lo que tocará; lo demás, por lo que se suele gastar. */
async function cuentas(db: D1Database, u: SessionUser) {
  const hoy = new Date().toISOString().slice(0, 10);
  const este = Number(hoy.slice(0, 4));
  const vienen = Array.from({ length: ANIOS }, (_, i) => este + 1 + i);
  const [planes, pasados, cuotas] = await Promise.all([
    preventivoPorAnios(db, u, vienen),
    Promise.all(vienen.map((_, i) => gastoDelAnio(db, u, este - 1 - i))),
    Promise.all(vienen.map((a) => comprometido(db, u, a, hoy))),
  ]);
  // Un año sin ningún gasto es que todavía no se usaba el programa: no baja la media.
  const conGasto = pasados
    .map((p, i) => ({ anio: este - 1 - i, h: p.habitual }))
    .filter(({ h }) => Object.values(h).some((x) => suma(x) > 0));
  const de = (k: (typeof conGasto)[number]['h'] extends Record<infer K, Parte> ? K : never) =>
    media(conGasto.map((x) => x.h[k]));
  const habitual = { averias: de('correctiva'), mejoras: de('mejora'), otros: de('general') };
  return {
    hoy,
    anios: vienen.map((anio, i): Anio => {
      const { mano_obra, materiales, externo } = planes.anios[i]!;
      const linea = (concepto: Linea['concepto'], p: Parte): Linea => ({ concepto, ...p });
      return {
        anio,
        lineas: [
          linea('preventivo', { mano_obra, materiales, externo }),
          linea('contratos', { ...nada(), externo: cuotas[i]!.cuotas }),
          linea('averias', habitual.averias),
          linea('mejoras', habitual.mejoras),
          linea('otros', habitual.otros),
        ],
      };
    }),
    mirados: conGasto.map((x) => x.anio).reverse(),
    preventivo_medio: conGasto.length ? Math.round(suma(de('preventiva')) * 100) / 100 : null,
    ...{ sin_precio: planes.sin_precio, sin_fecha: planes.sin_fecha },
  };
}

/** Las guardadas son de toda la organización: quien solo ve algunas máquinas no las ve. */
async function guardadasDe(db: D1Database, u: SessionUser) {
  if (u.activos) return [];
  const org = orgDe(u);
  const SUYAS = '(SELECT id FROM previsiones WHERE organizacion_id = ? ORDER BY id DESC LIMIT 50)';
  const [cabezas, lineas, escenarios] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `SELECT x.id, x.notas, x.creado, p.nombre AS usuario FROM previsiones x LEFT JOIN usuarios p ON p.id = x.usuario_id
         WHERE x.organizacion_id = ? ORDER BY x.id DESC LIMIT 50`,
      )
      .bind(org),
    db
      .prepare(
        `SELECT prevision_id, anio, concepto, mano_obra, materiales, externo FROM prevision_lineas
         WHERE prevision_id IN ${SUYAS} ORDER BY anio, rowid`,
      )
      .bind(org),
    db
      .prepare(
        `SELECT prevision_id, nombre, mano_obra, materiales, externo, averias, imprevistos FROM prevision_escenarios
         WHERE prevision_id IN ${SUYAS} ORDER BY orden`,
      )
      .bind(org),
  ]);
  type Guardada = OpResponse<'getCostesPrevision'>['guardadas'][number];
  type De<T> = T & { prevision_id: number };
  const [ls, es] = [
    lineas!.results as unknown as De<Linea & { anio: number }>[],
    escenarios!.results as unknown as De<Guardada['escenarios'][number]>[],
  ];
  return (cabezas!.results as unknown as Omit<Guardada, 'anios' | 'escenarios'>[]).map((x): Guardada => {
    const suyas = ls.filter((l) => l.prevision_id === x.id);
    return {
      ...x,
      anios: [...new Set(suyas.map((l) => l.anio))].map((anio) => ({
        anio,
        lineas: suyas
          .filter((l) => l.anio === anio)
          .map(({ concepto, mano_obra, materiales, externo }) => ({ concepto, mano_obra, materiales, externo })),
      })),
      escenarios: es
        .filter((e) => e.prevision_id === x.id)
        .map(({ nombre, mano_obra, materiales, externo, averias, imprevistos }) => ({
          ...{ nombre, mano_obra, materiales, externo, averias, imprevistos },
        })),
    };
  });
}

prevision.get('/prevision', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const r = await cuentas(db, u);
  const [guardadas, ...pres] = await Promise.all([
    guardadasDe(db, u),
    ...r.anios.map(async ({ anio }) => ({
      anio,
      importe: totalPresupuesto(await presupuestosDe(db, orgDe(u), anio), (l) => l.importe),
    })),
  ]);
  return reply<'getCostesPrevision'>(c, { ...r, presupuestos: pres, guardadas });
});

prevision.post('/prevision', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  if (u.activos) fail(403, 'Solo ves algunas máquinas, y esto es de toda la empresa');
  const b = await readOpBody<'postCostesPrevision'>(c);
  const lista = Array.isArray(b.escenarios) ? b.escenarios : [];
  if (!lista.length || lista.length > 5) fail(400, 'Hay que guardar entre uno y cinco casos');
  const sube = (v: unknown, campo: string) => optionalNumber(v, campo, -50, 100) ?? 0;
  const escenarios = lista.map((e) => ({
    nombre: text(e.nombre, 'nombre', 60),
    mano_obra: sube(e.mano_obra, 'Lo que sube la mano de obra'),
    materiales: sube(e.materiales, 'Lo que suben los repuestos'),
    externo: sube(e.externo, 'Lo que suben los proveedores'),
    averias: optionalNumber(e.averias, 'Averías', -100, 300) ?? 0,
    imprevistos: optionalNumber(e.imprevistos, 'Imprevistos', 0, 100) ?? 0,
  }));
  const notas = optionalText(b.notas, 500);
  const { anios } = await cuentas(db, u);
  const lineas = anios.flatMap((a) => a.lineas.map((l) => ({ anio: a.anio, ...l })));
  const ULTIMA = '(SELECT MAX(id) FROM previsiones WHERE organizacion_id = ?1)';
  const org = orgDe(u);
  const [nueva] = await db.batch<{ id: number }>([
    db
      .prepare('INSERT INTO previsiones (organizacion_id, notas, usuario_id) VALUES (?, ?, ?) RETURNING id')
      .bind(org, notas, u.id),
    db
      .prepare(
        `INSERT INTO prevision_lineas (prevision_id, anio, concepto, mano_obra, materiales, externo)
         SELECT ${ULTIMA}, value ->> 'anio', value ->> 'concepto', value ->> 'mano_obra', value ->> 'materiales',
           value ->> 'externo' FROM json_each(?2)`,
      )
      .bind(org, JSON.stringify(lineas)),
    db
      .prepare(
        `INSERT INTO prevision_escenarios (prevision_id, orden, nombre, mano_obra, materiales, externo, averias, imprevistos)
         SELECT ${ULTIMA}, key, value ->> 'nombre', value ->> 'mano_obra', value ->> 'materiales', value ->> 'externo',
           value ->> 'averias', value ->> 'imprevistos' FROM json_each(?2)`,
      )
      .bind(org, JSON.stringify(escenarios)),
  ]);
  return reply<'postCostesPrevision'>(c, { id: nueva!.results[0]!.id }, 201);
});

prevision.delete('/prevision/:id', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const x =
    (!u.activos &&
      (await db
        .prepare('SELECT id, notas, creado FROM previsiones WHERE id = ? AND organizacion_id = ?')
        .bind(param(c), orgDe(u))
        .first<{ id: number; notas: string; creado: string }>())) ||
    fail(404, 'Esa previsión no existe');
  await db.batch([
    db.prepare('DELETE FROM previsiones WHERE id = ?').bind(x.id),
    auditar(c, {
      ...{
        organizacion_id: orgDe(u),
        accion: 'costes.quitar_prevision',
        modulo: 'costes',
        objeto: `prevision:${x.id}`,
      },
      detalle: [`Del ${x.creado.slice(0, 10)}`, x.notas].filter(Boolean).join(': '),
    }),
  ]);
  return reply<'deleteCostesPrevisionById'>(c, { ok: true });
});
