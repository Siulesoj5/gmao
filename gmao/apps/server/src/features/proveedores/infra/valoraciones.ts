import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import {
  nowStamp,
  oneOf,
  optionalDate,
  optionalInteger,
  optionalNumber,
  optionalText,
  param,
  text,
} from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { medidas, type Tiempos } from '../../servicios/domain/tiempos.ts';
import { homologacionVigente } from '../domain/homologacion.ts';
import {
  type Criterio,
  CRITERIOS,
  DE_ENTRADA,
  type Hechos,
  type Modelo,
  PARA,
  type Para,
  RECOMENDACIONES,
  sugerida,
  valorar,
} from '../domain/valoracion.ts';

/**
 * Valoración de los proveedores con lo que hay en pedidos, órdenes y no conformidades de la organización. Se monta en
 * /api/valoraciones. No toca la homologación, que es común a todas las organizaciones: solo recomienda.
 */
export const valoraciones = new Hono<AppEnv>();
valoraciones.use('*', conPermiso('proveedores.ver'));

type Lista = OpResponse<'getValoraciones'>;
type Hecha = OpResponse<'getValoracionesDeById'>[number];

async function modelos(db: D1Database, org: number): Promise<Record<Para, Modelo>> {
  const { results } = await db
    .prepare(
      `SELECT para, numero, criterios, meses, minimo, bien, mal FROM valoracion_modelos m WHERE organizacion_id = ?
         AND numero = (SELECT MAX(numero) FROM valoracion_modelos x WHERE x.organizacion_id = m.organizacion_id
           AND x.para = m.para)`,
    )
    .bind(org)
    .all<Omit<Modelo, 'criterios'> & { criterios: string }>();
  const de = (para: Para): Modelo => {
    const m = results.find((x) => x.para === para);
    return m ? { ...m, criterios: JSON.parse(m.criterios) as Modelo['criterios'] } : DE_ENTRADA[para];
  };
  return { material: de('material'), servicio: de('servicio') };
}

/** El mismo día de hace `meses` meses, o el último de ese mes. */
function haceMeses(hoy: string, meses: number): string {
  const [a, m, d] = hoy.split('-').map(Number) as [number, number, number];
  const ultimo = new Date(Date.UTC(a, m - meses, 0)).getUTCDate();
  return new Date(Date.UTC(a, m - 1 - meses, Math.min(d, ultimo))).toISOString().slice(0, 10);
}

