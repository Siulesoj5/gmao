import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { isoDate, nowStamp, optionalNumber, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { ajustesDe } from '../../organizaciones/infra/ajustes.ts';
import { valorar } from '../domain/paradas.ts';

/** Lo que se pierde mientras las máquinas están paradas. Aparte del coste de mantenimiento. Se monta en /api/costes. */
export const costeParadas = new Hono<AppEnv>();

type Respuesta = OpResponse<'getCostesParadas'>;
const r2 = (n: number) => Math.round(n * 100) / 100;
const otraPersona = async (c: Context<AppEnv>) =>
  (await ajustesDe(c.env.DB, orgDe(c.get('user')))).validar_otra_persona === '1';

costeParadas.get('/paradas', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const anio = Number(c.req.query('anio')) || new Date().getUTCFullYear();
  if (anio < 2000 || anio > 2100) fail(400, 'Año no válido');
  const [ordenes, tarifas, maquinas] = await Promise.all([
    // Una avería para la máquina desde que se ve; lo demás, desde que se empieza.
    db
      .prepare(
        `SELECT x.*, substr(x.desde, 1, 10) AS dia, unixepoch(x.desde) / 3600.0 AS inicio FROM (
           SELECT o.id, o.titulo, o.tipo, o.activo_id, o.fin, o.horas_parada AS horas,
             COALESCE(CASE WHEN o.tipo = 'correctiva' THEN COALESCE(o.detectada, o.creada) ELSE o.inicio END,
               datetime(o.fin, '-' || CAST(o.horas_parada * 3600 AS INTEGER) || ' seconds')) AS desde,
             COALESCE(r.horas, 0) AS recuperadas, COALESCE(r.motivo, '') AS recuperadas_motivo
           FROM ordenes o JOIN activos a ON a.id = o.activo_id LEFT JOIN parada_recuperadas r ON r.orden_id = o.id
           WHERE o.estado IN ('terminada', 'cerrada') AND o.horas_parada > 0
             AND o.fin >= ? AND o.fin < ? AND ${filtroActivos(u)}) x ORDER BY x.fin DESC, x.id DESC`,
      )
      .bind(`${anio}-01-01`, `${anio + 1}-01-01`)
      .all<
        Pick<Respuesta['paradas'][number], 'id' | 'titulo' | 'tipo' | 'activo_id' | 'horas' | 'recuperadas'> & {
          recuperadas_motivo: string;
          dia: string;
          inicio: number;
        }
      >(),
    db
      .prepare(
        `SELECT t.id, t.activo_id, a.codigo || ' · ' || a.nombre AS activo, t.euros_hora, t.margen_unidad,
           t.unidades_hora, t.desde, t.motivo, t.creado, p.nombre AS usuario, t.aprobada, q.nombre AS aprobada_por
         FROM parada_tarifas t JOIN activos a ON a.id = t.activo_id
         LEFT JOIN usuarios p ON p.id = t.usuario_id LEFT JOIN usuarios q ON q.id = t.aprobada_por_id
         WHERE ${filtroActivos(u)} ORDER BY t.id`,
      )
      .all<Respuesta['tarifas'][number]>(),
    db
      .prepare(`SELECT a.id, a.codigo, a.nombre, a.padre_id FROM activos a WHERE ${filtroActivos(u)}`)
      .all<{ id: number; codigo: string; nombre: string; padre_id: number | null }>(),
  ]);
  const porId = new Map(maquinas.results.map((m) => [m.id, m]));
  const nombre = (id: number) => `${porId.get(id)?.codigo} · ${porId.get(id)?.nombre}`;
  const valoradas = new Map(
    valorar(
      ordenes.results,
      tarifas.results.filter((t) => t.aprobada),
      new Map(maquinas.results.map((m) => [m.id, m.padre_id])),
    ).map((v) => [v.id, v]),
  );
  const paradas = ordenes.results.map((o) => {
    const v = valoradas.get(o.id)!;
    return {
      ...{ id: o.id, titulo: o.titulo, tipo: o.tipo, activo_id: o.activo_id, activo: nombre(o.activo_id), dia: o.dia },
      ...{ horas: o.horas, repetidas: v.repetidas, recuperadas: o.recuperadas, motivo: o.recuperadas_motivo },
      ...{ perdidas: v.perdidas, euros_hora: v.euros_hora, coste: v.coste },
      tarifa_de: v.ambito === null || v.ambito === o.activo_id ? null : nombre(v.ambito),
    };
  });
  const suma = new Map<number, Respuesta['maquinas'][number]>();
  for (const p of paradas) {
    const m = suma.get(p.activo_id) ?? {
      ...{ activo_id: p.activo_id, activo: p.activo, paradas: 0, horas: 0, sin_valorar: 0, coste: 0 },
    };
    m.paradas++;
    m.horas = r2(m.horas + p.perdidas);
    if (p.coste === null) m.sin_valorar = r2(m.sin_valorar + p.perdidas);
    m.coste = r2(m.coste + (p.coste ?? 0));
    suma.set(p.activo_id, m);
  }
  const lista = [...suma.values()].sort((x, y) => y.coste - x.coste || y.horas - x.horas);
  return reply<'getCostesParadas'>(c, {
    anio,
    coste: r2(lista.reduce((s, m) => s + m.coste, 0)),
    horas: r2(lista.reduce((s, m) => s + m.horas, 0)),
    sin_valorar: r2(lista.reduce((s, m) => s + m.sin_valorar, 0)),
    maquinas: lista,
    paradas,
    tarifas: tarifas.results.reverse(),
    puede_gestionar: tiene(u, 'costes.gestionar'),
  });
});

