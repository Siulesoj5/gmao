import { permisosDeSalida } from '../../almacen/infra/protegido.ts';
import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import {
  isoDate,
  nowStamp,
  oneOf,
  optionalId,
  optionalNumber,
  optionalText,
  param,
  text,
} from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { avisoStockBajo } from '../../almacen/infra/avisos.ts';
import { loteQueSale, porQueEseLote } from '../../almacen/infra/lotes.ts';
import { estadoRepuesto, sentenciasMovimiento } from '../../almacen/infra/stock.ts';
import { type Aparato, aptitud } from '../../instrumentos/domain/aptitud.ts';
import { actuacionesVivas } from '../../instrumentos/infra/consultas.ts';
import { comprobarPersona } from '../../mejora/infra/http.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { cuandoCambiar, dotacionDe } from '../domain/dotacion.ts';
import { enManos, ficha, loQuePiden } from './consultas.ts';
import { dotaciones } from './dotaciones.ts';
import { recuentos } from './recuentos.ts';

/**
 * Herramientas, EPI y aparatos que se dan a cada persona. Los da y los recoge quien lleva el almacén; cada uno ve lo
 * suyo y dice si lo ha recibido. Se monta en /api/entregas.
 */
export const entregas = new Hono<AppEnv>();
entregas.route('/dotaciones', dotaciones);
entregas.route('/recuentos', recuentos);

const hoy = () => nowStamp().slice(0, 10);
const redondo = (n: number) => Math.round(n * 10_000) / 10_000;

/** Las personas de la organización y las que ya no están pero aún tienen algo. */
entregas.get('/', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const [{ results: personas }, vivas, pide] = await Promise.all([
    db
      .prepare(
        `SELECT u.id, u.nombre, u.activo = 1 AND EXISTS (SELECT 1 FROM relaciones r WHERE r.usuario_id = u.id
             AND r.organizacion_id = ?1 AND r.estado = 'activa' AND (r.hasta IS NULL OR r.hasta > datetime('now'))) AS sigue
         FROM usuarios u WHERE u.id IN (SELECT usuario_id FROM relaciones WHERE organizacion_id = ?1
           UNION SELECT persona_id FROM material_entregas WHERE organizacion_id = ?1 AND quedan > 0)
         ORDER BY u.nombre LIMIT 2000`,
      )
      .bind(org)
      .all<{ id: number; nombre: string; sigue: 0 | 1 }>(),
    enManos(db, org),
    loQuePiden(db, org),
  ]);
  const dia = hoy();
  const hace = new Date(Date.parse(dia) - 365 * 86_400_000).toISOString().slice(0, 10);
  return reply<'getEntregas'>(
    c,
    personas
      .map((p) => {
        const suyas = vivas.filter((e) => e.persona_id === p.id);
        const cuantas = (f: (e: (typeof vivas)[number]) => boolean) => suyas.filter(f).length;
        return {
          ...{ id: p.id, nombre: p.nombre, sigue: p.sigue === 1, tiene: suyas.length },
          sin_responder: cuantas((e) => e.respuesta === null),
          no_conformes: cuantas((e) => e.respuesta === 'no_conforme'),
          no_vueltas: cuantas((e) => e.vuelve !== null && e.vuelve < dia),
          por_cambiar: cuantas((e) => e.cambiar !== null && e.cambiar < dia),
          sin_comprobar: cuantas((e) => (e.comprobado ?? e.respondido ?? e.fecha).slice(0, 10) < hace),
          faltan: dotacionDe(
            pide.filter((x) => x.persona_id === p.id),
            suyas,
            dia,
          )
            .filter((x) => x.falta > 0)
            .map((x) => x.nombre),
        };
      })
      .filter((p) => p.sigue || p.tiene > 0),
  );
});

/** Lo que tengo yo. */
entregas.get('/mias', async (c) => {
  const u = c.get('user');
  return reply<'getEntregasMias'>(c, { nombre: u.nombre, ...(await ficha(c.env.DB, orgDe(u), u.id, hoy())) });
});

