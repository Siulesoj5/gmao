import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { requirePermiso } from '../../../shared/acceso.ts';
import { sentenciaAuditoria } from '../../../shared/auditoria.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, oneOf, optionalId, text } from '../../../shared/http.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { cadena, dentroDe } from '../../organizaciones/domain/arbol.ts';
import { MODULOS, NOMBRES_MODULOS, requiere, resolverModulos } from '../../organizaciones/domain/herencia.ts';
import { administrada, auditar, type Fila, todas } from '../../organizaciones/infra/comun.ts';
import { leerModulos as leerModulosPuestos } from '../../organizaciones/infra/contexto.ts';
import {
  comprobarCuota,
  comprobarModulos,
  comprobarVigencia,
  derechoEfectivo,
  esMetrica,
  type FilaDerecho,
  leerModulos,
  METRICAS,
  modulosQueSePierden,
  nivel,
  NOMBRES_METRICAS,
  periodoDe,
  versionVigente,
} from '../domain/reglas.ts';
import { cuentanEn, leerCuotas, leerDerechos, medir } from './repo.ts';

/**
 * Derechos de uso y cuotas de cada organización. Se monta en /api/organizaciones (así sigue funcionando aunque la
 * organización esté en solo lectura, que es cuando hace falta arreglarlo). Quien administra la organización lo ve;
 * solo lo cambia quien tiene `derechos.gestionar`, que es un permiso de la organización central: el administrador de
 * una organización no se amplía sus propios derechos.
 */
export const derechos = new Hono<AppEnv>();

const hoyDe = () => nowStamp().slice(0, 10);
const ORIGENES = ['contrato', 'prueba', 'convenio', 'interno'] as const;

interface FilaVersion extends FilaDerecho {
  origen: string;
  responsable: string | null;
  motivo: string;
  autor: string | null;
  creado: string;
}

/** El derecho que vale hoy, con el nombre de la organización en la que está puesto. */
function efectivoDe(filas: Fila[], derechosTodos: FilaDerecho[], org: Fila, hoy: string) {
  const d = derechoEfectivo(
    derechosTodos,
    cadena(filas, org.id).map((o) => o.id),
    hoy,
  );
  return { ...d, de: d.origen_id === null ? null : (filas.find((o) => o.id === d.origen_id)?.nombre ?? null) };
}

/** Las cuotas que valen para la organización (las suyas y las de arriba), con el consumo de cada una. */
async function cuotasDe(db: D1Database, filas: Fila[], derechosTodos: FilaDerecho[], org: Fila, hoy: string) {
  const arriba = cadena(filas, org.id).map((o) => o.id);
  const cuotas = (await leerCuotas(db)).filter((c) => arriba.includes(c.organizacion_id));
  const out = [];
  for (const c of cuotas) {
    // El nivel, con lo exacto (el almacenamiento, en MB con decimales); el consumo se enseña entero, hacia arriba.
    const exacto = await medir(db, c.metrica, cuentanEn(filas, derechosTodos, c.organizacion_id, hoy), true);
    const consumo = Math.ceil(exacto);
    out.push({
      metrica: c.metrica,
      nombre: METRICAS[c.metrica].nombre,
      de: filas.find((o) => o.id === c.organizacion_id)?.nombre ?? '',
      propia: c.organizacion_id === org.id,
      aviso: c.aviso,
      limite: c.limite,
      duro: c.duro,
      consumo,
      nivel: nivel(exacto, c),
    });
  }
  return out;
}

/**
 * El derecho de uso de la organización: el que vale hoy (propio o heredado), sus versiones, las modalidades que hay y
 * las cuotas con su consumo.
 */
