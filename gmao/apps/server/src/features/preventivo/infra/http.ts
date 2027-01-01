import { contadorDePlan, contarDesdeAhora } from './contador.ts';
import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import {
  conPermiso,
  filtroActivos,
  orgDe,
  requireCatalogoComun,
  requirePermiso,
  tiene,
} from '../../../shared/acceso.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { optionalDate, optionalNumber, optionalText, param, readBody, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { buscarActivo } from '../../activos/infra/d1-repo.ts';
import {
  camposPlan,
  COLUMNAS_VENCIMIENTO,
  diaDeHoras,
  EMISIONES,
  ORIGENES,
  type PlanVencimiento,
  proxima,
  saltarVez,
  sumarDias,
  vencido,
} from '../domain/vencimiento.ts';
import { cambiosDe } from '../domain/cambios.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { comprobarEspecialidad } from '../../maestros/infra/http.ts';
import { costePrevisto, desviacionesPlanes, probarPlanes } from './coste-previsto.ts';
import { cubre, cubreDe } from './cubre.ts';
import { prevision } from './prevision.ts';
import { aceptarPropuestas, ES_PROPUESTA, propuestas } from './propuestas.ts';
import { generarCondicionales, generarPreventivas } from './generar.ts';
import { comprobarGama } from '../../ordenes/infra/crear.ts';
import { CAMPOS_PLANTILLA } from '../../modelos/domain/plantillas.ts';
import {
  avisarPropuesta,
  CAMPOS_VERSION,
  conAprobacion,
  decidirVersion,
  sentenciaProponerNuevos,
  sentenciasCambiar,
} from './versiones.ts';
import { comprobarProveedor } from '../../proveedores/infra/http.ts';
import { optionalId } from '../../../shared/http.ts';

/** Gama, inspección obligatoria y proveedor de un plan: existen y están en uso. */
async function extrasPlan(db: D1Database, b: Record<string, unknown>, gamaActual: number | null = null) {
  const gama_id = optionalId(b.gama_id, 'Gama');
  await comprobarGama(db, gama_id, gamaActual);
  const tipo = typeof b.tipo_inspeccion === 'string' && b.tipo_inspeccion ? b.tipo_inspeccion : null;
  if (tipo && !(await db.prepare('SELECT 1 FROM tipos_inspeccion WHERE codigo = ?').bind(tipo).first()))
    fail(400, 'Ese tipo de inspección no existe');
  const proveedor_id = optionalId(b.proveedor_id, 'Proveedor');
  await comprobarProveedor(db, proveedor_id);
  return { gama_id, tipo_inspeccion: tipo, proveedor_id };
}

/** Lo que cobra el proveedor cada vez. Solo lo pone quien ve los costes, y sin proveedor no hay. */
function costeServicio(
  c: Context<AppEnv>,
  b: Record<string, unknown>,
  proveedor: number | null,
  actual: number | null,
) {
  if (b.coste_servicio === undefined) return proveedor ? actual : null;
  requirePermiso(c, 'costes.ver');
  const coste = optionalNumber(b.coste_servicio, 'Lo que cobra cada vez', 0, 10_000_000);
  if (coste !== null && !proveedor) fail(400, 'Elige el proveedor que lo hace');
  return coste;
}

/** El puesto en el que está la máquina, para un plan que se queda en él. */
const puestoDe = async (db: D1Database, activo: number): Promise<number> =>
  (await db
    .prepare('SELECT posicion_id FROM posicion_ocupaciones WHERE activo_id = ? AND hasta IS NULL')
    .bind(activo)
    .first<number>('posicion_id')) ?? fail(409, 'La máquina no está en ningún puesto');

type Plan = OpResponse<'getPlanes'>[number];

const hoy = () => new Date().toISOString().slice(0, 10);

/** Planes de mantenimiento preventivo. Se monta en /api/planes. */
export const planes = new Hono<AppEnv>();
planes.use('*', conPermiso('preventivo.ver'));
planes.route('/', cubre);
planes.route('/', contadorDePlan);