entregas.get('/personas/:id', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const org = orgDe(c.get('user'));
  const p =
    (await c.env.DB.prepare(
      `SELECT id, nombre FROM usuarios u WHERE id = ?1 AND (EXISTS (SELECT 1 FROM relaciones
         WHERE usuario_id = u.id AND organizacion_id = ?2)
         OR EXISTS (SELECT 1 FROM material_entregas WHERE persona_id = u.id AND organizacion_id = ?2))`,
    )
      .bind(param(c), org)
      .first<{ id: number; nombre: string }>()) ?? fail(404, 'Esa persona no existe');
  return reply<'getEntregasPersonasById'>(c, { nombre: p.nombre, ...(await ficha(c.env.DB, org, p.id, hoy())) });
});

const ULTIMO_MOVIMIENTO = '(SELECT MAX(id) FROM movimientos)';

/** Dar algo a alguien. Lo que es del almacén sale de sus existencias; un aparato de medida tiene que estar bien. */
entregas.post('/', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const b = await readOpBody<'postEntregas'>(c);
  const persona = optionalId(b.persona_id, 'Persona') ?? fail(400, 'Elige a quién se lo das');
  await comprobarPersona(db, persona, org);
  const modo = oneOf(b.modo, ['suyo', 'prestamo', 'gasto'] as const, 'Cómo se lo das');
  const dia = hoy();
  const vuelve = modo === 'prestamo' ? (isoDate(b.vuelve) ?? fail(400, 'Pon cuándo tiene que volver')) : null;
  if (vuelve !== null && vuelve < dia) fail(400, 'Tiene que volver hoy o más adelante');
  const estado = optionalText(b.estado, 200);
  const instrumento = optionalId(b.instrumento_id, 'Aparato');
  const f = {
    ...{ persona, repuesto: null as number | null, instrumento, lote: null as number | null, cantidad: 1 },
    ...{ cambiar: null as string | null, nombre: '' },
  };
  const antes: D1PreparedStatement[] = [];
  if (instrumento !== null) {
    if (modo === 'gasto') fail(400, 'Un aparato de medida no se gasta: préstalo o dáselo');
    const x =
      (await db
        .prepare(
          `SELECT codigo, nombre, estado, restriccion, error_maximo, regla FROM instrumentos
           WHERE id = ? AND organizacion_id = ?`,
        )
        .bind(instrumento, org)
        .first<Aparato & { codigo: string; nombre: string }>()) ?? fail(400, 'Ese aparato no existe');
    const a = aptitud(x, await actuacionesVivas(db, org, instrumento), dia);
    if (a.aptitud !== 'apto' && a.aptitud !== 'restringido')
      fail(409, `${x.codigo} no se puede entregar: ${a.motivo.toLowerCase()}`);
    const libre = `NOT EXISTS (SELECT 1 FROM material_entregas WHERE instrumento_id = ? AND quedan > 0)
      AND NOT EXISTS (SELECT 1 FROM maletin_contenido WHERE instrumento_id = ?)`;
    if (!(await db.prepare(`SELECT ${libre} AS si`).bind(instrumento, instrumento).first<number>('si')))
      fail(409, `${x.codigo} ya lo tiene alguien o está en un maletín`);
    antes.push(exigir(db, libre, instrumento, instrumento));
    f.nombre = x.nombre;
  } else {
    const id = optionalId(b.repuesto_id, 'Artículo') ?? fail(400, 'Elige qué le das');
    const almacen_id = optionalId(b.almacen_id, 'Almacén') ?? fail(400, 'Elige de qué almacén sale');
    const cantidad = optionalNumber(b.cantidad, 'Cantidad', 0.001, 100_000) ?? 1;
    const r = await estadoRepuesto(db, id, almacen_id, org);
    if (r.enAlmacen < cantidad) fail(409, `En ese almacén quedan ${r.enAlmacen}`);
    const lote = await loteQueSale(db, org, r, almacen_id, b.lote_id, cantidad, true);
    const salta = await porQueEseLote(db, lote, almacen_id, b.motivo_lote);
    const uso = await permisosDeSalida(db, org, { almacen: almacen_id, repuesto: id, cantidad, persona: u.id });
    const x = (await db
      .prepare(
        `SELECT r.descripcion, r.vida_meses, (SELECT caduca FROM lotes WHERE id = ?) AS caduca FROM repuestos r
         WHERE r.id = ?`,
      )
      .bind(lote, id)
      .first<{ descripcion: string; vida_meses: number | null; caduca: string | null }>())!;
    Object.assign(f, { repuesto: id, lote, cantidad, nombre: x.descripcion });
    f.cambiar = modo === 'gasto' ? null : cuandoCambiar(dia, x.vida_meses, x.caduca);
    antes.push(
      ...uso.comprobar,
      exigir(
        db,
        'COALESCE((SELECT cantidad FROM existencias WHERE repuesto_id = ? AND almacen_id = ?), 0) >= ?',
        ...[id, almacen_id, cantidad],
      ),
      ...sentenciasMovimiento(db, {
        ...{ repuesto_id: id, almacen_id, cantidad: -cantidad, precio: r.precio, usuario_id: u.id, lote_id: lote },
        ...{
          ...uso.movimiento,
          tipo: modo === 'prestamo' ? 'prestamo' : 'salida',
          comentario: ['Entregado a una persona', salta].filter(Boolean).join('. '),
        },
      }),
    );
  }
  const res = await db.batch([
    ...antes,
    db
      .prepare(
        `INSERT INTO material_entregas (organizacion_id, persona_id, repuesto_id, instrumento_id, lote_id, modo, cantidad,
           quedan, fecha, vuelve, cambiar, estado, entregado_por, movimiento_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${f.repuesto === null ? 'NULL' : ULTIMO_MOVIMIENTO}) RETURNING id`,
      )
      .bind(
        ...[org, persona, f.repuesto, f.instrumento, f.lote, modo, f.cantidad],
        ...[modo === 'gasto' ? 0 : f.cantidad, dia, vuelve, f.cambiar, estado, u.id],
      ),
    ...avisarDe(db, persona, u.id, f.nombre, dia),
    auditar(c, {
      ...{ organizacion_id: org, accion: 'material.entrega', modulo: 'almacen', objeto: `usuario:${persona}` },
      detalle: `${f.nombre}: ${f.cantidad}${vuelve ? `, hasta el ${vuelve}` : ''}`,
    }),
  ]);
  if (f.repuesto !== null) await avisoStockBajo(db, f.repuesto, org);
  const id = (res[antes.length]!.results[0] as { id: number }).id;
  return reply<'postEntregas'>(c, { id }, 201);
});