derechos.get('/:id/derechos', async (c) => {
  const db = c.env.DB;
  const { org, filas } = await administrada(c);
  const hoy = hoyDe();
  const todos = await leerDerechos(db);
  const [{ results: versiones }, { results: modalidades }] = await Promise.all([
    db
      .prepare(
        `SELECT d.id, d.organizacion_id, d.version, d.modalidad, COALESCE(m.ficticia, 0) AS ficticia, d.modulos, d.desde,
           d.hasta, d.dias_gracia, d.estado, d.efectivo_desde, d.origen, r.nombre AS responsable, d.motivo,
           a.nombre AS autor, d.creado
         FROM derechos_uso d LEFT JOIN modalidades_uso m ON m.codigo = d.modalidad
           LEFT JOIN usuarios r ON r.id = d.responsable_id LEFT JOIN usuarios a ON a.id = d.creado_por
         WHERE d.organizacion_id = ? ORDER BY d.version DESC`,
      )
      .bind(org.id)
      .all<FilaVersion>(),
    db
      .prepare('SELECT codigo, nombre, ficticia FROM modalidades_uso WHERE activo = 1 ORDER BY nombre')
      .all<{ codigo: string; nombre: string; ficticia: number }>(),
  ]);
  const vigente = versionVigente(todos, org.id, hoy);
  const efectivo = efectivoDe(filas, todos, org, hoy);
  const u = c.get('user');
  return reply<'getOrganizacionesByIdDerechos'>(c, {
    efectivo: {
      estado: efectivo.estado,
      modalidad: efectivo.modalidad,
      ficticia: efectivo.ficticia,
      modulos: efectivo.modulos,
      hasta: efectivo.hasta,
      fin_gracia: efectivo.fin_gracia,
      de: efectivo.de,
      propio: efectivo.origen_id === org.id,
    },
    versiones: versiones.map((v) => ({
      version: v.version,
      modalidad: v.modalidad,
      modulos: leerModulos(v.modulos),
      desde: v.desde,
      hasta: v.hasta,
      dias_gracia: v.dias_gracia,
      estado: v.estado,
      origen: v.origen as (typeof ORIGENES)[number],
      responsable: v.responsable,
      efectivo_desde: v.efectivo_desde,
      motivo: v.motivo,
      autor: v.autor,
      creado: v.creado,
      vigente: vigente?.version === v.version,
      programada: v.efectivo_desde > hoy,
    })),
    modalidades: modalidades.map((m) => ({ ...m, ficticia: Boolean(m.ficticia) })),
    cuotas: await cuotasDe(db, filas, todos, org, hoy),
    catalogo_modulos: NOMBRES_MODULOS.map((m) => ({
      modulo: m,
      nombre: MODULOS[m].nombre,
      requiere: [...requiere(m)],
    })),
    puede_gestionar: u.permisos.includes('derechos.gestionar'),
  });
});

type Entrada = {
  modalidad?: unknown;
  modulos?: unknown;
  desde?: unknown;
  hasta?: unknown;
  dias_gracia?: unknown;
  estado?: unknown;
  origen?: unknown;
  responsable_id?: unknown;
  efectivo_desde?: unknown;
  motivo?: unknown;
};

/** Comprueba un derecho nuevo y dice qué perdería la organización (y las de debajo que lo heredan). */
async function comprobarEntrada(db: D1Database, filas: Fila[], org: Fila, b: Entrada) {
  const hoy = hoyDe();
  const modalidad = text(b.modalidad, 'la modalidad', 40);
  if (!(await db.prepare('SELECT 1 FROM modalidades_uso WHERE codigo = ? AND activo = 1').bind(modalidad).first()))
    fail(400, 'Esa modalidad no está en la tabla de modalidades');
  const modulos = comprobarModulos(b.modulos);
  const desde = typeof b.desde === 'string' && b.desde ? b.desde : hoy;
  const hasta = typeof b.hasta === 'string' && b.hasta ? b.hasta : null;
  comprobarVigencia(desde, hasta);
  const gracia = Number(b.dias_gracia ?? 0);
  if (!Number.isInteger(gracia) || gracia < 0 || gracia > 180) fail(400, 'Los días de gracia van de 0 a 180');
  const estado = b.estado === undefined ? 'activo' : oneOf(b.estado, ['activo', 'suspendido'] as const, 'el estado');
  const origen = b.origen === undefined ? 'contrato' : oneOf(b.origen, ORIGENES, 'el origen');
  const responsable = optionalId(b.responsable_id, 'El responsable');
  if (
    responsable !== null &&
    !(await db.prepare('SELECT 1 FROM usuarios WHERE id = ? AND activo = 1').bind(responsable).first())
  )
    fail(400, 'Ese responsable no existe');
  const efectivo = typeof b.efectivo_desde === 'string' && b.efectivo_desde ? b.efectivo_desde : hoy;
  comprobarVigencia(efectivo, null);
  if (efectivo < hoy) fail(400, 'Un cambio del derecho no se aplica hacia atrás: la fecha de efecto es hoy o después');
  const motivo = text(b.motivo, 'el motivo del cambio', 300);

  // Qué se pierde: módulos que hoy se pueden usar y con el derecho nuevo no.
  const todos = await leerDerechos(db);
  const antes = efectivoDe(filas, todos, org, hoy);
  const pierde = modulosQueSePierden(antes.modulos, leerModulos(modulos));
  const puestos = leerModulosPuestos(
    (await db.prepare('SELECT organizacion_id, modulo, activo, obligatorio FROM organizacion_modulos').all()).results,
  );
  const config = resolverModulos(
    cadena(filas, org.id).map((o) => o.id),
    puestos,
  );
  // Las de debajo que no tienen derecho propio heredan este.
  const heredan = filas
    .filter((o) => o.id !== org.id && dentroDe(filas, o.id, org.id))
    .filter((o) => {
      const propio = cadena(filas, o.id).find((x) => todos.some((d) => d.organizacion_id === x.id));
      return !propio || propio.id === org.id;
    })
    .map((o) => o.nombre);
  return {
    datos: { modalidad, modulos, desde, hasta, gracia, estado, origen, responsable, efectivo, motivo },
    impacto: {
      pierde: pierde.map((m) => ({ modulo: m, nombre: MODULOS[m].nombre, activado: config[m].valor })),
      heredan,
      // Lo que no cambia nunca al reducir un derecho: los datos se quedan.
      nota: 'Reducir el derecho no borra ningún dato: lo que deja de poder usarse vuelve a verse si se amplía.',
    },
  };
}