const COLUMNAS = `p.id, p.activo_id, a.codigo AS activo_codigo, a.nombre AS activo_nombre, p.titulo, p.instrucciones,
  p.especialidad, ${COLUMNAS_VENCIMIENTO}, p.origen, p.evita, p.emision, p.posicion_id, po.codigo || ' · ' || po.nombre AS posicion,
  EXISTS (SELECT 1 FROM plan_sustituciones ps WHERE ps.plan_id = p.id AND ps.decision = '') AS por_revisar, p.activo, a.horas_uso,
  (SELECT k.cada FROM plan_contadores k WHERE k.plan_id = p.id) AS cada_contador,
  (SELECT ct.unidad FROM plan_contadores k JOIN contadores ct ON ct.id = k.contador_id WHERE k.plan_id = p.id) AS unidad_contador,
  p.version, EXISTS (SELECT 1 FROM plan_versiones v WHERE v.plan_id = p.id AND v.estado = 'pendiente') AS por_aprobar,
  p.plantilla_id, a.modelo_id, (SELECT m.fabricante || ' ' || m.nombre FROM modelos_maquina m WHERE m.id = a.modelo_id) AS modelo,
  p.gama_id, g.nombre AS gama, g.horas_estimadas, p.tipo_inspeccion, ti.nombre AS tipo_inspeccion_nombre,
  ti.normativa, p.proveedor_id, pr.nombre AS proveedor, p.coste_servicio,
  (SELECT o.resultado_inspeccion FROM ordenes o WHERE o.plan_id = p.id AND o.estado IN ('terminada', 'cerrada')
    ORDER BY o.fin DESC LIMIT 1) AS ultimo_resultado,
  (SELECT o.id FROM ordenes o WHERE o.plan_id = p.id AND o.estado NOT IN ('cerrada', 'cancelada')
    ORDER BY o.id DESC LIMIT 1) AS orden_abierta,
  (SELECT group_concat(substr(o.fin, 1, 10)) FROM ordenes o WHERE o.plan_id = p.id
    AND o.estado IN ('terminada', 'cerrada') AND o.fin >= date('now', '-13 months')) AS hechas,
  CASE WHEN p.frecuencia_tipo = 'horas' OR p.cada_horas IS NOT NULL THEN
    (SELECT SUM(u.horas) / MAX(7, MIN(90, julianday('now') - julianday(MIN(u.fecha)))) FROM usos u
      WHERE u.activo_id = p.activo_id AND u.fecha >= date('now', '-90 days')) END AS horas_dia`;
const DESDE = `planes p JOIN activos a ON a.id = p.activo_id LEFT JOIN gamas g ON g.id = p.gama_id
  LEFT JOIN tipos_inspeccion ti ON ti.codigo = p.tipo_inspeccion LEFT JOIN proveedores pr ON pr.id = p.proveedor_id
  LEFT JOIN posiciones po ON po.id = p.posicion_id`;

type Fila = PlanVencimiento &
  Omit<Plan, 'proxima_fecha' | 'proximas_horas' | 'vencido' | 'hechas' | 'estimada'> & {
    hechas: string | null;
    horas_dia: number | null;
  };

/** Con sus fechas, y sin lo que cobra el proveedor si quien lo pide no ve los costes. */
function conFechas({ hechas, horas_dia, ...p }: Fila, d: string, veCostes: boolean): Plan {
  const n = proxima(p);
  return {
    ...p,
    coste_servicio: veCostes ? p.coste_servicio : null,
    hechas: hechas ? hechas.split(',').sort() : [],
    proxima_fecha: n.fecha,
    proximas_horas: n.horas,
    estimada: n.horas === null ? null : diaDeHoras(n.horas, p.horas_uso, horas_dia ?? 0, d),
    vencido: Boolean(p.activo) && vencido(p, p.horas_uso, d),
  };
}