const avisarDe = (db: D1Database, persona: number, de: number, nombre: string, dia: string) =>
  sentenciasNotificar(db, {
    ...{ para: [persona], tipo: 'material', salvo: de, enlace: '/cuenta' },
    texto: `Te han dado «${nombre}» el ${dia}: di si lo has recibido bien`,
  });

type Entrega = {
  id: number;
  persona_id: number;
  repuesto_id: number | null;
  instrumento_id: number | null;
  lote_id: number | null;
  modo: 'suyo' | 'prestamo' | 'gasto';
  quedan: number;
  cambiar: string | null;
  estado: string;
  respuesta: string | null;
  nombre: string;
  control: string;
};
const buscar = async (c: Context<AppEnv>): Promise<Entrega> =>
  (await c.env.DB.prepare(
    `SELECT e.id, e.persona_id, e.repuesto_id, e.instrumento_id, e.lote_id, e.modo, e.quedan, e.cambiar, e.estado,
       e.respuesta, COALESCE(r.descripcion, i.nombre) AS nombre, COALESCE(r.control, 'no') AS control
     FROM material_entregas e LEFT JOIN repuestos r ON r.id = e.repuesto_id
     LEFT JOIN instrumentos i ON i.id = e.instrumento_id WHERE e.id = ? AND e.organizacion_id = ?`,
  )
    .bind(param(c), orgDe(c.get('user')))
    .first<Entrega>()) ?? fail(404, 'Esa entrega no existe');

