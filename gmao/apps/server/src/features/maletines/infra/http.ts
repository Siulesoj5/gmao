import { permisosDeSalida } from '../../almacen/infra/protegido.ts';
import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import {
  nowStamp,
  optionalId,
  optionalInteger,
  optionalNumber,
  optionalText,
  param,
  text,
} from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { avisoStockBajo } from '../../almacen/infra/avisos.ts';
import { loteQueSale, porQueEseLote } from '../../almacen/infra/lotes.ts';
import { estadoRepuesto, sentenciasMovimiento } from '../../almacen/infra/stock.ts';
import { sin } from '../../entregas/infra/consultas.ts';
import { type Aparato, aptitud } from '../../instrumentos/domain/aptitud.ts';
import { actuacionesVivas } from '../../instrumentos/infra/consultas.ts';
import { comprobarPersona } from '../../mejora/infra/http.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { enTexto, loQueFalta, repaso } from '../domain/maletin.ts';
import { leerMaletines, type Maletin } from './consultas.ts';

/**
 * Maletines: herramientas, aparatos y material que van juntos. Los prepara quien lleva el almacén; quien lo lleva ve el
 * suyo y cuenta lo que hay. Se monta en /api/maletines.
 */
export const maletines = new Hono<AppEnv>();

const hoy = () => nowStamp().slice(0, 10);
const redondo = (n: number) => Math.round(n * 10_000) / 10_000;
const apuntar = (c: Context<AppEnv>, id: number, accion: string, detalle: string) =>
  auditar(c, {
    ...{ organizacion_id: orgDe(c.get('user')), modulo: 'almacen', objeto: `maletin:${id}` },
    ...{ accion, detalle },
  });

/** Todos, o solo los que lleva quien pregunta si no lleva el almacén. */
maletines.get('/', async (c) => {
  const u = c.get('user');
  const org = orgDe(u);
  const ms = tiene(u, 'almacen.gestionar')
    ? await leerMaletines(c.env.DB, 'm.organizacion_id = ?', org)
    : await leerMaletines(c.env.DB, 'm.persona_id = ? AND m.organizacion_id = ?', u.id, org);
  return reply<'getMaletines'>(
    c,
    ms.map((m) => ({
      ...{ id: m.id, nombre: m.nombre, donde: m.donde, persona_id: m.persona_id, persona: m.persona },
      ...{ revisado: m.revisado, toca: m.toca, falta: m.falta },
    })),
  );
});

/** El maletín, si lo lleva quien pregunta o quien pregunta lleva el almacén. */
async function suyo(c: Context<AppEnv>): Promise<Maletin> {
  const u = c.get('user');
  const [m] = await leerMaletines(c.env.DB, 'm.id = ? AND m.organizacion_id = ?', param(c), orgDe(u));
  if (!m || (m.persona_id !== u.id && !tiene(u, 'almacen.gestionar'))) fail(404, 'Ese maletín no existe');
  return m;
}
const gestionado = (c: Context<AppEnv>) => (requirePermiso(c, 'almacen.gestionar'), suyo(c));

maletines.get('/:id', async (c) => {
  const m = await suyo(c);
  const { results: revisiones } = await c.env.DB.prepare(
    `SELECT v.id, v.creado, u.nombre AS quien, v.no_estaba, v.falta, v.nota FROM maletin_revisiones v
     LEFT JOIN usuarios u ON u.id = v.usuario_id WHERE v.maletin_id = ? ORDER BY v.id DESC LIMIT 100`,
  )
    .bind(m.id)
    .all<OpResponse<'getMaletinesById'>['revisiones'][number]>();
  return reply<'getMaletinesById'>(c, {
    ...{ id: m.id, nombre: m.nombre, donde: m.donde, persona_id: m.persona_id, persona: m.persona },
    ...{ cada_meses: m.cada_meses, revisado: m.revisado, toca: m.toca, falta: m.falta, revisiones },
    lineas: m.lineas.map((n) => sin(n, 'maletin_id')),
    contenido: m.contenido.map((n) => sin(n, 'maletin_id')),
  });
});