planes.get('/', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT ${COLUMNAS} FROM ${DESDE} WHERE ${filtroActivos(c.get('user'))} ORDER BY a.codigo, p.titulo`,
  ).all<Fila>();
  const d = hoy();
  return reply<'getPlanes'>(
    c,
    results.map((p) => conFechas(p, d, tiene(c.get('user'), 'costes.ver'))),
  );
});

/** Las órdenes que esperan a que alguien las acepte. */
planes.get('/propuestas', propuestas);
planes.post('/propuestas', aceptarPropuestas);

/** Lo que va a tocar en los próximos meses: horas de trabajo y repuestos. */
planes.get('/prevision', (c) => prevision(c, COLUMNAS, DESDE));
planes.get('/costes', (c) => costePrevisto(c, COLUMNAS, DESDE));
planes.post('/probar', (c) => probarPlanes(c, COLUMNAS, DESDE));
planes.get('/desviaciones', (c) => desviacionesPlanes(c, COLUMNAS, DESDE));

/** La ficha de un plan: cuándo toca, sus órdenes con si se hicieron a tiempo y todo lo que se le ha cambiado. */
planes.get('/:id', async (c) => {
  const db = c.env.DB;
  const p =
    (await db
      .prepare(`SELECT ${COLUMNAS} FROM ${DESDE} WHERE p.id = ? AND ${filtroActivos(c.get('user'))}`)
      .bind(param(c))
      .first<Fila>()) ?? fail(404, 'Ese plan no existe');
  type Ficha = OpResponse<'getPlanesById'>;
  const [ordenes, cambios, versiones] = await Promise.all([
    db
      .prepare(
        `SELECT o.id, o.estado, substr(o.fin, 1, 10) AS hecha, o.plan_toca AS toca, o.plan_limite AS limite,
           o.plan_version AS version
         FROM ordenes o WHERE o.plan_id = ? ORDER BY o.id DESC LIMIT 50`,
      )
      .bind(p.id)
      .all<Ficha['ordenes'][number]>(),
    db
      .prepare(
        `SELECT x.que, x.detalle, x.motivo, u.nombre AS usuario, x.creado FROM plan_cambios x
         LEFT JOIN usuarios u ON u.id = x.usuario_id WHERE x.plan_id = ? ORDER BY x.id DESC LIMIT 100`,
      )
      .bind(p.id)
      .all<Ficha['cambios'][number]>(),
    db
      .prepare(
        `SELECT v.id, v.version, v.estado, v.cambios, v.motivo, v.desde, v.creado, v.vigente, v.comentario, v.decidida,
           v.pedida_por, a.nombre AS pedida, d.nombre AS decide, v.datos ->> 'titulo' AS titulo,
           v.datos ->> 'instrucciones' AS instrucciones, v.datos ->> 'frecuencia_tipo' AS frecuencia_tipo,
           v.datos ->> 'frecuencia_valor' AS frecuencia_valor, v.datos ->> 'cada_horas' AS cada_horas
         FROM plan_versiones v LEFT JOIN usuarios a ON a.id = v.pedida_por LEFT JOIN usuarios d ON d.id = v.decidida_por
         WHERE v.plan_id = ? ORDER BY v.cambios = '', v.id DESC LIMIT 100`,
      )
      .bind(p.id)
      .all<Ficha['versiones'][number]>(),
  ]);
  return reply<'getPlanesById'>(c, {
    ...conFechas(p, hoy(), tiene(c.get('user'), 'costes.ver')),
    ...(await cubreDe(db, p.id)),
    ordenes: ordenes.results,
    cambios: cambios.results,
    versiones: versiones.results,
  });
});

const apuntar = (c: Context<AppEnv>, plan: number, que: string, detalle: string, motivo = '') =>
  c.env.DB.prepare('INSERT INTO plan_cambios (plan_id, que, detalle, motivo, usuario_id) VALUES (?, ?, ?, ?, ?)').bind(
    plan,
    que,
    // Las fechas, como se leen: 08/02/2027.
    detalle.replace(/\b(\d{4})-(\d\d)-(\d\d)\b/g, '$3/$2/$1').slice(0, 1000),
    motivo,
    c.get('user').id,
  );

planes.post('/', async (c) => {
  requirePermiso(c, 'preventivo.gestionar');
  const b = await readOpBody<'postPlanes'>(c);
  const activo = await buscarActivo(c.env.DB, Number(b.activo_id) || fail(400, 'Elige la máquina'), c.get('user'));
  if (activo.estado === 'baja') fail(409, 'Esa máquina está de baja: no se le ponen planes');
  const f = camposPlan(b);
  const especialidad = await comprobarEspecialidad(c.env.DB, b.especialidad);
  const x = await extrasPlan(c.env.DB, b);
  const coste = costeServicio(c, b, x.proveedor_id, null);
  const ultima = f.ultima_fecha ?? hoy();
  const org = orgDe(c.get('user'));
  const aprobar = await conAprobacion(c.env.DB, org);
  const fila = await c.env.DB.prepare(
    `INSERT INTO planes (activo_id, titulo, instrucciones, especialidad, frecuencia_tipo, frecuencia_valor,
       ultima_fecha, ultimas_horas, activo, gama_id, tipo_inspeccion, proveedor_id, cada_horas, fija, dia_mes,
       antelacion_dias, margen_dias, origen, evita, version, coste_servicio, emision, posicion_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
  )
    .bind(
      activo.id,
      f.titulo,
      f.instrucciones,
      especialidad,
      f.frecuencia_tipo,
      f.frecuencia_valor,
      ultima,
      f.ultimas_horas ?? activo.horas_uso,
      f.activo && !aprobar ? 1 : 0,
      x.gama_id,
      x.tipo_inspeccion,
      x.proveedor_id,
      f.cada_horas ?? null,
      f.fija ?? 0,
      Number(ultima.slice(8)),
      f.antelacion_dias ?? 0,
      f.margen_dias ?? 0,
      f.origen ?? '',
      f.evita ?? '',
      aprobar ? 0 : 1,
      coste,
      f.emision ?? null,
      b.en_puesto ? await puestoDe(c.env.DB, activo.id) : null,
    )
    .first<{ id: number }>();
  const db = c.env.DB;
  const id = fila!.id;
  await db.batch([
    apuntar(c, id, 'creado', ''),
    ...(aprobar
      ? [
          sentenciaProponerNuevos(db, '?', c.get('user').id, String(id)),
          ...avisarPropuesta(
            db,
            org,
            c.get('user').id,
            `Plan nuevo por aprobar en ${activo.codigo}: ${f.titulo}`,
            `/preventivo/planes/${id}`,
          ),
        ]
      : []),
  ]);
  return reply<'postPlanes'>(c, { id: fila!.id }, 201);
});