/** Lo que pasaría con un derecho nuevo, sin guardarlo: qué módulos se pierden y a quién afecta. */
derechos.post('/:id/derechos/simular', async (c) => {
  requirePermiso(c, 'derechos.gestionar');
  const { org, filas } = await administrada(c);
  const b = await readOpBody<'postOrganizacionesByIdDerechosSimular'>(c);
  const { impacto } = await comprobarEntrada(c.env.DB, filas, org, { ...b, motivo: b.motivo || 'Simulación' });
  return reply<'postOrganizacionesByIdDerechosSimular'>(c, impacto);
});

/**
 * Pone un derecho nuevo (una versión más; las anteriores no se tocan). Con fecha de efecto futura, vale a partir de
 * ese día. Avisa a quien administra la organización y queda en la auditoría.
 */
derechos.post('/:id/derechos', async (c) => {
  requirePermiso(c, 'derechos.gestionar');
  const db = c.env.DB;
  const { org, filas } = await administrada(c);
  const b = await readOpBody<'postOrganizacionesByIdDerechos'>(c);
  const { datos: x, impacto } = await comprobarEntrada(db, filas, org, b);
  const u = c.get('user');
  const detalle =
    `${x.modalidad}, módulos ${x.modulos === '*' ? 'todos' : x.modulos || 'ninguno'}, del ${x.desde}` +
    `${x.hasta ? ` al ${x.hasta} (+${x.gracia} días de gracia)` : ' sin fin'}, ${x.estado}, desde el ${x.efectivo}` +
    (impacto.pierde.length ? `. Deja de poder usar: ${impacto.pierde.map((p) => p.nombre).join(', ')}` : '');
  const [fila] = await db.batch([
    db
      .prepare(
        `INSERT INTO derechos_uso (organizacion_id, version, modalidad, modulos, desde, hasta, dias_gracia, estado, origen,
           responsable_id, efectivo_desde, motivo, creado_por)
         SELECT ?, COALESCE(MAX(version), 0) + 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? FROM derechos_uso WHERE organizacion_id = ?
         RETURNING version`,
      )
      .bind(
        org.id,
        x.modalidad,
        x.modulos,
        x.desde,
        x.hasta,
        x.gracia,
        x.estado,
        x.origen,
        x.responsable,
        x.efectivo,
        x.motivo,
        u.id,
        org.id,
      ),
    auditar(c, org, 'derecho.cambio', detalle.slice(0, 500), x.motivo),
    ...sentenciasNotificar(db, {
      para: 'organizaciones.gestionar',
      tipo: 'alarma',
      texto: `Ha cambiado el derecho de uso de ${org.nombre}${x.efectivo > hoyDe() ? ` (a partir del ${x.efectivo})` : ''}`,
      enlace: '/administracion',
      organizacion: org.id,
      salvo: u.id,
    }),
  ]);
  const version = Number((fila?.results?.[0] as { version?: number } | undefined)?.version);
  return reply<'postOrganizacionesByIdDerechos'>(c, { version, ...impacto }, 201);
});

