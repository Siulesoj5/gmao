import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, oneOf, optionalId, optionalNumber, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { comprobarParaMedir, enDudaSql } from '../../instrumentos/infra/consultas.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { conAprobacion } from '../../preventivo/infra/versiones.ts';
import {
  type Caracteristica,
  completarMuestreo,
  DECISIONES,
  type Etapa,
  etapasDe,
  evaluar,
  fallaEnEtapas,
  type Medida,
  type Muestreo,
  type Norma,
  REGLAS,
  repartir,
  resumir,
  type Resultado,
  TIPOS_CARACTERISTICA,
} from '../domain/control.ts';
import { areaDeMaquina } from './areas.ts';

/** Planes de control y controles: qué se mide, qué se acepta y qué se decide. En /api/controles. */
export const controles = new Hono<AppEnv>();
const MIRAN = ['ordenes.ver_todas', 'almacen.gestionar'] as const;
const MIDEN = ['ordenes.ejecutar', 'ordenes.planificar', 'almacen.gestionar'] as const;
controles.use('*', async (c, next) => {
  if (!MIRAN.some((p) => tiene(c.get('user'), p))) fail(403, 'No tienes permiso para esto');
  await next();
});
const puedeMedir = (u: SessionUser) => MIDEN.some((p) => tiene(u, p));
function requireMedir(c: Context<AppEnv>) {
  if (!puedeMedir(c.get('user'))) fail(403, 'No tienes permiso para esto');
}

const MAX_PIEZAS = 200;
const MAX_CARACTERISTICAS = 40;

type Plan = OpResponse<'getControlesPlanes'>[number];
type Fila = OpResponse<'getControles'>[number];
type Ficha = OpResponse<'getControlesById'>;

// ── Planes de control ────────────────────────────────────────────────────────────────────────────────────────────

interface FilaVersion {
  id: number;
  plan_id: number;
  numero: number;
  estado: Plan['versiones'][number]['estado'];
  instrucciones: string;
  caracteristicas: string;
  muestreo: string;
  obligatorio: number;
  visto_bueno: number;
  preparada_por: number | null;
  preparada: string | null;
  aprobada_por: string | null;
  aprobada: string | null;
}
const VERSIONES = `SELECT v.id, v.plan_id, v.numero, v.estado, v.instrucciones, v.caracteristicas, v.muestreo, v.obligatorio,
    v.visto_bueno, v.preparada_por, p.nombre AS preparada, q.nombre AS aprobada_por, v.aprobada
  FROM control_plan_versiones v JOIN control_planes x ON x.id = v.plan_id LEFT JOIN usuarios p ON p.id = v.preparada_por
  LEFT JOIN usuarios q ON q.id = v.aprobada_por`;
/** Los de una máquina solo los ve quien ve esa máquina. */
const planVisible = (u: SessionUser) =>
  `x.organizacion_id = ?1${u.activos ? ` AND (x.activo_id IS NULL OR (${filtroActivos(u)}))` : ''}`;
const PLANES = `SELECT x.id, x.nombre, x.para, x.activo_id, a.codigo AS activo, x.clase_id, t.nombre AS clase, x.tipo_orden,
    x.repuesto_id, r.codigo AS repuesto, r.descripcion AS repuesto_nombre, x.retirado
  FROM control_planes x LEFT JOIN activos a ON a.id = x.activo_id LEFT JOIN tax_clases t ON t.id = x.clase_id
  LEFT JOIN repuestos r ON r.id = x.repuesto_id`;

controles.get('/planes', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const [planes, versiones, aprobar] = await Promise.all([
    db
      .prepare(`${PLANES} WHERE ${planVisible(u)} ORDER BY x.retirado, x.nombre`)
      .bind(org)
      .all<Omit<Plan, 'versiones' | 'retirado'> & { retirado: number }>(),
    db
      .prepare(`${VERSIONES} WHERE x.organizacion_id = ?1 AND v.estado <> 'sustituida' ORDER BY v.numero`)
      .bind(org)
      .all<FilaVersion>(),
    conAprobacion(db, org),
  ]);
  const planifica = tiene(u, 'ordenes.planificar');
  return reply<'getControlesPlanes'>(
    c,
    planes.results.map((x) => ({
      ...x,
      retirado: x.retirado === 1,
      versiones: versiones.results
        .filter((v) => v.plan_id === x.id)
        .map(({ plan_id: suyo, preparada_por, ...v }) => ({
          ...v,
          caracteristicas: JSON.parse(v.caracteristicas) as Caracteristica[],
          muestreo: completarMuestreo(JSON.parse(v.muestreo) as Muestreo),
          obligatorio: v.obligatorio === 1,
          visto_bueno: v.visto_bueno === 1,
          puede_aprobar: suyo === x.id && planifica && !(aprobar && preparada_por === u.id),
        })),
    })),
  );
});