planes.put('/:id', async (c) => {
  requirePermiso(c, 'preventivo.gestionar');
  const b = await readOpBody<'putPlanesById'>(c);
  const f = camposPlan(b);
  const p = await planVisible(c);
  const especialidad = await comprobarEspecialidad(c.env.DB, b.especialidad, p.especialidad);
  const x = await extrasPlan(c.env.DB, b, p.gama_id);
  const coste_servicio = costeServicio(c, b, x.proveedor_id, p.coste_servicio);
  const n = {
    ...{ titulo: f.titulo, instrucciones: f.instrucciones, especialidad, ...x, coste_servicio },
    ...{ frecuencia_tipo: f.frecuencia_tipo, frecuencia_valor: f.frecuencia_valor, activo: f.activo ? 1 : 0 },
    ...{ ultima_fecha: f.ultima_fecha ?? p.ultima_fecha, ultimas_horas: f.ultimas_horas ?? p.ultimas_horas },
    cada_horas: f.cada_horas === undefined ? p.cada_horas : f.cada_horas,
    fija: f.fija ?? p.fija,
    antelacion_dias: f.antelacion_dias ?? p.antelacion_dias,
    margen_dias: f.margen_dias ?? p.margen_dias,
    origen: f.origen ?? p.origen,
    evita: f.evita ?? p.evita,
    emision: f.emision === undefined ? p.emision : f.emision,
    posicion_id:
      b.en_puesto === undefined || b.en_puesto === (p.posicion_id !== null)
        ? p.posicion_id
        : b.en_puesto
          ? await puestoDe(c.env.DB, p.activo_id)
          : null,
  };
  if (n.posicion_id === null && p.por_revisar)
    fail(409, 'Antes hay que decir si vale para la máquina nueva del puesto');
  const motivo = optionalText(b.motivo, 300);
  // Lo que dice el plan es una versión, que quizá tenga que aprobar otra persona. Lo demás cambia ya.
  const dice = (x: Record<string, unknown>) => Object.fromEntries(CAMPOS_VERSION.map((k) => [k, x[k]]));
  const u = c.get('user');
  const org = orgDe(u);
  const nuevo = p.version === 0;
  const cambiosVersion = cambiosDe(p, { ...p, ...dice(n) });
  const cambios = cambiosDe(p, { ...n, ...dice(p) });
  const pide = cambiosVersion !== '' || (nuevo && n.activo === 1);
  if (pide && p.cambio_abierto) fail(409, 'Ya hay un cambio de este plan esperando: apruébalo o retíralo antes');
  const aprobar = pide && (await conAprobacion(c.env.DB, org));
  const desde = optionalDate(b.desde, 'Desde cuándo vale');
  if (desde && desde < hoy()) fail(400, 'Elige hoy o un día posterior');
  if (desde && desde > sumarDias(hoy(), 366)) fail(400, 'Como mucho, dentro de un año');
  const activoYa = nuevo ? 0 : n.activo;
  const seMueve = n.ultima_fecha !== p.ultima_fecha;
  const db = c.env.DB;
  await db.batch([
    db
      .prepare(
        `UPDATE planes SET ultima_fecha = ?, ultimas_horas = ?, proveedor_id = ?, coste_servicio = ?, posicion_id = ?, activo = ?, dia_mes = ? WHERE id = ?`,
      )
      .bind(
        ...[n.ultima_fecha, n.ultimas_horas, n.proveedor_id, n.coste_servicio, n.posicion_id, activoYa],
        ...[seMueve || p.dia_mes === null ? Number(n.ultima_fecha.slice(8)) : p.dia_mes, p.id],
      ),
    ...(cambios ? [apuntar(c, p.id, 'cambiado', cambios, motivo)] : []),
    ...(activoYa !== p.activo ? [apuntar(c, p.id, activoYa ? 'en_uso' : 'parado', '', motivo)] : []),
    ...(pide
      ? sentenciasCambiar(
          db,
          [{ plan_id: p.id, datos: n, cambios: cambiosVersion || 'Plan nuevo', motivo, desde, poner_en_uso: nuevo }],
          u.id,
          aprobar,
        )
      : []),
    ...(aprobar
      ? avisarPropuesta(db, org, u.id, `Cambio por aprobar en el plan «${p.titulo}»`, `/preventivo/planes/${p.id}`)
      : []),
  ]);
  return reply<'putPlanesById'>(c, { ok: true, por_aprobar: aprobar });
});