/** Pone, cambia o quita (aviso y límite vacíos) la cuota de una métrica en la organización. */
derechos.put('/:id/cuotas/:metrica', async (c) => {
  requirePermiso(c, 'derechos.gestionar');
  const db = c.env.DB;
  const { org } = await administrada(c);
  const metrica = c.req.param('metrica');
  if (!esMetrica(metrica)) fail(404, 'Esa métrica no existe');
  const b = await readOpBody<'putOrganizacionesByIdCuotasByMetrica'>(c);
  const { aviso, limite } = comprobarCuota(b.aviso, b.limite);
  const duro = b.duro !== false;
  const quitar = aviso === null && limite === null;
  await db.batch([
    quitar
      ? db.prepare('DELETE FROM cuotas WHERE organizacion_id = ? AND metrica = ?').bind(org.id, metrica)
      : db
          .prepare(
            `INSERT INTO cuotas (organizacion_id, metrica, aviso, limite, duro) VALUES (?, ?, ?, ?, ?)
             ON CONFLICT (organizacion_id, metrica) DO UPDATE SET aviso = excluded.aviso, limite = excluded.limite,
               duro = excluded.duro, actualizado = datetime('now')`,
          )
          .bind(org.id, metrica, aviso, limite, duro ? 1 : 0),
    auditar(
      c,
      org,
      'derecho.cuota',
      quitar
        ? `Quitó la cuota de ${METRICAS[metrica].nombre}`
        : `${METRICAS[metrica].nombre}: aviso ${aviso ?? '—'}, límite ${limite ?? '—'}${duro ? '' : ' (solo informa)'}`,
    ),
  ]);
  return reply<'putOrganizacionesByIdCuotasByMetrica'>(c, { ok: true });
});

/**
 * El consumo de la organización (ella y las de debajo que cuentan), métrica a métrica: lo que hay ahora contado en los
 * datos, lo medido en cada mes, las correcciones y el total conciliado (medido + correcciones).
 */
derechos.get('/:id/consumo', async (c) => {
  const db = c.env.DB;
  const { org, filas } = await administrada(c);
  const hoy = hoyDe();
  const todos = await leerDerechos(db);
  const orgs = cuentanEn(filas, todos, org.id, hoy);
  const [{ results: mediciones }, { results: ajustes }] = await Promise.all([
    db
      .prepare(
        'SELECT metrica, periodo, valor, medido, origen FROM consumo_mediciones WHERE organizacion_id = ? ORDER BY periodo DESC',
      )
      .bind(org.id)
      .all<{ metrica: string; periodo: string; valor: number; medido: string; origen: string }>(),
    db
      .prepare(
        `SELECT x.metrica, x.periodo, x.cantidad, x.motivo, u.nombre AS autor, x.creado FROM consumo_ajustes x
         LEFT JOIN usuarios u ON u.id = x.autor_id WHERE x.organizacion_id = ? ORDER BY x.id DESC`,
      )
      .bind(org.id)
      .all<{
        metrica: string;
        periodo: string;
        cantidad: number;
        motivo: string;
        autor: string | null;
        creado: string;
      }>(),
  ]);
  const out = [];
  for (const m of NOMBRES_METRICAS) {
    const suyas = mediciones.filter((x) => x.metrica === m);
    const correcciones = ajustes.filter((x) => x.metrica === m);
    const periodos = [...new Set([...suyas.map((x) => x.periodo), ...correcciones.map((x) => x.periodo)])]
      .sort()
      .reverse();
    out.push({
      metrica: m,
      nombre: METRICAS[m].nombre,
      ahora: await medir(db, m, orgs),
      periodos: periodos.map((p) => {
        const medido = suyas.find((x) => x.periodo === p)?.valor ?? null;
        const corregido = correcciones.filter((x) => x.periodo === p).reduce((n, x) => n + x.cantidad, 0);
        return { periodo: p, medido, correcciones: corregido, total: (medido ?? 0) + corregido };
      }),
      ajustes: correcciones.map((x) => ({
        periodo: x.periodo,
        cantidad: x.cantidad,
        motivo: x.motivo,
        autor: x.autor,
        creado: x.creado,
      })),
    });
  }
  return reply<'getOrganizacionesByIdConsumo'>(c, out);
});