/** De cada proveedor, cuántas veces y cuántas bien desde ese día. Con `solo`, de uno. */
async function reunir(db: D1Database, org: number, para: Para, desde: string, solo: number | null) {
  const hechos = new Map<number, Hechos>();
  const poner = (id: number, criterio: Criterio, casos: number, bien: number) => {
    const h = hechos.get(id) ?? {};
    h[criterio] = { casos, bien };
    hechos.set(id, h);
  };
  const todas = <T>(sql: string) =>
    db
      .prepare(sql)
      .bind(org, desde, solo)
      .all<T>()
      .then((r) => r.results);
  // Se compara lo que ha llegado o se ha hecho con las no conformidades abiertas en el mismo tiempo.
  const noConformes = todas<{ id: number; n: number }>(
    `SELECT proveedor_id AS id, COUNT(*) AS n FROM no_conformidades WHERE organizacion_id = ?1 AND detectada >= ?2
       AND proveedor_id IS NOT NULL AND (?3 IS NULL OR proveedor_id = ?3) AND estado <> 'duplicada'
     GROUP BY proveedor_id`,
  );
  const conNoConformes = async (casos: Map<number, number>) => {
    const malas = new Map((await noConformes).map((x) => [x.id, x.n]));
    for (const [id, n] of casos) poner(id, 'no_conformidades', n, Math.max(0, n - (malas.get(id) ?? 0)));
  };
  if (para === 'material') {
    const [pedidos, revisado] = await Promise.all([
      todas<{ id: number; n: number; previstos: number; a_tiempo: number; sin_incidencia: number }>(
        `SELECT proveedor_id AS id, COUNT(*) AS n, SUM(fecha_prevista IS NOT NULL) AS previstos,
           SUM(fecha_prevista IS NOT NULL AND date(fecha_recepcion) <= date(fecha_prevista)) AS a_tiempo,
           SUM(trim(incidencia) = '') AS sin_incidencia
         FROM pedidos WHERE organizacion_id = ?1 AND estado = 'recibido' AND date(fecha_recepcion) >= ?2
           AND (?3 IS NULL OR proveedor_id = ?3) GROUP BY proveedor_id`,
      ),
      // Cada entrada cuenta por la parte que se aceptó: diez tornillos malos de mil no son una entrega mala.
      todas<{ id: number; n: number; bien: number }>(
        `SELECT p.proveedor_id AS id, COUNT(*) AS n, SUM(r.aceptada / r.cantidad) AS bien
         FROM revisiones_entrada r JOIN pedido_lineas l ON l.id = r.pedido_linea_id JOIN pedidos p ON p.id = l.pedido_id
         WHERE p.organizacion_id = ?1 AND r.decidido IS NOT NULL AND date(r.decidido) >= ?2
           AND (?3 IS NULL OR p.proveedor_id = ?3) GROUP BY p.proveedor_id`,
      ),
    ]);
    for (const p of pedidos) {
      poner(p.id, 'entregas', p.previstos, p.a_tiempo);
      poner(p.id, 'incidencias', p.n, p.sin_incidencia);
    }
    for (const r of revisado) poner(r.id, 'material', r.n, r.bien);
    await conNoConformes(new Map(pedidos.map((p) => [p.id, p.n])));
  } else {
    const [trabajos, tiempos] = await Promise.all([
      // Repite: la misma avería en los 30 días siguientes, como en la ficha del proveedor.
      todas<{ id: number; n: number; repite: number }>(
        `SELECT o.proveedor_id AS id, COUNT(*) AS n, SUM(EXISTS (
             SELECT 1 FROM ordenes r WHERE r.activo_id = o.activo_id AND r.elemento_id = o.elemento_id
               AND r.tipo = 'correctiva' AND r.sigue_a IS NULL AND r.parte_de IS NULL AND r.id <> o.id AND r.estado <> 'cancelada'
               AND r.creada > o.fin AND julianday(r.creada) - julianday(o.fin) <= 30)) AS repite
         FROM ordenes o JOIN activos a ON a.id = o.activo_id
         WHERE a.organizacion_id = ?1 AND o.estado IN ('terminada', 'cerrada') AND date(o.fin) >= ?2
           AND o.proveedor_id IS NOT NULL AND (?3 IS NULL OR o.proveedor_id = ?3) GROUP BY o.proveedor_id`,
      ),
      todas<Tiempos & { id: number }>(
        `SELECT COALESCE(x.proveedor_id, o.proveedor_id) AS id, t.avisado, t.llega, t.resuelve, t.espera_horas,
           t.horas_llegada, t.horas_solucion
         FROM orden_tiempos_proveedor t JOIN ordenes o ON o.id = t.orden_id JOIN activos a ON a.id = o.activo_id
         LEFT JOIN coberturas x ON x.id = o.cobertura_id
         WHERE a.organizacion_id = ?1 AND date(t.avisado) >= ?2 AND o.estado <> 'cancelada'
           AND COALESCE(x.proveedor_id, o.proveedor_id) IS NOT NULL
           AND (?3 IS NULL OR COALESCE(x.proveedor_id, o.proveedor_id) = ?3)`,
      ),
    ]);
    const ahora = nowStamp();
    const plazos = new Map<number, { casos: number; bien: number }>();
    for (const t of tiempos) {
      const p = plazos.get(t.id) ?? { casos: 0, bien: 0 };
      for (const m of Object.values(medidas(t, ahora))) {
        if (m.estado !== 'a_tiempo' && m.estado !== 'tarde') continue;
        p.casos++;
        if (m.estado === 'a_tiempo') p.bien++;
      }
      plazos.set(t.id, p);
    }
    for (const [id, p] of plazos) poner(id, 'plazos', p.casos, p.bien);
    for (const t of trabajos) poner(t.id, 'repite', t.n, t.n - t.repite);
    await conNoConformes(new Map(trabajos.map((t) => [t.id, t.n])));
  }
  return hechos;
}

const HECHAS = `SELECT v.id, v.proveedor_id, v.para, v.desde, v.hasta, v.calculo, v.calculada, v.nota, v.motivo,
    v.recomendacion, v.condiciones, v.plazo, v.estado, d.nombre AS decidida_por, v.decidida, q.nombre AS creado_por,
    v.creado_por AS autor, v.creado
  FROM valoraciones v LEFT JOIN usuarios d ON d.id = v.decidida_por LEFT JOIN usuarios q ON q.id = v.creado_por`;
type FilaHecha = Omit<Hecha, 'calculo' | 'puede_aprobar'> & { calculo: string; autor: number | null };
const aHecha = (c: Context<AppEnv>, { autor, ...v }: FilaHecha): Hecha => ({
  ...v,
  calculo: JSON.parse(v.calculo) as Hecha['calculo'],
  puede_aprobar: v.estado === 'propuesta' && puedeAprobar(c, { ...v, autor }),
});
/** Una nota puesta a mano la aprueba otra persona. La que sale de los datos, también quien la propuso. */
const puedeAprobar = (c: Context<AppEnv>, v: Pick<FilaHecha, 'calculada' | 'nota' | 'autor'>) =>
  tiene(c.get('user'), 'catalogos.gestionar') && (v.calculada === v.nota || v.autor !== c.get('user').id);