/** Un plan de los que ve la persona, con lo que hace falta para generar o saltar, o 404. */
async function planVisible(c: Context<AppEnv>) {
  const p = await c.env.DB.prepare(
    `SELECT p.id, p.activo_id, p.posicion_id, p.version, EXISTS (SELECT 1 FROM plan_sustituciones ps
         WHERE ps.plan_id = p.id AND ps.decision = '') AS por_revisar, EXISTS (SELECT 1 FROM plan_versiones v WHERE v.plan_id = p.id
         AND v.estado IN ('pendiente', 'aprobada')) AS cambio_abierto, p.titulo, p.instrucciones, p.activo, p.especialidad, p.gama_id, p.tipo_inspeccion, p.proveedor_id,
       p.coste_servicio, p.origen, p.evita, p.emision, ${COLUMNAS_VENCIMIENTO}, (SELECT horas_uso FROM activos WHERE id = p.activo_id) AS horas_uso,
       (SELECT o.id FROM ordenes o WHERE o.plan_id = p.id AND o.estado NOT IN ('cerrada', 'cancelada') LIMIT 1) AS orden_abierta
     FROM planes p WHERE p.id = ? AND p.activo_id IN (SELECT a.id FROM activos a WHERE ${filtroActivos(c.get('user'))})`,
  )
    .bind(param(c))
    .first<
      Required<PlanVencimiento> & {
        id: number;
        activo_id: number;
        posicion_id: number | null;
        por_revisar: 0 | 1;
        version: number;
        cambio_abierto: 0 | 1;
        titulo: string;
        instrucciones: string;
        activo: number;
        especialidad: string;
        gama_id: number | null;
        tipo_inspeccion: string | null;
        proveedor_id: number | null;
        coste_servicio: number | null;
        origen: (typeof ORIGENES)[number];
        evita: string;
        emision: (typeof EMISIONES)[number] | null;
        horas_uso: number;
        orden_abierta: number | null;
      }
    >();
  return p ?? fail(404, 'Ese plan no existe');
}