/** Los datos que llegan, comprobados. `quien` es el maletín al que van las líneas (SQL fijo). */
async function campos(c: Context<AppEnv>, quien: string) {
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const b = await readOpBody<'postMaletines'>(c);
  const lineas = (Array.isArray(b.lineas) ? (b.lineas as Record<string, unknown>[]) : []).map((n) => {
    const repuesto_id = optionalId(n.repuesto_id, 'Artículo');
    const instrumento_id = optionalId(n.instrumento_id, 'Aparato');
    if ((repuesto_id === null) === (instrumento_id === null)) fail(400, 'Cada cosa es un artículo o un aparato');
    const cantidad = instrumento_id === null ? (optionalNumber(n.cantidad, 'Cantidad', 0.001, 10_000) ?? 1) : 1;
    return { repuesto_id, instrumento_id, cantidad };
  });
  if (!lineas.length) fail(400, 'Pon al menos una cosa');
  if (lineas.length > 200) fail(400, 'Como mucho 200 cosas');
  if (new Set(lineas.map((n) => `${n.repuesto_id}/${n.instrumento_id}`)).size !== lineas.length)
    fail(400, 'Hay algo repetido');
  const mal = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM json_each(?1) j WHERE NOT EXISTS (SELECT 1 FROM repuestos WHERE id = j.value ->> 'repuesto_id')
         AND NOT EXISTS (SELECT 1 FROM instrumentos WHERE id = j.value ->> 'instrumento_id' AND organizacion_id = ?2)`,
    )
    .bind(JSON.stringify(lineas), org)
    .first<number>('n');
  if (mal) fail(400, 'Alguna de esas cosas no existe');
  const persona = optionalId(b.persona_id, 'Quién lo lleva');
  await comprobarPersona(db, persona, org);
  return {
    datos: [
      text(b.nombre, 'el nombre', 120),
      optionalText(b.donde, 120),
      persona,
      optionalInteger(b.cada_meses, 'Cada cuántos meses', 1, 60) ?? 6,
    ] as const,
    persona,
    lineas: db
      .prepare(
        `INSERT INTO maletin_lineas (maletin_id, repuesto_id, instrumento_id, cantidad)
         SELECT ${quien}, value ->> 'repuesto_id', value ->> 'instrumento_id', value ->> 'cantidad' FROM json_each(?)`,
      )
      .bind(JSON.stringify(lineas)),
  };
}

const avisarA = (c: Context<AppEnv>, persona: number | null, antes: number | null, texto: string) =>
  persona === null || persona === antes
    ? []
    : sentenciasNotificar(c.env.DB, {
        ...{ para: [persona], tipo: 'material', salvo: c.get('user').id, enlace: '/cuenta', texto },
      });

maletines.post('/', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const f = await campos(c, '(SELECT MAX(id) FROM maletines)');
  const [r] = await db.batch<{ id: number }>([
    db
      .prepare(
        'INSERT INTO maletines (nombre, donde, persona_id, cada_meses, organizacion_id) VALUES (?, ?, ?, ?, ?) RETURNING id',
      )
      .bind(...f.datos, orgDe(c.get('user'))),
    f.lineas,
    ...avisarA(c, f.persona, null, `Llevas el maletín «${f.datos[0]}»`),
  ]);
  const id = r!.results[0]!.id;
  await apuntar(c, id, 'maletin.cambio', `Alta: ${f.datos[0]}`).run();
  return reply<'postMaletines'>(c, { id }, 201);
});

maletines.put('/:id', async (c) => {
  const m = await gestionado(c);
  const db = c.env.DB;
  const f = await campos(c, String(m.id));
  await db.batch([
    db
      .prepare('UPDATE maletines SET nombre = ?, donde = ?, persona_id = ?, cada_meses = ? WHERE id = ?')
      .bind(...f.datos, m.id),
    db.prepare('DELETE FROM maletin_lineas WHERE maletin_id = ?').bind(m.id),
    f.lineas,
    ...avisarA(c, f.persona, m.persona_id, `Llevas el maletín «${f.datos[0]}»: cuenta lo que hay dentro`),
    apuntar(c, m.id, 'maletin.cambio', `Cambio: ${f.datos[0]}`),
  ]);
  return reply<'putMaletinesById'>(c, { ok: true });
});

/** Dejar de usarlo. Antes hay que sacar lo que lleva, para saber dónde queda. */
maletines.delete('/:id', async (c) => {
  const m = await gestionado(c);
  if (m.contenido.length) fail(409, 'Saca antes lo que lleva dentro');
  const db = c.env.DB;
  await db.batch([
    exigir(db, 'NOT EXISTS (SELECT 1 FROM maletin_contenido WHERE maletin_id = ?)', m.id),
    db.prepare("UPDATE maletines SET retirado = datetime('now') WHERE id = ?").bind(m.id),
    apuntar(c, m.id, 'maletin.cambio', `Baja: ${m.nombre}`),
  ]);
  return reply<'deleteMaletinesById'>(c, { ok: true });
});

/** Meter algo que le falta. Lo del almacén sale de sus existencias; un aparato tiene que estar bien y no tenerlo nadie. */
maletines.post('/:id/meter', async (c) => {
  const m = await gestionado(c);
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const b = await readOpBody<'postMaletinesByIdMeter'>(c);
  const n = m.lineas.find((x) => x.id === optionalId(b.linea_id, 'Qué')) ?? fail(400, 'Eso no va en este maletín');
  if (n.falta <= 0) fail(409, 'De eso no falta nada');
  let sentencias: D1PreparedStatement[];
  let cantidad = 1;
  if (n.instrumento_id !== null) {
    const x = (await db
      .prepare('SELECT codigo, estado, restriccion, error_maximo, regla FROM instrumentos WHERE id = ?')
      .bind(n.instrumento_id)
      .first<Aparato & { codigo: string }>())!;
    const a = aptitud(x, await actuacionesVivas(db, org, n.instrumento_id), hoy());
    if (a.aptitud !== 'apto' && a.aptitud !== 'restringido')
      fail(409, `${x.codigo} no se puede meter: ${a.motivo.toLowerCase()}`);
    const libre = `NOT EXISTS (SELECT 1 FROM material_entregas WHERE instrumento_id = ? AND quedan > 0)
      AND NOT EXISTS (SELECT 1 FROM maletin_contenido WHERE instrumento_id = ?)`;
    const ids = [n.instrumento_id, n.instrumento_id];
    if (
      !(await db
        .prepare(`SELECT ${libre} AS si`)
        .bind(...ids)
        .first<number>('si'))
    )
      fail(409, `${x.codigo} lo tiene alguien o está en otro maletín`);
    sentencias = [
      exigir(db, libre, ...ids),
      db
        .prepare('INSERT INTO maletin_contenido (maletin_id, instrumento_id, cantidad) VALUES (?, ?, 1)')
        .bind(m.id, n.instrumento_id),
    ];
  } else {
    const almacen_id = optionalId(b.almacen_id, 'Almacén') ?? fail(400, 'Elige de qué almacén sale');
    cantidad = optionalNumber(b.cantidad, 'Cantidad', 0.001, 10_000) ?? n.falta;
    if (cantidad > n.falta) fail(400, `Solo faltan ${n.falta}`);
    const r = await estadoRepuesto(db, n.repuesto_id!, almacen_id, org);
    if (r.enAlmacen < cantidad) fail(409, `En ese almacén quedan ${r.enAlmacen}`);
    const lote_id = await loteQueSale(db, org, r, almacen_id, b.lote_id, cantidad, true);
    const salta = await porQueEseLote(db, lote_id, almacen_id, b.motivo_lote);
    const uso = await permisosDeSalida(db, org, { almacen: almacen_id, repuesto: r.id, cantidad, persona: u.id });
    sentencias = [
      ...uso.comprobar,
      exigir(
        db,
        'COALESCE((SELECT cantidad FROM existencias WHERE repuesto_id = ? AND almacen_id = ?), 0) >= ?',
        ...[r.id, almacen_id, cantidad],
      ),
      ...sentenciasMovimiento(db, {
        ...{ repuesto_id: r.id, almacen_id, cantidad: -cantidad, precio: r.precio, usuario_id: u.id, lote_id },
        ...uso.movimiento,
        ...{ tipo: 'salida', comentario: [`Para el maletín ${m.nombre}`, salta].filter(Boolean).join('. ') },
      }),
      db
        .prepare('INSERT INTO maletin_contenido (maletin_id, repuesto_id, lote_id, cantidad) VALUES (?, ?, ?, ?)')
        .bind(m.id, r.id, lote_id, cantidad),
    ];
  }
  await db.batch([...sentencias, apuntar(c, m.id, 'maletin.mete', enTexto([{ nombre: n.nombre, n: cantidad }]))]);
  if (n.repuesto_id !== null) await avisoStockBajo(db, n.repuesto_id, org);
  return reply<'postMaletinesByIdMeter'>(c, { ok: true }, 201);
});

/** Deja una cosa del maletín con lo que queda de ella, si nadie la ha tocado mientras tanto. */
const dejar = (db: D1Database, x: { id: number; cantidad: number }, quedan: number) => [
  exigir(db, '(SELECT cantidad FROM maletin_contenido WHERE id = ?) = ?', x.id, x.cantidad),
  quedan > 0
    ? db.prepare('UPDATE maletin_contenido SET cantidad = ? WHERE id = ?').bind(quedan, x.id)
    : db.prepare('DELETE FROM maletin_contenido WHERE id = ?').bind(x.id),
];

/** Sacar algo que está bien: lo del almacén vuelve a sus existencias. */
maletines.post('/:id/sacar', async (c) => {
  const m = await gestionado(c);
  const db = c.env.DB;
  const u = c.get('user');
  const b = await readOpBody<'postMaletinesByIdSacar'>(c);
  const id = optionalId(b.contenido_id, 'Qué');
  const x = m.contenido.find((k) => k.id === id) ?? fail(400, 'Eso no está en el maletín');
  const cantidad = optionalNumber(b.cantidad, 'Cantidad', 0.001, 10_000) ?? x.cantidad;
  if (cantidad > x.cantidad) fail(400, `Solo hay ${x.cantidad}`);
  const sentencias = dejar(db, x, redondo(x.cantidad - cantidad));
  if (x.repuesto_id !== null) {
    const almacen_id = optionalId(b.almacen_id, 'Almacén') ?? fail(400, 'Elige a qué almacén vuelve');
    const r = await estadoRepuesto(db, x.repuesto_id, almacen_id, orgDe(u));
    const lote_id = await db
      .prepare('SELECT lote_id FROM maletin_contenido WHERE id = ?')
      .bind(x.id)
      .first<number | null>('lote_id');
    sentencias.push(
      ...sentenciasMovimiento(db, {
        ...{ repuesto_id: r.id, almacen_id, cantidad, precio: r.precio, usuario_id: u.id, lote_id },
        ...{ tipo: 'devolucion', comentario: `Del maletín ${m.nombre}` },
      }),
    );
  }
  await db.batch([...sentencias, apuntar(c, m.id, 'maletin.saca', enTexto([{ nombre: x.nombre, n: cantidad }]))]);
  return reply<'postMaletinesByIdSacar'>(c, { ok: true }, 201);
});

/**
 * Contar lo que hay. Lo que no está deja de constar: se ha gastado o se ha perdido. Un aparato que no aparece queda fuera
 * de servicio, para que nadie cuente con él. Lo puede hacer quien lo lleva.
 */
maletines.post('/:id/revisiones', async (c) => {
  const m = await suyo(c);
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const b = await readOpBody<'postMaletinesByIdRevisiones'>(c);
  const cuenta = new Map(
    (Array.isArray(b.cuenta) ? (b.cuenta as Record<string, unknown>[]) : []).map((x) => [
      optionalId(x.contenido_id, 'Qué') ?? fail(400, 'Falta qué has contado'),
      optionalNumber(x.hay, 'Cuántos hay', 0, 10_000) ?? fail(400, 'Pon cuántos hay de cada cosa'),
    ]),
  );
  if (cuenta.size !== m.contenido.length || m.contenido.some((x) => !cuenta.has(x.id)))
    fail(409, 'Lo que lleva ha cambiado mientras lo contabas: vuelve a mirarlo');
  const contado = m.contenido.map((x) => ({ ...x, antes: x.cantidad, cantidad: cuenta.get(x.id)! }));
  const demas = contado.find((x) => x.cantidad > x.antes);
  if (demas) fail(400, `De «${demas.nombre}» constan ${demas.antes}: si has metido más, tiene que salir del almacén`);
  const menos = contado.filter((x) => x.cantidad < x.antes);
  const no_estaba = enTexto(menos.map((x) => ({ nombre: x.nombre, n: redondo(x.antes - x.cantidad) })));
  const falta = loQueFalta(repaso(m.lineas, contado, hoy()));
  const nota = optionalText(b.nota, 300);
  const perdidos = menos.filter((x) => x.instrumento_id !== null).map((x) => x.instrumento_id);
  const datos = JSON.stringify(menos.map((x) => ({ id: x.id, antes: x.antes, hay: x.cantidad })));
  await db.batch([
    exigir(
      db,
      `NOT EXISTS (SELECT 1 FROM json_each(?) j WHERE NOT EXISTS (SELECT 1 FROM maletin_contenido x
         WHERE x.id = j.value ->> 'id' AND x.cantidad = j.value ->> 'antes'))`,
      datos,
    ),
    db
      .prepare(
        `DELETE FROM maletin_contenido WHERE id IN (SELECT value ->> 'id' FROM json_each(?) WHERE value ->> 'hay' = 0)`,
      )
      .bind(datos),
    db
      .prepare(
        `UPDATE maletin_contenido SET cantidad = (SELECT value ->> 'hay' FROM json_each(?1) WHERE value ->> 'id' = maletin_contenido.id)
         WHERE id IN (SELECT value ->> 'id' FROM json_each(?1))`,
      )
      .bind(datos),
    ...(perdidos.length
      ? [
          db
            .prepare(
              `UPDATE instrumentos SET estado = 'fuera_servicio', estado_motivo = ?
               WHERE estado = 'en_uso' AND id IN (SELECT value FROM json_each(?))`,
            )
            .bind(`No estaba en el maletín ${m.nombre}`, JSON.stringify(perdidos)),
        ]
      : []),
    db
      .prepare('INSERT INTO maletin_revisiones (maletin_id, usuario_id, no_estaba, falta, nota) VALUES (?, ?, ?, ?, ?)')
      .bind(m.id, u.id, no_estaba, falta, nota),
    ...(falta
      ? sentenciasNotificar(db, {
          ...{ para: 'almacen.gestionar', organizacion: org, tipo: 'material', salvo: u.id },
          ...{ texto: `Al maletín «${m.nombre}» le falta: ${falta}`.slice(0, 300), enlace: `/maletines/${m.id}` },
        })
      : []),
    apuntar(c, m.id, 'maletin.cuenta', no_estaba ? `No estaba: ${no_estaba}`.slice(0, 500) : 'Estaba todo'),
  ]);
  return reply<'postMaletinesByIdRevisiones'>(c, { falta }, 201);
});