function leerCaracteristicas(xs: unknown): Caracteristica[] {
  if (!Array.isArray(xs) || !xs.length) fail(400, 'Apunta al menos una cosa que comprobar');
  if (xs.length > MAX_CARACTERISTICAS) fail(400, `Como mucho, ${MAX_CARACTERISTICAS} cosas que comprobar`);
  return (xs as Record<string, unknown>[]).map((x, i) => {
    const nombre = text(x.nombre, 'qué se comprueba', 160);
    const tipo = oneOf(x.tipo, TIPOS_CARACTERISTICA, `${nombre}: tipo`);
    const esNumero = tipo === 'numero';
    const limite = (v: unknown, que: string) => (esNumero ? optionalNumber(v, `${nombre}: ${que}`, -1e12, 1e12) : null);
    const [nominal, min, max] = [limite(x.nominal, 'medida'), limite(x.min, 'mínimo'), limite(x.max, 'máximo')];
    if (esNumero && min === null && max === null) fail(400, `${nombre}: di al menos un límite`);
    if (min !== null && max !== null && min > max) fail(400, `${nombre}: el mínimo no puede pasar del máximo`);
    const lista = (v: unknown) =>
      tipo === 'lista' && Array.isArray(v)
        ? [...new Set(v.map((o) => optionalText(o, 80)).filter(Boolean))].slice(0, 20)
        : [];
    const opciones = lista(x.opciones);
    const buenas = lista(x.buenas).filter((o) => opciones.includes(o));
    if (tipo === 'lista' && (opciones.length < 2 || !buenas.length))
      fail(400, `${nombre}: hacen falta dos respuestas o más, y decir cuáles valen`);
    return {
      ...{ clave: `c${i + 1}`, nombre, tipo, critica: x.critica === true, metodo: optionalText(x.metodo, 300) },
      ...{ magnitud: (esNumero && optionalText(x.magnitud, 20)) || null, nominal, min, max, opciones, buenas },
      ...{ unidad: esNumero ? optionalText(x.unidad, 20) : '' },
      min_incluido: x.min_incluido !== false,
      max_incluido: x.max_incluido !== false,
      regla: esNumero ? oneOf(x.regla ?? 'simple', REGLAS, `${nombre}: cómo se decide`) : 'simple',
      exige_aparato: esNumero && x.exige_aparato === true,
    };
  });
}

function leerNorma(x: unknown): Norma | null {
  const n = (x ?? {}) as Record<string, unknown>;
  const nombre = optionalText(n.nombre, 120);
  if (!nombre) return null;
  return {
    ...{ nombre, nivel: optionalText(n.nivel, 20) },
    severidad: oneOf(n.severidad ?? '', ['', 'normal', 'estricta', 'reducida'] as const, 'Severidad'),
    aql: optionalNumber(n.aql, 'AQL', 0, 1000),
  };
}

function leerMuestreo(m: Record<string, unknown> = {}): Muestreo {
  const modo = oneOf(m.modo ?? 'todo', ['todo', 'fija', 'tabla'] as const, 'Cuántas se miran');
  const cuenta = oneOf(m.cuenta ?? 'piezas', ['piezas', 'fallos'] as const, 'Qué se cuenta');
  if (modo === 'todo') return { modo, cuenta, norma: null, filas: [] };
  const etapa = (f: Record<string, unknown>): Etapa => {
    const n = optionalNumber(f.n, 'Cuántas se miran', 1, MAX_PIEZAS) ?? fail(400, 'Falta cuántas se miran');
    const ac = optionalNumber(f.ac, 'Cuántas malas se admiten', 0, 10_000) ?? 0;
    const re = optionalNumber(f.re, 'Con cuántas malas se rechaza', 1, 10_001) ?? ac + 1;
    if (![n, ac, re].every(Number.isInteger)) fail(400, 'Las piezas se cuentan enteras');
    return { n, ac, re };
  };
  const filas = (Array.isArray(m.filas) ? (m.filas as Record<string, unknown>[]) : []).slice(0, 20).map((f) => {
    const primera = etapa(f);
    const mas = (Array.isArray(f.mas) ? (f.mas as Record<string, unknown>[]) : []).map(etapa);
    if (mas.length > 6) fail(400, 'Como mucho, 7 tandas');
    const todas = [primera, ...mas];
    const total = todas.reduce((s, e) => s + e.n, 0);
    if (total > MAX_PIEZAS) fail(400, `Entre todas las tandas, como mucho ${MAX_PIEZAS} piezas`);
    if (cuenta === 'piezas' && todas.at(-1)!.ac >= total)
      fail(400, 'Hay que admitir menos piezas malas de las que se miran');
    const falla = fallaEnEtapas(todas);
    if (falla) fail(400, falla);
    return { hasta: modo === 'fija' ? null : optionalNumber(f.hasta, 'Hasta cuántas', 1, 1e9), ...primera, mas };
  });
  if (modo === 'fija' ? filas.length !== 1 : !filas.length) fail(400, 'Falta cuántas se miran');
  filas.forEach((f, i) => {
    const antes = filas[i - 1];
    if (antes && (antes.hasta === null || (f.hasta !== null && f.hasta <= antes.hasta)))
      fail(400, 'Las cantidades de la tabla tienen que ir de menos a más');
  });
  return { modo, cuenta, norma: leerNorma(m.norma), filas };
}

async function camposVersion(c: Context<AppEnv>, b: Partial<Record<string, unknown>>) {
  const caracteristicas = leerCaracteristicas(b.caracteristicas);
  const magnitudes = [...new Set(caracteristicas.flatMap((x) => x.magnitud ?? []))];
  const { results } = await c.env.DB.prepare(
    'SELECT codigo, unidad FROM magnitudes WHERE codigo IN (SELECT value FROM json_each(?))',
  )
    .bind(JSON.stringify(magnitudes))
    .all<{ codigo: string; unidad: string }>();
  for (const x of caracteristicas) {
    if (x.exige_aparato && !x.magnitud) fail(400, `${x.nombre}: di qué magnitud es para saber con qué aparatos vale`);
    if (x.magnitud)
      x.unidad = results.find((m) => m.codigo === x.magnitud)?.unidad ?? fail(400, `${x.nombre}: magnitud no válida`);
  }
  return {
    instrucciones: optionalText(b.instrucciones, 2000),
    caracteristicas: JSON.stringify(caracteristicas),
    muestreo: JSON.stringify(leerMuestreo(b.muestreo as Record<string, unknown> | undefined)),
    obligatorio: b.obligatorio === true ? 1 : 0,
    visto_bueno: b.visto_bueno === true ? 1 : 0,
  };
}