costeParadas.post('/paradas/tarifas', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const u = c.get('user');
  const db = c.env.DB;
  const b = await readOpBody<'postCostesParadasTarifas'>(c);
  const a = await db
    .prepare(`SELECT a.codigo FROM activos a WHERE a.id = ? AND ${filtroActivos(u)}`)
    .bind(Number(b.activo_id) || 0)
    .first<{ codigo: string }>();
  if (!a) fail(400, 'Elige la máquina');
  const margen = optionalNumber(b.margen_unidad, 'Lo que se gana con cada unidad', 0, 1_000_000);
  const unidades = optionalNumber(b.unidades_hora, 'Unidades por hora', 0, 1_000_000);
  if ((margen === null) !== (unidades === null))
    fail(400, 'Hacen falta las unidades por hora y lo que se gana con cada una');
  const euros =
    margen !== null
      ? r2(margen * unidades!)
      : (optionalNumber(b.euros_hora, 'Euros por hora', 0, 10_000_000) ?? fail(400, 'Di lo que se pierde en una hora'));
  const desde = isoDate(b.desde) ?? fail(400, 'Di desde qué día vale');
  const motivo = text(b.motivo, 'de dónde sale la cifra', 300);
  // Si en la organización valida otra persona, queda esperando.
  const aprobada = (await otraPersona(c)) ? null : nowStamp();
  const r = await db
    .prepare(
      `INSERT INTO parada_tarifas (activo_id, euros_hora, margen_unidad, unidades_hora, desde, motivo, usuario_id,
         aprobada, aprobada_por_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(Number(b.activo_id), euros, margen, unidades, desde, motivo, u.id, aprobada, aprobada && u.id)
    .run();
  await auditar(c, {
    ...{ accion: 'costes.tarifa_parada', modulo: 'costes', objeto: a.codigo },
    ...{ detalle: `${euros} €/h desde ${desde}`, motivo },
  }).run();
  return reply<'postCostesParadasTarifas'>(c, { id: r.meta.last_row_id, aprobada: aprobada !== null }, 201);
});

costeParadas.post('/paradas/tarifas/:id/decidir', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const u = c.get('user');
  const db = c.env.DB;
  const id = param(c);
  const { aprobar } = await readOpBody<'postCostesParadasTarifasDecidir'>(c);
  const t = await db
    .prepare(
      `SELECT t.usuario_id, t.aprobada, t.euros_hora, t.desde, a.codigo FROM parada_tarifas t
       JOIN activos a ON a.id = t.activo_id WHERE t.id = ? AND ${filtroActivos(u)}`,
    )
    .bind(id)
    .first<{ usuario_id: number | null; aprobada: string | null; euros_hora: number; desde: string; codigo: string }>();
  if (!t) fail(404, 'Esa tarifa no existe');
  if (t.aprobada) fail(409, 'Ya está aprobada');
  if (aprobar === true && t.usuario_id === u.id && (await otraPersona(c)))
    fail(409, 'La tiene que aprobar otra persona');
  await db.batch([
    exigir(db, '(SELECT aprobada IS NULL FROM parada_tarifas WHERE id = ?)', id),
    aprobar === true
      ? db
          .prepare('UPDATE parada_tarifas SET aprobada = ?, aprobada_por_id = ? WHERE id = ?')
          .bind(nowStamp(), u.id, id)
      : db.prepare('DELETE FROM parada_tarifas WHERE id = ?').bind(id),
    auditar(c, {
      accion: aprobar === true ? 'costes.aprobar_tarifa_parada' : 'costes.descartar_tarifa_parada',
      ...{ modulo: 'costes', objeto: t.codigo, detalle: `${t.euros_hora} €/h desde ${t.desde}` },
    }),
  ]);
  return reply<'postCostesParadasTarifasDecidir'>(c, { ok: true });
});

costeParadas.put('/paradas/ordenes/:id/recuperadas', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const u = c.get('user');
  const db = c.env.DB;
  const id = param(c);
  const b = await readOpBody<'putCostesParadasOrdenesRecuperadas'>(c);
  const o = await db
    .prepare(
      `SELECT o.horas_parada FROM ordenes o JOIN activos a ON a.id = o.activo_id
       WHERE o.id = ? AND o.estado IN ('terminada', 'cerrada') AND o.horas_parada > 0 AND ${filtroActivos(u)}`,
    )
    .bind(id)
    .first<{ horas_parada: number }>();
  if (!o) fail(404, 'Esa parada no existe');
  const horas = optionalNumber(b.horas, 'Horas recuperadas', 0, 10_000) ?? 0;
  if (horas > o.horas_parada) fail(400, 'No se pueden recuperar más horas de las que estuvo parada');
  const motivo = text(b.motivo, 'cómo se recuperaron', 300);
  await db.batch([
    db
      .prepare(
        `INSERT INTO parada_recuperadas (orden_id, horas, motivo, usuario_id) VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT (orden_id) DO UPDATE SET horas = ?2, motivo = ?3, usuario_id = ?4, creado = datetime('now')`,
      )
      .bind(id, horas, motivo, u.id),
    auditar(c, {
      ...{ accion: 'costes.parada_recuperada', modulo: 'costes', objeto: `orden ${id}`, detalle: `${horas} h`, motivo },
    }),
  ]);
  return reply<'putCostesParadasOrdenesRecuperadas'>(c, { ok: true });
});