/** «Generar la orden ahora»: la orden de este plan sin esperar a que toque (si está en uso y no tiene otra abierta). */
planes.post('/:id/orden', async (c) => {
  requirePermiso(c, 'preventivo.gestionar');
  const p = await planVisible(c);
  if (!p.activo) fail(409, 'El plan está parado: ponlo en uso primero');
  if (p.orden_abierta) fail(409, `Ya tiene abierta la orden ${p.orden_abierta}`);
  if (p.por_revisar) fail(409, 'La máquina del puesto es otra: di antes si el plan vale para ella');
  const creadas = await generarPreventivas(c.env.DB, hoy(), orgDe(c.get('user')), { plan: p.id, aunqueNoToque: true });
  if (!creadas) fail(409, 'No se ha podido crear: la máquina está de baja o la organización no está en uso');
  const o = await c.env.DB.prepare(
    "SELECT id FROM ordenes WHERE plan_id = ? AND estado NOT IN ('cerrada', 'cancelada') ORDER BY id DESC LIMIT 1",
  )
    .bind(p.id)
    .first<{ id: number }>();
  return reply<'postPlanesByIdOrden'>(c, { id: o!.id }, 201);
});

/**
 * «Saltar esta vez»: se da por hecha la próxima vez sin hacerla (ver `saltarVez`), y queda en la auditoría. No se
 * puede si el plan tiene una orden abierta: primero se termina o se cancela.
 */
planes.post('/:id/saltar', async (c) => {
  requirePermiso(c, 'preventivo.gestionar');
  const p = await planVisible(c);
  if (p.orden_abierta) fail(409, `Tiene abierta la orden ${p.orden_abierta}: termínala o cancélala antes`);
  // Sin cuerpo también vale: el motivo es opcional para los programas que ya lo usaban.
  const b = c.req.header('content-type')?.includes('json') ? await readBody(c).catch(() => ({})) : {};
  const motivo = optionalText((b as { motivo?: unknown }).motivo, 300);
  const n = saltarVez(p, p.horas_uso);
  const antes = proxima(p);
  const despues = proxima({ ...p, ...n, aplazado_a: null });
  const texto = (x: { fecha: string | null; horas: number | null }) => x.fecha ?? `${x.horas} h`;
  const detalle = `Saltada la vez de ${texto(antes)}: la próxima pasa a ${texto(despues)}`;
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE planes SET ultima_fecha = ?, ultimas_horas = ?, aplazado_a = NULL WHERE id = ?').bind(
      n.ultima_fecha,
      n.ultimas_horas,
      p.id,
    ),
    contarDesdeAhora(c.env.DB, [p.id]),
    auditar(c, {
      accion: 'planes.saltar',
      modulo: 'preventivo',
      objeto: `plan:${p.id}`,
      detalle,
      motivo,
    }),
    apuntar(c, p.id, 'saltado', detalle, motivo),
  ]);
  return reply<'postPlanesByIdSaltar'>(c, { proxima_fecha: despues.fecha, proximas_horas: despues.horas });
});

/** Dejarlo para más adelante, con su motivo. Una inspección obligatoria no se aplaza: caduca el día que caduca. */
planes.post('/:id/aplazar', async (c) => {
  requirePermiso(c, 'preventivo.gestionar');
  const db = c.env.DB;
  const p = await planVisible(c);
  const b = await readOpBody<'postPlanesByIdAplazar'>(c);
  if (p.tipo_inspeccion) fail(409, 'Una inspección obligatoria no se puede aplazar');
  if (!p.activo) fail(409, 'El plan está parado');
  if (p.orden_abierta) fail(409, `Ya tiene abierta la orden ${p.orden_abierta}: cambia su fecha en el plan semanal`);
  const fecha = optionalDate(b.fecha, 'Fecha') ?? fail(400, 'Falta hasta cuándo se aplaza');
  const motivo = text(b.motivo, 'por qué se aplaza', 300);
  const antes = proxima(p);
  if (fecha <= hoy()) fail(400, 'Elige un día que no haya pasado');
  if (antes.fecha !== null && fecha <= antes.fecha) fail(400, `Ya toca el ${antes.fecha}: elige un día posterior`);
  if (fecha > sumarDias(hoy(), 366)) fail(400, 'Como mucho, un año. Si no hace falta, para el plan');
  const detalle = `De ${antes.fecha ?? `${antes.horas} h`} a ${fecha}`;
  await db.batch([
    exigir(db, "NOT EXISTS (SELECT 1 FROM ordenes WHERE plan_id = ? AND estado NOT IN ('cerrada', 'cancelada'))", p.id),
    db.prepare('UPDATE planes SET aplazado_a = ? WHERE id = ?').bind(fecha, p.id),
    apuntar(c, p.id, 'aplazado', detalle, motivo),
    auditar(c, { accion: 'planes.aplazar', modulo: 'preventivo', objeto: `plan:${p.id}`, detalle, motivo }),
  ]);
  return reply<'postPlanesByIdAplazar'>(c, { ok: true });
});