const buscarPlan = async (c: Context<AppEnv>, id: number) =>
  (await c.env.DB.prepare(`${PLANES} WHERE ${planVisible(c.get('user'))} AND x.id = ?2`)
    .bind(orgDe(c.get('user')), id)
    .first<Omit<Plan, 'versiones' | 'retirado'> & { retirado: number }>()) ??
  fail(404, 'Ese plan de control no existe');

/** A qué se aplica no cambia después: para otra cosa se hace otro. Lo que se mide va por versiones. */
controles.post('/planes', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const b = await readOpBody<'postControlesPlanes'>(c);
  const para = oneOf(b.para, ['trabajo', 'recepcion'] as const, 'Para qué');
  const deTrabajo = para === 'trabajo';
  const p = {
    ...{ organizacion_id: orgDe(u), nombre: text(b.nombre, 'el nombre', 120), para },
    activo_id: deTrabajo ? optionalId(b.activo_id, 'Máquina') : null,
    clase_id: deTrabajo ? optionalId(b.clase_id, 'Tipo de máquina') : null,
    tipo_orden:
      deTrabajo && b.tipo_orden
        ? oneOf(b.tipo_orden, ['correctiva', 'preventiva', 'mejora'] as const, 'Tipo de orden')
        : null,
    repuesto_id: deTrabajo ? null : optionalId(b.repuesto_id, 'Artículo'),
  };
  if (
    p.activo_id &&
    !(await db
      .prepare(`SELECT 1 FROM activos a WHERE a.id = ? AND ${filtroActivos(u)}`)
      .bind(p.activo_id)
      .first())
  )
    fail(400, 'Esa máquina no existe');
  if (p.clase_id && !(await db.prepare('SELECT 1 FROM tax_clases WHERE id = ?').bind(p.clase_id).first()))
    fail(400, 'Ese tipo de máquina no existe');
  if (p.repuesto_id && !(await db.prepare('SELECT 1 FROM repuestos WHERE id = ?').bind(p.repuesto_id).first()))
    fail(400, 'Ese artículo no existe');
  const v = await camposVersion(c, b);
  const [r] = await db.batch([
    db
      .prepare(
        `INSERT INTO control_planes (organizacion_id, nombre, para, activo_id, clase_id, tipo_orden, repuesto_id)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(...Object.values(p)),
    db
      .prepare(
        `INSERT INTO control_plan_versiones (plan_id, numero, instrucciones, caracteristicas, muestreo, obligatorio,
           visto_bueno, preparada_por) VALUES ((SELECT MAX(id) FROM control_planes), 1, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(...Object.values(v), u.id),
  ]);
  return reply<'postControlesPlanes'>(c, { id: r!.meta.last_row_id }, 201);
});

/** Lo que vale no se toca: se prepara un borrador, y al aprobarlo sustituye al anterior. */
controles.put('/planes/:id', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const plan = await buscarPlan(c, param(c));
  const b = await readOpBody<'putControlesPlanesById'>(c);
  const v = await camposVersion(c, b);
  await db
    .prepare(
      `INSERT INTO control_plan_versiones (instrucciones, caracteristicas, muestreo, obligatorio, visto_bueno,
         preparada_por, plan_id, numero)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, (SELECT MAX(numero) + 1 FROM control_plan_versiones WHERE plan_id = ?7))
       ON CONFLICT (plan_id) WHERE estado = 'borrador' DO UPDATE SET instrucciones = ?1, caracteristicas = ?2,
         muestreo = ?3, obligatorio = ?4, visto_bueno = ?5, preparada_por = ?6`,
    )
    .bind(...Object.values(v), c.get('user').id, plan.id)
    .run();
  return reply<'putControlesPlanesById'>(c, { ok: true });
});

controles.post('/planes/:id/estado', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const plan = await buscarPlan(c, param(c));
  const b = await readOpBody<'postControlesPlanesByIdEstado'>(c);
  const accion = oneOf(b.accion, ['aprobar', 'descartar', 'retirar', 'recuperar'] as const, 'Acción');
  if (accion === 'retirar' || accion === 'recuperar') {
    await db
      .prepare('UPDATE control_planes SET retirado = ? WHERE id = ?')
      .bind(accion === 'retirar' ? 1 : 0, plan.id)
      .run();
  } else {
    const v =
      (await db
        .prepare(
          `SELECT id, numero, preparada_por FROM control_plan_versiones WHERE plan_id = ? AND estado = 'borrador'`,
        )
        .bind(plan.id)
        .first<{ id: number; numero: number; preparada_por: number | null }>()) ??
      fail(409, 'No hay ningún cambio por aprobar');
    if (accion === 'descartar') {
      if (v.numero === 1) fail(409, 'Es la primera versión: retira el plan entero');
      await db.prepare(`DELETE FROM control_plan_versiones WHERE id = ? AND estado = 'borrador'`).bind(v.id).run();
    } else {
      if (v.preparada_por === u.id && (await conAprobacion(db, orgDe(u))))
        fail(403, 'Lo tiene que aprobar otra persona, no quien lo ha preparado');
      await db.batch([
        // Que nadie lo haya cambiado mientras se leía: se aprueba lo que se ha visto.
        exigir(
          db,
          `EXISTS (SELECT 1 FROM control_plan_versiones WHERE id = ? AND estado = 'borrador' AND preparada_por IS ?)`,
          v.id,
          v.preparada_por,
        ),
        db
          .prepare(`UPDATE control_plan_versiones SET estado = 'sustituida' WHERE plan_id = ? AND estado = 'vigente'`)
          .bind(plan.id),
        db
          .prepare(
            `UPDATE control_plan_versiones SET estado = 'vigente', aprobada_por = ?, aprobada = datetime('now') WHERE id = ?`,
          )
          .bind(u.id, v.id),
      ]);
    }
  }
  await auditar(c, {
    ...{ accion: 'controles.plan', modulo: 'mejora', objeto: `control_plan:${plan.id}` },
    detalle: `${accion}: ${plan.nombre}`,
  }).run();
  return reply<'postControlesPlanesByIdEstado'>(c, { ok: true });
});