valoraciones.get('/', async (c) => {
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const hoy = nowStamp().slice(0, 10);
  const [ms, proveedores, hechas] = await Promise.all([
    modelos(db, org),
    db
      .prepare(
        'SELECT id, nombre, codigo, tipo, homologado, homologado_hasta FROM proveedores WHERE activo = 1 ORDER BY nombre',
      )
      .all<{
        id: number;
        nombre: string;
        codigo: string;
        tipo: Lista['proveedores'][number]['tipo'];
        homologado: 0 | 1;
        homologado_hasta: string | null;
      }>(),
    db
      .prepare(
        `SELECT id, proveedor_id, para, nota, recomendacion, estado, hasta FROM valoraciones
         WHERE organizacion_id = ? AND estado <> 'descartada' ORDER BY id`,
      )
      .bind(org)
      .all<Lista['proveedores'][number]['hechas'][number] & { proveedor_id: number; para: Para }>(),
  ]);
  const filas: Lista['proveedores'] = [];
  for (const para of PARA) {
    const m = ms[para];
    const hechos = await reunir(db, org, para, haceMeses(hoy, m.meses), null);
    for (const p of proveedores.results) {
      const suyas = hechas.results.filter((v) => v.proveedor_id === p.id && v.para === para);
      if (!hechos.has(p.id) && !suyas.length) continue;
      const r = valorar(m, hechos.get(p.id) ?? {});
      filas.push({
        ...{ proveedor_id: p.id, proveedor: p.nombre, codigo: p.codigo, tipo: p.tipo, para, ...r },
        ...{ homologacion_vigente: homologacionVigente(p, hoy), sugerida: sugerida(r.nota, m) },
        hechas: suyas
          .slice(-6)
          .map(({ id, nota, recomendacion, estado, hasta }) => ({ id, nota, recomendacion, estado, hasta })),
      });
    }
  }
  return reply<'getValoraciones'>(c, {
    modelos: PARA.map((p) => ms[p]),
    proveedores: filas,
    puede: tiene(c.get('user'), 'catalogos.gestionar'),
  });
});

valoraciones.post('/modelos', async (c) => {
  requirePermiso(c, 'catalogos.gestionar');
  const b = await readOpBody<'postValoracionesModelos'>(c);
  const para = oneOf(b.para, PARA, 'Para qué');
  const criterios = (Array.isArray(b.criterios) ? b.criterios : []).flatMap((x) => {
    const criterio = oneOf(x.criterio, CRITERIOS[para], 'Criterio');
    const peso = optionalNumber(x.peso, 'El peso', 0, 100) ?? 0;
    return peso ? [{ criterio, peso }] : [];
  });
  if (!criterios.length) fail(400, 'Algo tiene que contar');
  if (new Set(criterios.map((x) => x.criterio)).size !== criterios.length) fail(400, 'Hay un criterio repetido');
  if (Math.abs(criterios.reduce((s, x) => s + x.peso, 0) - 100) > 0.01) fail(400, 'Entre todos tienen que sumar 100');
  const [bien, mal] = [optionalNumber(b.bien, 'La nota buena', 0, 100), optionalNumber(b.mal, 'La nota mala', 0, 100)];
  if (bien === null || mal === null || mal >= bien) fail(400, 'La nota para seguir tiene que ser mayor que la mínima');
  const org = orgDe(c.get('user'));
  await c.env.DB.prepare(
    `INSERT INTO valoracion_modelos (organizacion_id, para, numero, criterios, meses, minimo, bien, mal, creado_por)
     VALUES (?1, ?2, (SELECT COALESCE(MAX(numero), 0) + 1 FROM valoracion_modelos WHERE organizacion_id = ?1 AND para = ?2),
       ?3, ?4, ?5, ?6, ?7, ?8)`,
  )
    .bind(
      ...[org, para, JSON.stringify(criterios), optionalInteger(b.meses, 'Los meses', 1, 60) ?? 12],
      ...[optionalInteger(b.minimo, 'El mínimo de casos', 1, 100) ?? 3, bien, mal, c.get('user').id],
    )
    .run();
  await auditar(c, {
    ...{ accion: 'valoraciones.modelo', modulo: 'proveedores', objeto: `valoracion_modelo:${para}` },
    detalle: criterios.map((x) => `${x.criterio} ${x.peso}`).join(', '),
  }).run();
  return reply<'postValoracionesModelos'>(c, { ok: true }, 201);
});