/** Quien lo recibe dice si está bien. Queda su nombre y la hora; no es una firma electrónica con certificado. */
entregas.post('/:id/respuesta', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const e = await buscar(c);
  if (e.persona_id !== u.id) fail(403, 'Lo tiene que decir quien lo ha recibido');
  if (e.respuesta !== null) fail(409, 'Ya lo habías dicho');
  const b = await readOpBody<'postEntregasByIdRespuesta'>(c);
  const respuesta = oneOf(b.respuesta, ['recibido', 'no_conforme'] as const, 'Si está bien');
  const nota = respuesta === 'recibido' ? optionalText(b.nota, 300) : text(b.nota, 'qué pasa', 300);
  await db.batch([
    exigir(db, '(SELECT respuesta FROM material_entregas WHERE id = ?) IS NULL', e.id),
    db
      .prepare(
        "UPDATE material_entregas SET respuesta = ?, respuesta_nota = ?, respondido = datetime('now') WHERE id = ?",
      )
      .bind(respuesta, nota, e.id),
    ...(respuesta === 'no_conforme'
      ? sentenciasNotificar(db, {
          ...{ para: 'almacen.gestionar', organizacion: orgDe(u), tipo: 'material', salvo: u.id },
          ...{ texto: `${u.nombre} dice que «${e.nombre}» no está bien: ${nota}`, enlace: `/entregas/${u.id}` },
        })
      : []),
    auditar(c, {
      ...{ organizacion_id: orgDe(u), accion: 'material.respuesta', modulo: 'almacen', objeto: `entrega:${e.id}` },
      ...{ detalle: respuesta, motivo: nota },
    }),
  ]);
  return reply<'postEntregasByIdRespuesta'>(c, { ok: true }, 201);
});

const QUE = ['devuelve', 'danado', 'perdido', 'desechado', 'pasa', 'amplia', 'comprueba'] as const;
type Que = OpResponse<'getEntregasMias'>['entregas'][number]['sucesos'][number]['que'];

/**
 * Lo que le pasa a algo que tiene una persona: lo devuelve (vuelve al almacén), lo devuelve estropeado (no vuelve a las
 * existencias), lo pierde, se tira porque ya no vale, se lo pasa a otra, se alarga el préstamo o se comprueba que lo
 * tiene. Quien lo tiene puede decir que lo tiene; lo demás lo apunta quien lleva el almacén.
 */