// ── Controles ────────────────────────────────────────────────────────────────────────────────────────────────────

/** De qué se hace el control: una orden de trabajo o algo que ha llegado al almacén. */
interface Objeto {
  tipo: 'orden_id' | 'revision_id';
  id: number;
  cantidad: number;
  cerrado: boolean;
}
async function buscarObjeto(c: Context<AppEnv>, orden: number | null, revision: number | null): Promise<Objeto> {
  const db = c.env.DB;
  const u = c.get('user');
  if ((orden === null) === (revision === null)) fail(400, 'Di de qué orden o de qué entrada es');
  if (orden !== null) {
    const o = await db
      .prepare(
        `SELECT o.estado FROM ordenes o JOIN activos a ON a.id = o.activo_id
         WHERE o.id = ? AND a.organizacion_id = ? AND ${filtroActivos(u)}`,
      )
      .bind(orden, orgDe(u))
      .first<{ estado: string }>();
    if (!o) fail(404, 'Esa orden no existe');
    const cerrado = ['terminada', 'cerrada', 'cancelada', 'rechazada'].includes(o.estado);
    return { tipo: 'orden_id', id: orden, cantidad: 1, cerrado };
  }
  const r = await db
    .prepare(
      `SELECT x.cantidad, x.decidido FROM revisiones_entrada x JOIN pedido_lineas l ON l.id = x.pedido_linea_id
       JOIN pedidos pd ON pd.id = l.pedido_id WHERE x.id = ? AND pd.organizacion_id = ?`,
    )
    .bind(revision, orgDe(u))
    .first<{ cantidad: number; decidido: string | null }>();
  if (!r) fail(404, 'Esa entrada no existe');
  return { tipo: 'revision_id', id: revision!, cantidad: r.cantidad, cerrado: r.decidido !== null };
}

type Aplicable = OpResponse<'getControlesDe'>[number];
/** Los planes de control que valen para una orden o una entrada, con el último control de cada uno. */
export async function controlesDe(db: D1Database, tipo: Objeto['tipo'], id: number): Promise<Aplicable[]> {
  const desde =
    tipo === 'orden_id'
      ? `ordenes o JOIN activos a ON a.id = o.activo_id JOIN control_planes x ON x.organizacion_id = a.organizacion_id
           AND x.para = 'trabajo' AND (x.activo_id IS NULL OR x.activo_id = a.id)
           AND (x.clase_id IS NULL OR x.clase_id = a.clase_id) AND (x.tipo_orden IS NULL OR x.tipo_orden = o.tipo)`
      : `revisiones_entrada o JOIN pedido_lineas l ON l.id = o.pedido_linea_id JOIN pedidos pd ON pd.id = l.pedido_id
         JOIN control_planes x ON x.organizacion_id = pd.organizacion_id AND x.para = 'recepcion'
           AND (x.repuesto_id IS NULL OR x.repuesto_id = l.repuesto_id)`;
  const { results } = await db
    .prepare(
      `SELECT x.id AS plan_id, x.nombre, COALESCE(v.obligatorio, 0) AS obligatorio, k.id AS control_id, k.estado,
         k.resultado, k.decision, k.aceptada, v.id IS NOT NULL AND x.retirado = 0 AS vale
       FROM ${desde}
       LEFT JOIN control_plan_versiones v ON v.plan_id = x.id AND v.estado = 'vigente'
       LEFT JOIN controles k ON k.id = (SELECT MAX(z.id) FROM controles z
         WHERE z.plan_id = x.id AND z.${tipo} = o.id AND z.estado <> 'anulado')
       WHERE o.id = ? AND (k.id IS NOT NULL OR (v.id IS NOT NULL AND x.retirado = 0)) ORDER BY x.nombre`,
    )
    .bind(id)
    .all<Omit<Aplicable, 'obligatorio' | 'vale'> & { obligatorio: number; vale: number }>();
  return results.map((x) => ({ ...x, obligatorio: x.obligatorio === 1 && x.vale === 1, vale: x.vale === 1 }));
}

/** Falla si a la orden le falta algún control obligatorio o no se ha dado por bueno. */
export async function comprobarControlesDeOrden(db: D1Database, orden: number): Promise<void> {
  const malos = (await controlesDe(db, 'orden_id', orden)).filter(
    (x) => x.obligatorio && (x.estado !== 'decidido' || x.decision === 'rechazado'),
  );
  if (malos.length) fail(409, `Falta pasar el control de calidad: ${malos.map((x) => x.nombre).join(', ')}`);
}

/** Falla si se quiere aceptar más de lo que dan por bueno los controles obligatorios de esa entrada. */
export async function comprobarControlesDeEntrada(db: D1Database, revision: number, aceptada: number): Promise<void> {
  if (!aceptada) return;
  for (const x of await controlesDe(db, 'revision_id', revision)) {
    if (!x.obligatorio) continue;
    if (x.estado !== 'decidido') fail(409, `Falta pasar el control de calidad: ${x.nombre}`);
    if (aceptada > (x.aceptada ?? 0)) fail(409, `El control «${x.nombre}» solo da por buenas ${x.aceptada ?? 0}`);
  }
}