/** Corrige el consumo de un mes, con motivo (no se cambia lo medido: se añade la corrección). */
derechos.post('/:id/consumo/ajustes', async (c) => {
  requirePermiso(c, 'derechos.gestionar');
  const db = c.env.DB;
  const { org } = await administrada(c);
  const b = await readOpBody<'postOrganizacionesByIdConsumoAjustes'>(c);
  if (!esMetrica(b.metrica)) fail(400, 'Esa métrica no existe');
  const periodo = typeof b.periodo === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(b.periodo) ? b.periodo : null;
  if (!periodo) fail(400, 'El periodo es un mes (AAAA-MM)');
  if (periodo > periodoDe(hoyDe())) fail(400, 'No se corrige el consumo de un mes que aún no ha llegado');
  const cantidad = Number(b.cantidad);
  if (!Number.isInteger(cantidad) || cantidad === 0 || Math.abs(cantidad) > 1_000_000)
    fail(400, 'La corrección es un número entero distinto de 0');
  const motivo = text(b.motivo, 'el motivo de la corrección', 300);
  await db.batch([
    db
      .prepare(
        'INSERT INTO consumo_ajustes (organizacion_id, metrica, periodo, cantidad, motivo, autor_id) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .bind(org.id, b.metrica, periodo, cantidad, motivo, c.get('user').id),
    auditar(
      c,
      org,
      'derecho.consumo',
      `${METRICAS[b.metrica].nombre}, ${periodo}: ${cantidad > 0 ? '+' : ''}${cantidad}`,
      motivo,
    ),
  ]);
  return reply<'postOrganizacionesByIdConsumoAjustes'>(c, { ok: true }, 201);
});

/**
 * Tarea programada: mide el consumo del mes de las organizaciones que tienen cuotas (ella y las de debajo que
 * cuentan) y avisa a quien las administra cuando llega al aviso o al límite (una vez por mes y métrica).
 */
export async function medirConsumos(db: D1Database, hoy: string): Promise<number> {
  const cuotas = await leerCuotas(db);
  if (!cuotas.length) return 0;
  const [filas, todos] = await Promise.all([todas(db), leerDerechos(db)]);
  const periodo = periodoDe(hoy);
  const stmts: D1PreparedStatement[] = [];
  for (const c of cuotas) {
    const org = filas.find((o) => o.id === c.organizacion_id);
    if (!org || org.estado === 'eliminada') continue;
    const exacto = await medir(db, c.metrica, cuentanEn(filas, todos, org.id, hoy), true);
    const valor = Math.ceil(exacto);
    stmts.push(
      db
        .prepare(
          `INSERT INTO consumo_mediciones (organizacion_id, metrica, periodo, valor, origen) VALUES (?, ?, ?, ?, 'tarea')
           ON CONFLICT (organizacion_id, metrica, periodo) DO UPDATE SET valor = excluded.valor, medido = datetime('now'),
             origen = 'tarea'`,
        )
        .bind(org.id, c.metrica, periodo, valor),
    );
    const n = nivel(exacto, c);
    if (n !== 'normal') {
      const texto =
        n === 'lleno'
          ? `${org.nombre} ha llegado al límite de ${METRICAS[c.metrica].unidad} (${valor} de ${c.limite})`
          : `${org.nombre} se acerca al límite de ${METRICAS[c.metrica].unidad} (${valor}${c.limite !== null ? ` de ${c.limite}` : ''})`;
      stmts.push(
        ...sentenciasNotificar(db, {
          para: 'organizaciones.gestionar',
          tipo: 'alarma',
          texto,
          enlace: '/administracion',
          organizacion: org.id,
          clave: `cuota:${org.id}:${c.metrica}:${periodo}:${n}`,
        }),
        sentenciaAuditoria(db, {
          organizacion_id: org.id,
          usuario_id: null,
          accion: 'derecho.aviso_cuota',
          detalle: texto,
          modulo: 'organizaciones',
          objeto: `organizacion:${org.id}`,
          iniciador: 'sistema',
        }),
      );
    }
  }
  if (stmts.length) await db.batch(stmts);
  return stmts.length;
}