entregas.post('/:id/sucesos', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const e = await buscar(c);
  if (e.persona_id !== u.id) requirePermiso(c, 'almacen.gestionar');
  const b = await readOpBody<'postEntregasByIdSucesos'>(c);
  const que: Que = oneOf(b.que, QUE, 'Qué ha pasado');
  if (que !== 'comprueba') requirePermiso(c, 'almacen.gestionar');
  if (e.quedan <= 0) fail(409, 'Ya no tiene nada de esta entrega');
  const sigue = que === 'amplia' || que === 'comprueba';
  const cantidad = sigue ? e.quedan : (optionalNumber(b.cantidad, 'Cantidad', 0.001, 100_000) ?? e.quedan);
  if (cantidad > e.quedan) fail(400, `Solo tiene ${e.quedan}`);
  const conMotivo = que === 'danado' || que === 'perdido' || que === 'desechado';
  const nota = conMotivo ? text(b.nota, 'qué ha pasado', 300) : optionalText(b.nota, 300);
  const st: D1PreparedStatement[] = [
    exigir(db, '(SELECT quedan FROM material_entregas WHERE id = ?) = ?', e.id, e.quedan),
  ];
  let mueve = false;
  const quedan = redondo(e.quedan - cantidad);
  const resta = db.prepare('UPDATE material_entregas SET quedan = ? WHERE id = ?').bind(quedan, e.id);

  if (que === 'amplia') {
    if (e.modo !== 'prestamo') fail(400, 'Solo se alarga lo que está prestado');
    const vuelve = isoDate(b.vuelve) ?? fail(400, 'Pon hasta cuándo');
    if (vuelve < hoy()) fail(400, 'Tiene que volver hoy o más adelante');
    st.push(db.prepare('UPDATE material_entregas SET vuelve = ? WHERE id = ?').bind(vuelve, e.id));
  } else if (que === 'comprueba') {
    st.push(db.prepare("UPDATE material_entregas SET comprobado = datetime('now') WHERE id = ?").bind(e.id));
  } else if (que === 'pasa') {
    const otra = optionalId(b.persona_id, 'Persona') ?? fail(400, 'Elige a quién se lo pasa');
    if (otra === e.persona_id) fail(400, 'Ya lo tiene esa persona');
    await comprobarPersona(db, otra, org);
    st.push(
      resta,
      db
        .prepare(
          `INSERT INTO material_entregas (organizacion_id, persona_id, repuesto_id, instrumento_id, lote_id, modo,
             cantidad, quedan, fecha, vuelve, cambiar, estado, entregado_por, origen_id)
           SELECT organizacion_id, ?, repuesto_id, instrumento_id, lote_id, modo, ?, ?, ?, vuelve, cambiar, ?, ?, id
           FROM material_entregas WHERE id = ?`,
        )
        .bind(otra, cantidad, cantidad, hoy(), nota, u.id, e.id),
      ...avisarDe(db, otra, u.id, e.nombre, hoy()),
    );
  } else {
    st.push(resta);
    const pieza = e.lote_id !== null && e.control === 'serie';
    // Una pieza con número de serie estropeada vuelve apartada; lo demás que no vale no vuelve a las existencias.
    if (e.repuesto_id !== null && (que === 'devuelve' || (que === 'danado' && pieza))) {
      const almacen_id = optionalId(b.almacen_id, 'Almacén') ?? fail(400, 'Elige a qué almacén vuelve');
      const r = await estadoRepuesto(db, e.repuesto_id, almacen_id, org);
      st.push(
        ...sentenciasMovimiento(db, {
          ...{ repuesto_id: r.id, almacen_id, cantidad, precio: r.precio, usuario_id: u.id, lote_id: e.lote_id },
          ...{ tipo: e.modo === 'prestamo' ? 'prestamo' : 'devolucion', comentario: 'Devuelto por una persona' },
        }),
      );
      mueve = true;
    }
    if (pieza && que !== 'devuelve')
      st.push(db.prepare('UPDATE lotes SET retirado = ? WHERE id = ?').bind(nota, e.lote_id));
    if (e.instrumento_id !== null && que !== 'devuelve')
      st.push(
        db
          .prepare(
            "UPDATE instrumentos SET estado = 'fuera_servicio', estado_motivo = ? WHERE id = ? AND estado = 'en_uso'",
          )
          .bind(nota, e.instrumento_id),
      );
  }
  await db.batch([
    ...st,
    db
      .prepare(
        `INSERT INTO material_sucesos (entrega_id, que, cantidad, nota, usuario_id, movimiento_id)
         VALUES (?, ?, ?, ?, ?, ${mueve ? ULTIMO_MOVIMIENTO : 'NULL'})`,
      )
      .bind(e.id, que, cantidad, nota, u.id),
    auditar(c, {
      ...{ organizacion_id: org, accion: 'material.suceso', modulo: 'almacen', objeto: `entrega:${e.id}` },
      ...{ detalle: `${que}: ${cantidad}`, motivo: nota },
    }),
  ]);
  return reply<'postEntregasByIdSucesos'>(c, { ok: true }, 201);
});

/** Pedir a quien tenga algo que mire si lo sigue teniendo. */
entregas.post('/comprobar', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const dia = hoy();
  const { results } = await db
    .prepare(
      `INSERT OR IGNORE INTO notificaciones (usuario_id, tipo, texto, enlace, clave)
       SELECT DISTINCT e.persona_id, 'material', ?2, '/cuenta', ?3 FROM material_entregas e
       JOIN usuarios p ON p.id = e.persona_id WHERE e.organizacion_id = ?1 AND e.quedan > 0 AND p.activo = 1
       RETURNING id`,
    )
    .bind(
      org,
      'Mira si sigues teniendo las herramientas y los EPI que te dieron, y dilo en Mi cuenta',
      `comprobar:${org}:${dia}`,
    )
    .all();
  await auditar(c, {
    ...{ organizacion_id: org, accion: 'material.comprobar', modulo: 'almacen', objeto: 'entregas' },
    detalle: `${results.length} personas`,
  }).run();
  return reply<'postEntregasComprobar'>(c, { personas: results.length });
});