controles.get('/de', async (c) => {
  const x = await buscarObjeto(
    c,
    optionalId(c.req.query('orden_id') || null, 'Orden'),
    optionalId(c.req.query('revision_id') || null, 'Entrada'),
  );
  return reply<'getControlesDe'>(c, await controlesDe(c.env.DB, x.tipo, x.id));
});

const COLUMNAS = `k.id, k.referencia, k.plan_id, x.nombre AS plan, k.orden_id, k.revision_id, a.codigo AS activo, r.codigo AS repuesto,
  l.pedido_id, k.cantidad, k.estado, k.resultado, k.decision, k.aceptada, k.no_conformidad_id, k.creado,
  i.nombre AS inspector`;
const DESDE = `controles k JOIN control_planes x ON x.id = k.plan_id LEFT JOIN ordenes o ON o.id = k.orden_id
  LEFT JOIN activos a ON a.id = o.activo_id LEFT JOIN revisiones_entrada e ON e.id = k.revision_id
  LEFT JOIN pedido_lineas l ON l.id = e.pedido_linea_id LEFT JOIN repuestos r ON r.id = l.repuesto_id
  LEFT JOIN usuarios i ON i.id = k.inspector_id`;
const visible = (u: SessionUser) =>
  `k.organizacion_id = ?1${u.activos ? ` AND (k.orden_id IS NULL OR (${filtroActivos(u)}))` : ''}`;

controles.get('/', async (c) => {
  const u = c.get('user');
  const { results } = await c.env.DB.prepare(
    `SELECT ${COLUMNAS} FROM ${DESDE} WHERE ${visible(u)}
     ORDER BY k.estado = 'por_decidir' DESC, k.estado = 'abierto' DESC, k.id DESC LIMIT 300`,
  )
    .bind(orgDe(u))
    .all<Fila>();
  return reply<'getControles'>(c, results);
});