valoraciones.get('/de/:id', async (c) => {
  const { results } = await c.env.DB.prepare(
    `${HECHAS} WHERE v.organizacion_id = ? AND v.proveedor_id = ? ORDER BY v.id DESC LIMIT 100`,
  )
    .bind(orgDe(c.get('user')), param(c))
    .all<FilaHecha>();
  return reply<'getValoracionesDeById'>(
    c,
    results.map((v) => aHecha(c, v)),
  );
});

/** Guarda lo que sale hoy, con la recomendación de una persona. Mientras no se apruebe es una propuesta. */
valoraciones.post('/', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const b = await readOpBody<'postValoraciones'>(c);
  const para = oneOf(b.para, PARA, 'Para qué');
  const p =
    (await db
      .prepare('SELECT id, nombre FROM proveedores WHERE id = ? AND activo = 1')
      .bind(b.proveedor_id ?? 0)
      .first<{ id: number; nombre: string }>()) ?? fail(400, 'Ese proveedor no existe o está dado de baja');
  const modelo = (await modelos(db, org))[para];
  const hasta = nowStamp().slice(0, 10);
  const desde = haceMeses(hasta, modelo.meses);
  const r = valorar(modelo, (await reunir(db, org, para, desde, p.id)).get(p.id) ?? {});
  const nota =
    optionalNumber(b.nota, 'La nota', 0, 100) ?? r.nota ?? fail(400, 'No hay bastantes datos: pon tú la nota');
  const motivo = nota === r.nota ? '' : text(b.motivo, 'por qué esa nota', 1000);
  const recomendacion = oneOf(b.recomendacion, RECOMENDACIONES, 'Qué se recomienda');
  const condiciones =
    recomendacion === 'condicionar'
      ? text(b.condiciones, 'qué tiene que cumplir', 1000)
      : optionalText(b.condiciones, 1000);
  const plazo = optionalDate(b.plazo, 'Fecha');
  const [, fila] = await db.batch([
    exigir(
      db,
      `NOT EXISTS (SELECT 1 FROM valoraciones WHERE organizacion_id = ? AND proveedor_id = ? AND para = ?
         AND estado = 'propuesta')`,
      ...[org, p.id, para],
    ),
    db
      .prepare(
        `INSERT INTO valoraciones (organizacion_id, proveedor_id, para, desde, hasta, calculo, calculada, nota, motivo,
           recomendacion, condiciones, plazo, creado_por) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        ...[org, p.id, para, desde, hasta, JSON.stringify({ modelo, ...r }), r.nota, nota, motivo],
        ...[recomendacion, condiciones, plazo, u.id],
      ),
    ...sentenciasNotificar(db, {
      ...{ para: 'catalogos.gestionar', organizacion: org, salvo: u.id, tipo: 'compra' },
      texto: `Hay una valoración de ${p.nombre} por aprobar`,
      enlace: `/proveedores/${p.id}`,
    }),
  ]);
  return reply<'postValoraciones'>(c, { id: fila!.meta.last_row_id }, 201);
});

valoraciones.post('/:id/estado', async (c) => {
  requirePermiso(c, 'catalogos.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const id = param(c);
  const accion = oneOf(
    (await readOpBody<'postValoracionesByIdEstado'>(c)).accion,
    ['aprobar', 'descartar'] as const,
    'Acción',
  );
  const v =
    (await db.prepare(`${HECHAS} WHERE v.organizacion_id = ? AND v.id = ?`).bind(orgDe(u), id).first<FilaHecha>()) ??
    fail(404, 'Esa valoración no existe');
  if (v.estado !== 'propuesta') fail(409, 'Ya está decidida');
  if (accion === 'aprobar' && !puedeAprobar(c, v)) fail(403, 'La nota está puesta a mano: la aprueba otra persona');
  await db.batch([
    exigir(db, `(SELECT estado FROM valoraciones WHERE id = ?) = 'propuesta'`, id),
    db
      .prepare('UPDATE valoraciones SET estado = ?, decidida_por = ?, decidida = ? WHERE id = ?')
      .bind(accion === 'aprobar' ? 'aprobada' : 'descartada', u.id, nowStamp(), id),
  ]);
  await auditar(c, {
    ...{ accion: 'valoraciones.decidir', modulo: 'proveedores', objeto: `proveedor:${v.proveedor_id}` },
    detalle: `${accion}: ${v.nota}, ${v.recomendacion}`,
  }).run();
  return reply<'postValoracionesByIdEstado'>(c, { ok: true });
});