/** Decidir el cambio que espera. */
planes.post('/:id/version', async (c) => decidirVersion(c, await planVisible(c)));

/** Guardar el plan como plantilla del modelo de su máquina: las máquinas nuevas de ese modelo empezarán con él. */
planes.post('/:id/plantilla', async (c) => {
  requirePermiso(c, 'activos.editar');
  requirePermiso(c, 'preventivo.gestionar');
  requireCatalogoComun(c);
  const db = c.env.DB;
  const p = await planVisible(c);
  const m = await db
    .prepare('SELECT a.modelo_id AS id FROM planes p JOIN activos a ON a.id = p.activo_id WHERE p.id = ?')
    .bind(p.id)
    .first<{ id: number | null }>();
  if (!m?.id) fail(409, 'La máquina no tiene modelo: elígelo antes en su ficha');
  const yaEsta = `SELECT 1 FROM modelo_planes t JOIN planes p ON p.id = ? WHERE t.modelo_id = ?
    AND (t.id = p.plantilla_id OR lower(t.titulo) = lower(p.titulo))`;
  if (await db.prepare(yaEsta).bind(p.id, m.id).first()) fail(409, 'Ese modelo ya tiene una plantilla para este plan');
  const campos = CAMPOS_PLANTILLA.join(', ');
  const [, creada] = await db.batch<{ id: number }>([
    exigir(db, `NOT EXISTS (${yaEsta})`, p.id, m.id),
    db
      .prepare(
        `INSERT INTO modelo_planes (modelo_id, ${campos}) SELECT ?, ${campos} FROM planes WHERE id = ? RETURNING id`,
      )
      .bind(m.id, p.id),
    db
      .prepare(
        'UPDATE planes SET plantilla_id = (SELECT MAX(id) FROM modelo_planes), plantilla_revision = 1 WHERE id = ?',
      )
      .bind(p.id),
    auditar(c, {
      accion: 'planes.plantilla',
      modulo: 'preventivo',
      objeto: `modelo:${m.id}`,
      detalle: `Nueva plantilla: ${p.titulo}`,
    }),
  ]);
  return reply<'postPlanesByIdPlantilla'>(c, { id: creada!.results[0]!.id }, 201);
});

/**
 * «Generar ahora»: lo mismo que hace la tarea programada, sin esperar a la hora en punto. Crea las órdenes de los
 * planes sistemáticos que tocan y las condicionales y predictivas de los puntos de medida.
 */
planes.post('/generar', async (c) => {
  requirePermiso(c, 'preventivo.gestionar');
  const org = orgDe(c.get('user'));
  const esperan = async () =>
    (await c.env.DB.prepare(
      `SELECT COUNT(*) AS n FROM ordenes o JOIN activos a ON a.id = o.activo_id
         WHERE ${ES_PROPUESTA} AND a.organizacion_id = ?`,
    )
      .bind(org)
      .first<number>('n')) ?? 0;
  const antes = await esperan();
  const sistematicas = await generarPreventivas(c.env.DB, hoy(), org);
  const condicionales = await generarCondicionales(c.env.DB, hoy(), undefined, org);
  const creadas = sistematicas + condicionales;
  return reply<'postPlanesGenerar'>(c, {
    ...{ creadas, sistematicas, condicionales },
    propuestas: Math.max(0, (await esperan()) - antes),
  });
});