/** Empezar un control: se fijan la versión del plan y las piezas que se miran, al azar. */
controles.post('/', async (c) => {
  requireMedir(c);
  const db = c.env.DB;
  const u = c.get('user');
  const b = await readOpBody<'postControles'>(c);
  const x = await buscarObjeto(c, optionalId(b.orden_id, 'Orden'), optionalId(b.revision_id, 'Entrada'));
  if (x.cerrado) fail(409, 'Eso ya está terminado');
  const plan_id = optionalId(b.plan_id, 'Plan') ?? fail(400, 'Falta el plan de control');
  const a =
    (await controlesDe(db, x.tipo, x.id)).find((y) => y.plan_id === plan_id && y.vale) ??
    fail(400, 'Ese plan de control no vale para esto');
  if (a.estado === 'abierto' || a.estado === 'por_decidir') fail(409, 'Ya hay uno empezado');
  let repite_motivo = '';
  if (a.control_id) {
    // Medir otra vez hasta que salga bien no es controlar: lo autoriza quien planifica, y dice por qué.
    if (!tiene(u, 'ordenes.planificar')) fail(403, 'Repetir un control lo autoriza quien planifica');
    repite_motivo = text(b.motivo, 'por qué se repite', 500);
  }
  const v = (await db
    .prepare(`SELECT id, muestreo FROM control_plan_versiones WHERE plan_id = ? AND estado = 'vigente'`)
    .bind(plan_id)
    .first<{ id: number; muestreo: string }>())!;
  const cantidad =
    x.tipo === 'revision_id' ? x.cantidad : (optionalNumber(b.cantidad, 'Cuántas hay', 1, 1_000_000) ?? x.cantidad);
  const etapas =
    etapasDe(completarMuestreo(JSON.parse(v.muestreo) as Muestreo), cantidad) ??
    fail(409, 'La tabla del plan de control no llega a esa cantidad');
  if (etapas[0]!.n > MAX_PIEZAS) fail(409, `Son demasiadas piezas para mirarlas todas aquí: como mucho, ${MAX_PIEZAS}`);
  const semilla = crypto.getRandomValues(new Uint32Array(1))[0]!;
  const [, r] = await db.batch([
    exigir(
      db,
      `NOT EXISTS (SELECT 1 FROM controles WHERE plan_id = ? AND ${x.tipo} = ? AND estado <> 'anulado' AND id > ?)`,
      ...[plan_id, x.id, a.control_id ?? 0],
    ),
    db
      .prepare(
        `INSERT INTO controles (organizacion_id, plan_id, version_id, ${x.tipo}, cantidad, piezas, admite, semilla, lote,
           repite_id, repite_motivo, creado_por) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        ...[orgDe(u), plan_id, v.id, x.id, cantidad],
        ...[JSON.stringify(repartir(Math.ceil(cantidad), etapas, semilla)[0]), etapas[0]!.ac, semilla],
        optionalText(b.lote, 120),
        ...[a.control_id, repite_motivo, u.id],
      ),
  ]);
  return reply<'postControles'>(c, { id: r!.meta.last_row_id }, 201);
});

type Guardado = Fila &
  Pick<
    Ficha,
    | 'instrucciones'
    | 'version'
    | 'admite'
    | 'lote'
    | 'repite_id'
    | 'repite_motivo'
    | 'terminado'
    | 'motivo'
    | 'decidido_por'
    | 'decidido'
  > & {
    piezas: string;
    caracteristicas: string;
    muestreo: string;
    semilla: number;
    visto_bueno: number;
    inspector_id: number | null;
    activo_id: number | null;
    proveedor_id: number | null;
  };
async function buscar(c: Context<AppEnv>) {
  const x =
    (await c.env.DB.prepare(
      `SELECT ${COLUMNAS}, v.instrucciones, v.numero AS version, v.caracteristicas, v.muestreo, v.visto_bueno, k.piezas, k.semilla, k.admite, k.lote,
         k.repite_id, k.repite_motivo, k.terminado, k.motivo, d.nombre AS decidido_por, k.decidido, k.inspector_id,
         o.activo_id, pd.proveedor_id
       FROM ${DESDE} JOIN control_plan_versiones v ON v.id = k.version_id LEFT JOIN usuarios d ON d.id = k.decidido_por
       LEFT JOIN pedidos pd ON pd.id = l.pedido_id
       WHERE ${visible(c.get('user'))} AND k.id = ?2`,
    )
      .bind(orgDe(c.get('user')), param(c))
      .first<Guardado>()) ?? fail(404, 'Ese control no existe');
  const piezas = JSON.parse(x.piezas) as number[];
  const muestreo = completarMuestreo(JSON.parse(x.muestreo) as Muestreo);
  const etapas = etapasDe(muestreo, x.cantidad)!;
  // En qué tanda va, por las piezas que ya se han sacado.
  let sacadas = 0;
  const etapa = etapas.findIndex((e) => (sacadas += e.n) >= piezas.length);
  return {
    x,
    ...{ piezas, etapas, etapa, regla: { ...etapas[etapa]!, cuenta: muestreo.cuenta } },
    caracteristicas: JSON.parse(x.caracteristicas) as Caracteristica[],
  };
}
type FilaMedida = Omit<Ficha['medidas'][number], 'antes'> & { sustituye_a: number | null };
const medidasDe = async (db: D1Database, id: number) =>
  (
    await db
      .prepare(
        `SELECT m.id, m.pieza, m.clave, m.valor, m.texto, m.incertidumbre, m.instrumento_id, t.codigo AS instrumento,
           m.resultado, m.motivo, m.sustituye_a, u.nombre AS usuario, m.creado,
           ${enDudaSql('medida_id', 'm.id')} AS en_duda
         FROM control_medidas m LEFT JOIN instrumentos t ON t.id = m.instrumento_id
         LEFT JOIN usuarios u ON u.id = m.usuario_id WHERE m.control_id = ? ORDER BY m.id`,
      )
      .bind(id)
      .all<FilaMedida>()
  ).results;
/** Las que valen: las que ninguna otra corrige. */
const vivas = (xs: readonly FilaMedida[]) => {
  const corregidas = new Set(xs.map((x) => x.sustituye_a));
  return xs.filter((x) => !corregidas.has(x.id));
};

controles.get('/:id', async (c) => {
  const u = c.get('user');
  const { x, piezas, caracteristicas, etapas, etapa, regla } = await buscar(c);
  const todas = await medidasDe(c.env.DB, x.id);
  const { visto_bueno, inspector_id, ...resto } = x;
  const planifica = tiene(u, 'ordenes.planificar');
  return reply<'getControlesById'>(c, {
    ...{ ...resto, activo_id: undefined, proveedor_id: undefined, semilla: undefined, muestreo: undefined },
    ...{ cuenta: regla.cuenta, etapas, etapa },
    ...{ piezas, caracteristicas, medidas: vivas(todas) },
    corregidas: todas.filter((m) => todas.some((n) => n.sustituye_a === m.id)),
    resumen: resumir(caracteristicas, piezas, regla, vivas(todas)),
    visto_bueno: visto_bueno === 1,
    puede_medir: puedeMedir(u) && x.estado === 'abierto',
    puede_decidir: planifica && x.estado === 'por_decidir' && !(visto_bueno === 1 && inspector_id === u.id),
    puede_anular: planifica && (x.estado === 'abierto' || x.estado === 'por_decidir'),
  });
});

/** Apuntar medidas, varias a la vez. Cambiar una ya apuntada es una corrección, con su motivo. */
controles.post('/:id/medidas', async (c) => {
  requireMedir(c);
  const db = c.env.DB;
  const u = c.get('user');
  const { x, piezas, caracteristicas } = await buscar(c);
  if (x.estado !== 'abierto') fail(409, 'Este control ya está terminado');
  const b = await readOpBody<'postControlesByIdMedidas'>(c);
  if (!Array.isArray(b.medidas) || !b.medidas.length) fail(400, 'No hay ninguna medida');
  if (b.medidas.length > 500) fail(400, 'Como mucho, 500 medidas de una vez');
  const todas = await medidasDe(db, x.id);
  const hay = new Map(vivas(todas).map((m) => [`${m.pieza}/${m.clave}`, m]));
  const vistas = new Set<string>();
  const filas = b.medidas.map((m) => {
    const k = caracteristicas.find((y) => y.clave === m.clave) ?? fail(400, 'Eso no está en el plan de control');
    const donde = `${k.nombre}, pieza ${m.pieza}`;
    if (!piezas.includes(m.pieza)) fail(400, `La pieza ${m.pieza} no es de las que hay que mirar`);
    const id = `${m.pieza}/${m.clave}`;
    if (vistas.has(id)) fail(400, `${donde}: está dos veces`);
    vistas.add(id);
    const numerico = k.tipo === 'numero' || k.tipo === 'si_no';
    const valor = numerico ? optionalNumber(m.valor, donde, -1e12, 1e12) : null;
    if (k.tipo === 'si_no' && valor !== null && valor !== 0 && valor !== 1) fail(400, `${donde}: di si o no`);
    const texto = optionalText(m.texto, 500);
    if (k.tipo === 'lista' && texto && !k.opciones.includes(texto)) fail(400, `${donde}: elige una de la lista`);
    // Dejarlo en blanco no es un cero: hay que decir por qué no se ha podido medir.
    if (valor === null && !texto) fail(400, `${donde}: apunta la medida o por qué no se ha podido`);
    const incertidumbre =
      k.tipo === 'numero' ? optionalNumber(m.incertidumbre, `${donde}: incertidumbre`, 0, 1e12) : null;
    const instrumento_id = k.tipo === 'numero' ? optionalId(m.instrumento_id, 'Aparato') : null;
    if (k.exige_aparato && valor !== null && instrumento_id === null) fail(400, `${donde}: di con qué se ha medido`);
    const antes = hay.get(id);
    return {
      ...{ pieza: m.pieza, clave: k.clave, valor, texto, incertidumbre, instrumento_id },
      resultado: evaluar(k, { valor, texto, incertidumbre }) satisfies Medida['resultado'],
      sustituye_a: antes?.id ?? null,
      motivo: antes ? text(b.motivo, 'por qué se corrige', 300) : '',
      magnitud: k.magnitud,
    };
  });
  const aparatos = new Map(filas.flatMap((f) => (f.instrumento_id ? [[f.instrumento_id, f.magnitud ?? '']] : [])));
  for (const [id, magnitud] of aparatos) await comprobarParaMedir(db, id, orgDe(u), magnitud, nowStamp().slice(0, 10));
  await db.batch([
    // Si otra persona ha apuntado o corregido algo mientras tanto, no se pisa.
    exigir(
      db,
      `(SELECT estado FROM controles WHERE id = ?1) = 'abierto'
         AND (SELECT COUNT(*) FROM control_medidas WHERE control_id = ?1) = ?2`,
      ...[x.id, todas.length],
    ),
    db
      .prepare(
        `INSERT INTO control_medidas (control_id, pieza, clave, valor, texto, incertidumbre, instrumento_id, resultado,
           sustituye_a, motivo, usuario_id)
         SELECT ?, value ->> 'pieza', value ->> 'clave', value ->> 'valor', value ->> 'texto', value ->> 'incertidumbre',
           value ->> 'instrumento_id', value ->> 'resultado', value ->> 'sustituye_a', value ->> 'motivo', ?
         FROM json_each(?)`,
      )
      .bind(x.id, u.id, JSON.stringify(filas)),
    db.prepare('UPDATE controles SET inspector_id = COALESCE(inspector_id, ?) WHERE id = ?').bind(u.id, x.id),
  ]);
  return reply<'postControlesByIdMedidas'>(c, { ok: true });
});

const QUE: Record<Resultado, string> = {
  conforme: 'ha salido bien y espera tu visto bueno',
  no_conforme: 'no ha salido bien: hay que decidir qué se hace',
  indeterminado: 'no deja claro si vale: hay que decidir qué se hace',
};

/** Con lo mirado no se puede ni aceptar ni rechazar: se saca la tanda siguiente. Cuáles son ya estaba echado a suertes. */
controles.post('/:id/otra-tanda', async (c) => {
  requireMedir(c);
  const db = c.env.DB;
  const { x, piezas, caracteristicas, etapas, etapa, regla } = await buscar(c);
  if (x.estado !== 'abierto') fail(409, 'Este control ya está terminado');
  const todas = await medidasDe(db, x.id);
  if (!resumir(caracteristicas, piezas, regla, vivas(todas)).sigue) fail(409, 'No hace falta mirar más');
  const otra = repartir(Math.ceil(x.cantidad), etapas, x.semilla)[etapa + 1]!;
  await db.batch([
    exigir(
      db,
      `(SELECT estado FROM controles WHERE id = ?1) = 'abierto' AND (SELECT piezas FROM controles WHERE id = ?1) = ?2
         AND (SELECT COUNT(*) FROM control_medidas WHERE control_id = ?1) = ?3`,
      ...[x.id, x.piezas, todas.length],
    ),
    db
      .prepare('UPDATE controles SET piezas = ?, admite = ? WHERE id = ?')
      .bind(JSON.stringify([...piezas, ...otra]), etapas[etapa + 1]!.ac, x.id),
  ]);
  return reply<'postControlesByIdOtraTanda'>(c, { ok: true });
});

/** Dar por medido. Si sale bien y no hace falta visto bueno, queda aceptado; si no, lo decide quien planifica. */
controles.post('/:id/terminar', async (c) => {
  requireMedir(c);
  const db = c.env.DB;
  const u = c.get('user');
  const { x, piezas, caracteristicas, regla } = await buscar(c);
  if (x.estado !== 'abierto') fail(409, 'Este control ya está terminado');
  const todas = await medidasDe(db, x.id);
  const { resultado, faltan, sigue } = resumir(caracteristicas, piezas, regla, vivas(todas));
  if (sigue) fail(409, 'Con estas piezas no basta: hay que mirar más');
  if (!resultado) fail(409, faltan === 1 ? 'Falta 1 medida' : `Faltan ${faltan} medidas`);
  const directo = resultado === 'conforme' && !x.visto_bueno;
  const ahora = nowStamp();
  await db.batch([
    exigir(
      db,
      `(SELECT estado FROM controles WHERE id = ?1) = 'abierto'
         AND (SELECT COUNT(*) FROM control_medidas WHERE control_id = ?1) = ?2`,
      ...[x.id, todas.length],
    ),
    db
      .prepare(
        `UPDATE controles SET resultado = ?, terminado = ?, inspector_id = ?, estado = ?, decision = ?, aceptada = ?,
           decidido = ?, decidido_por = ? WHERE id = ?`,
      )
      .bind(
        ...[resultado, ahora, u.id, directo ? 'decidido' : 'por_decidir', directo ? 'aceptado' : null],
        ...[directo ? x.cantidad : null, directo ? ahora : null, directo ? u.id : null, x.id],
      ),
    ...(directo
      ? []
      : sentenciasNotificar(db, {
          ...{ para: 'ordenes.planificar', organizacion: orgDe(u), salvo: u.id, tipo: 'accion' },
          ...{ texto: `El control «${x.plan}» ${QUE[resultado]}`, enlace: `/controles/${x.id}` },
        })),
  ]);
  return reply<'postControlesByIdTerminar'>(c, { ok: true });
});

const DICE: Record<(typeof DECISIONES)[number], string> = {
  ...{ aceptado: 'se acepta', parcial: 'se acepta una parte', concesion: 'se acepta así', rechazado: 'no se acepta' },
};

/** Qué se hace con ello. Aceptar algo que no cumple es una concesión: con su motivo y hasta dónde vale. */
controles.post('/:id/decidir', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const { x } = await buscar(c);
  if (x.estado !== 'por_decidir') fail(409, 'No hay nada que decidir en este control');
  if (x.visto_bueno && x.inspector_id === u.id) fail(403, 'El visto bueno lo da otra persona, no quien ha medido');
  const b = await readOpBody<'postControlesByIdDecidir'>(c);
  const decision = oneOf(b.decision, DECISIONES, 'Qué se hace');
  if (decision === 'aceptado' && x.resultado !== 'conforme')
    fail(400, 'No cumple lo que se pide: si se acepta, tiene que ser así y con su motivo');
  const motivo =
    decision === 'aceptado' ? optionalText(b.motivo, 1000) : text(b.motivo, 'por qué, y hasta dónde vale', 1000);
  let aceptada = decision === 'rechazado' ? 0 : x.cantidad;
  if (decision === 'parcial') {
    aceptada = optionalNumber(b.aceptada, 'Cuántas se aceptan', 0, x.cantidad) ?? fail(400, 'Falta cuántas se aceptan');
    if (!aceptada || aceptada === x.cantidad) fail(400, 'Una parte es más de cero y menos que todo');
  }
  const abrir = b.abrir_no_conformidad === true;
  if (abrir && x.resultado === 'conforme') fail(400, 'Ha salido bien: no hay ninguna no conformidad que abrir');
  const de = `Control ${x.referencia}: ${x.plan}`;
  const area = abrir ? await areaDeMaquina(db, orgDe(u), x.activo_id) : null;
  await db.batch([
    exigir(db, `(SELECT estado FROM controles WHERE id = ?) = 'por_decidir'`, x.id),
    ...(abrir
      ? [
          db
            .prepare(
              `INSERT INTO no_conformidades (organizacion_id, titulo, origen, detectada, descripcion, requisito, evidencia,
                 activo_id, orden_id, proveedor_id, creado_por, area_id, responsable_id)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .bind(
              ...[orgDe(u), `No pasa el control: ${x.plan}`.slice(0, 160), x.orden_id ? 'trabajo' : 'recepcion'],
              ...[nowStamp().slice(0, 10), motivo, `Plan de control «${x.plan}», versión ${x.version}`, de],
              ...[x.activo_id, x.orden_id, x.proveedor_id, u.id, area?.id ?? null, area?.responsable_id ?? null],
            ),
          db
            .prepare(
              `INSERT INTO no_conformidad_cambios (no_conformidad_id, que, detalle, usuario_id)
               VALUES ((SELECT MAX(id) FROM no_conformidades), 'creada', ?, ?)`,
            )
            .bind(de, u.id),
          db
            .prepare('UPDATE controles SET no_conformidad_id = (SELECT MAX(id) FROM no_conformidades) WHERE id = ?')
            .bind(x.id),
        ]
      : []),
    db
      .prepare(
        `UPDATE controles SET estado = 'decidido', decision = ?, aceptada = ?, motivo = ?, decidido_por = ?, decidido = ?
         WHERE id = ?`,
      )
      .bind(decision, aceptada, motivo, u.id, nowStamp(), x.id),
    ...(x.inspector_id
      ? sentenciasNotificar(db, {
          ...{ para: [x.inspector_id], organizacion: orgDe(u), salvo: u.id, tipo: 'accion' },
          ...{ texto: `Control «${x.plan}»: ${DICE[decision]}`, enlace: `/controles/${x.id}` },
        })
      : []),
  ]);
  await auditar(c, {
    ...{ accion: 'controles.decidir', modulo: 'mejora', objeto: `control:${x.id}`, detalle: decision, motivo },
  }).run();
  return reply<'postControlesByIdDecidir'>(c, { ok: true });
});

/** Un control que no tenía que haberse empezado. Se queda guardado, con el motivo. */
controles.post('/:id/anular', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const { x } = await buscar(c);
  if (x.estado !== 'abierto' && x.estado !== 'por_decidir') fail(409, 'Este control ya está decidido');
  const b = await readOpBody<'postControlesByIdAnular'>(c);
  const motivo = text(b.motivo, 'por qué se anula', 500);
  await db.batch([
    exigir(db, '(SELECT estado FROM controles WHERE id = ?) = ?', x.id, x.estado),
    db
      .prepare(`UPDATE controles SET estado = 'anulado', motivo = ?, decidido_por = ?, decidido = ? WHERE id = ?`)
      .bind(motivo, c.get('user').id, nowStamp(), x.id),
  ]);
  await auditar(c, {
    ...{ accion: 'controles.anular', modulo: 'mejora', objeto: `control:${x.id}`, detalle: x.plan, motivo },
  }).run();
  return reply<'postControlesByIdAnular'>(c, { ok: true });
});
