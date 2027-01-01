import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, filtroActivos, filtroOrg, orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { isoDate, nowStamp, oneOf, optionalDate, optionalId, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { comprobarPersona } from '../../mejora/infra/http.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { comprobarProveedor } from '../../proveedores/infra/http.ts';
import { CUANTO, DISPOSICIONES, faltaParaCerrar, GRAVEDADES, IMPACTOS, ORIGENES } from '../domain/cierre.ts';
import { juntarAlcance, leerAlcance, leerOtras, rutasAlcance, sinMirar } from './alcance.ts';
import { rutasCoste } from './coste.ts';
import { leerOcho, rutasOcho } from './ocho.ts';
import { leerPeticiones, rutasPeticiones, sinContestar } from './peticiones.ts';
import { fechaDelTipo, fechaQueQueda, pocoGrave, CLASES_FECHA } from '../domain/tipos.ts';
import { areaDeMaquina, areaVigente } from './areas.ts';
import { datosDe, datosQueFaltan, guardarDatos, leerDatos } from './campos.ts';
import { tipoDeVersion, tipoVigente } from './tipos.ts';
import { leerReclamaciones, rutasReclamaciones, sinResolver } from './reclamaciones.ts';

/** No conformidades: lo que no sale como debe, qué se hace con ello y cómo se evita. En /api/no-conformidades. */
export const noConformidades = new Hono<AppEnv>();
noConformidades.use('*', conPermiso('ordenes.ver_todas'));

type Fila = OpResponse<'getNoConformidades'>[number];
type Ficha = OpResponse<'getNoConformidadesById'>;

const COLUMNAS = `x.id, x.referencia, x.titulo, x.origen, x.detectada, x.gravedad, x.estado, x.activo_id, a.codigo AS activo_codigo,
  x.responsable_id, r.nombre AS responsable, x.fecha_objetivo, x.fecha_clase, x.cerrada,
  tv.tipo_id, tv.nombre AS tipo, x.area_id, ar.nombre AS area,
  (SELECT COUNT(*) FROM acciones z WHERE z.no_conformidad_id = x.id AND z.estado IN ('pendiente', 'en_curso'))
    AS acciones_abiertas`;
const DESDE = `no_conformidades x LEFT JOIN activos a ON a.id = x.activo_id LEFT JOIN usuarios r ON r.id = x.responsable_id
  LEFT JOIN calidad_tipo_versiones tv ON tv.id = x.tipo_version_id LEFT JOIN calidad_areas ar ON ar.id = x.area_id`;
/** Las de su organización; quien solo ve algunas máquinas, las de esas y las que no son de ninguna. */
export const noConformidadesVisibles = (u: SessionUser) =>
  `${filtroOrg(u, 'x')}${u.activos ? ` AND (x.activo_id IS NULL OR (${filtroActivos(u)}))` : ''}`;

noConformidades.get('/', async (c) => {
  const activo = optionalId(c.req.query('activo_id') || null, 'Máquina');
  const orden = optionalId(c.req.query('orden_id') || null, 'Orden');
  const { results } = await c.env.DB.prepare(
    `SELECT ${COLUMNAS} FROM ${DESDE}
     WHERE ${noConformidadesVisibles(c.get('user'))} AND (?1 IS NULL OR x.activo_id = ?1
       OR x.id IN (SELECT no_conformidad_id FROM no_conformidad_alcance WHERE activo_id = ?1)) AND (?2 IS NULL OR x.orden_id = ?2)
     ORDER BY x.estado <> 'abierta', x.fecha_objetivo IS NULL, x.fecha_objetivo, x.id DESC LIMIT 500`,
  )
    .bind(activo, orden)
    .all<Fila>();
  return reply<'getNoConformidades'>(c, results);
});

type Guardada = Omit<
  Ficha,
  | 'falta'
  | 'ocho'
  | 'acciones'
  | 'cambios'
  | 'lista'
  | 'otras'
  | 'peticiones'
  | 'reclamaciones'
  | 'datos'
  | 'puede_cambiar'
> & {
  analisis_estado: string | null;
  tipo_version_id: number | null;
};

export async function buscar(c: Context<AppEnv>, id = param(c)): Promise<Guardada> {
  return (
    (await c.env.DB.prepare(
      `SELECT ${COLUMNAS}, x.descripcion, x.requisito, x.evidencia, x.orden_id, x.proveedor_id, p.nombre AS proveedor, x.instrumento_id, it.codigo AS instrumento,
         x.contencion, x.alcance, x.disposicion, x.disposicion_detalle, x.necesita_accion, x.necesita_motivo,
         x.analisis_id, an.titulo AS analisis, an.estado AS analisis_estado, x.duplicada_de,
         (SELECT z.referencia FROM no_conformidades z WHERE z.id = x.duplicada_de) AS duplicada_de_referencia,
         ${IMPACTOS.map((i) => `x.impacto_${i}`).join(', ')}, x.propuesta_por, au.nombre AS autorizada_por, x.autorizada, x.tipo_version_id,
         tv.autoriza_id, za.nombre AS autoriza, tv.gravedad_minima
       FROM ${DESDE} LEFT JOIN proveedores p ON p.id = x.proveedor_id LEFT JOIN analisis an ON an.id = x.analisis_id
       LEFT JOIN instrumentos it ON it.id = x.instrumento_id LEFT JOIN usuarios au ON au.id = x.autorizada_por
       LEFT JOIN usuarios za ON za.id = tv.autoriza_id
       WHERE x.id = ? AND ${noConformidadesVisibles(c.get('user'))}`,
    )
      .bind(id)
      .first<Guardada>()) ?? fail(404, 'Esa no conformidad no existe')
  );
}

/** Aceptarlo así sin que nadie lo haya autorizado. */
const sinAutorizar = (x: Pick<Guardada, 'disposicion' | 'autorizada'>) =>
  x.disposicion === 'concesion' && !x.autorizada;

const accionesDe = async (db: D1Database, id: number) =>
  (
    await db
      .prepare(
        `SELECT x.id, x.titulo, x.descripcion, x.criterio, x.responsable_id, u.nombre AS responsable, x.fecha_limite,
           x.fecha_original, x.prorroga_motivo, x.estado, x.eficacia
         FROM acciones x LEFT JOIN usuarios u ON u.id = x.responsable_id WHERE x.no_conformidad_id = ? ORDER BY x.id`,
      )
      .bind(id)
      .all<Ficha['acciones'][number]>()
  ).results;

noConformidades.get('/:id', async (c) => {
  const db = c.env.DB;
  const { analisis_estado, tipo_version_id, ...x } = await buscar(c);
  void tipo_version_id;
  const u = c.get('user');
  const [acciones, lista, otras, sin_mirar, peticiones, reclamaciones, datos, cambios] = await Promise.all([
    accionesDe(db, x.id),
    leerAlcance(db, u, x.id),
    leerOtras(db, noConformidadesVisibles(u), x.id),
    sinMirar(db, x.id),
    leerPeticiones(db, u, x.id),
    leerReclamaciones(db, x.id),
    datosDe(db, x.id),
    db
      .prepare(
        `SELECT z.que, z.detalle, u.nombre AS usuario, z.creado FROM no_conformidad_cambios z
         LEFT JOIN usuarios u ON u.id = z.usuario_id WHERE z.no_conformidad_id = ? ORDER BY z.id DESC LIMIT 100`,
      )
      .bind(x.id)
      .all<Ficha['cambios'][number]>(),
  ]);
  const ocho = await leerOcho(db, { ...x, analisis_estado }, acciones);
  return reply<'getNoConformidadesById'>(c, {
    ...x,
    ocho,
    ...{ acciones, lista, otras, peticiones, reclamaciones, datos },
    cambios: cambios.results,
    falta:
      x.estado === 'abierta'
        ? [
            ...faltaParaCerrar({
              ...{ ...x, acciones, sin_mirar, sin_autorizar: sinAutorizar(x) },
              sin_contestar: peticiones.filter((p) => p.estado === 'pendiente').length,
              sin_resolver: reclamaciones.filter((p) => p.estado === 'pendiente').length,
              analisis_abierto: analisis_estado === 'abierto',
              pasos: ocho?.pasos.map((p) => p.falta),
            }),
            ...(await datosQueFaltan(db, orgDe(u), x.tipo_id, datos)),
          ]
        : [],
    puede_cambiar: tiene(u, 'ordenes.planificar'),
  });
});

export const apuntar = (
  db: D1Database,
  id: number | null,
  que: Ficha['cambios'][number]['que'],
  detalle: string,
  u: number,
) =>
  db
    .prepare(
      `INSERT INTO no_conformidad_cambios (no_conformidad_id, que, detalle, usuario_id)
       VALUES (COALESCE(?, (SELECT MAX(id) FROM no_conformidades)), ?, ?, ?)`,
    )
    .bind(id, que, detalle.slice(0, 1000), u);

/** La puede apuntar cualquiera que vea las órdenes: cuanto antes se sepa, mejor. */
noConformidades.post('/', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  // Verla basta para leerla; para apuntarla hay que poder avisar, trabajar o planificar (no solo consultar).
  if (!(['ordenes.avisar', 'ordenes.ejecutar', 'ordenes.planificar'] as const).some((p) => tiene(u, p)))
    fail(403, 'Quien solo consulta no apunta no conformidades');
  const b = await readOpBody<'postNoConformidades'>(c);
  const detectada = isoDate(b.detectada) ?? fail(400, 'Falta cuándo se vio');
  if (detectada > nowStamp().slice(0, 10)) fail(400, 'Ese día todavía no ha llegado');
  const orden_id = optionalId(b.orden_id, 'Orden');
  let activo_id = optionalId(b.activo_id, 'Máquina');
  if (orden_id !== null)
    activo_id = (
      (await db
        .prepare(
          `SELECT o.activo_id FROM ordenes o JOIN activos a ON a.id = o.activo_id WHERE o.id = ? AND ${filtroActivos(u)}`,
        )
        .bind(orden_id)
        .first<{ activo_id: number }>()) ?? fail(400, 'Esa orden no existe')
    ).activo_id;
  else if (
    activo_id !== null &&
    !(await db
      .prepare(`SELECT 1 FROM activos a WHERE a.id = ? AND ${filtroActivos(u)}`)
      .bind(activo_id)
      .first())
  )
    fail(400, 'Esa máquina no existe');
  const proveedor_id = optionalId(b.proveedor_id, 'Proveedor');
  await comprobarProveedor(db, proveedor_id);
  const instrumento_id = optionalId(b.instrumento_id, 'Aparato');
  if (
    instrumento_id !== null &&
    !(await db
      .prepare('SELECT 1 FROM instrumentos WHERE id = ? AND organizacion_id = ?')
      .bind(instrumento_id, orgDe(u))
      .first())
  )
    fail(400, 'Ese aparato no existe');
  const titulo = text(b.titulo, 'el título', 160);
  const tipo = await tipoVigente(db, orgDe(u), optionalId(b.tipo_id, 'Tipo'));
  // Sin decir el área, la de la máquina. La lleva quien diga el tipo y, si no dice, quien responde del área.
  const elegida = optionalId(b.area_id, 'Área');
  const area = elegida ? await areaVigente(db, orgDe(u), elegida) : await areaDeMaquina(db, orgDe(u), activo_id);
  const datos = await leerDatos(db, orgDe(u), tipo?.tipo_id ?? null, b.datos, null);
  const responsable_id = tipo?.responsable_id ?? area?.responsable_id ?? null;
  const f = {
    ...{ tipo_version_id: tipo?.id ?? null, area_id: area?.id ?? null, responsable_id },
    titulo,
    origen: oneOf(b.origen, ORIGENES, 'De dónde sale'),
    detectada,
    descripcion: text(b.descripcion, 'qué ha pasado', 2000),
    requisito: text(b.requisito, 'qué se incumple', 1000),
    evidencia: optionalText(b.evidencia, 2000),
    contencion: optionalText(b.contencion, 2000),
    ...{ activo_id, orden_id, proveedor_id, instrumento_id, creado_por: u.id, organizacion_id: orgDe(u) },
  };
  const [r] = await db.batch([
    db
      .prepare(
        `INSERT INTO no_conformidades (${Object.keys(f).join(', ')})
         VALUES (${Object.keys(f)
           .map(() => '?')
           .join(', ')})`,
      )
      .bind(...Object.values(f)),
    apuntar(db, null, 'creada', '', u.id),
    ...guardarDatos(db, null, datos),
  ]);
  const id = r!.meta.last_row_id;
  await db.batch(
    sentenciasNotificar(db, {
      ...{ para: 'ordenes.planificar', organizacion: orgDe(u), salvo: u.id, tipo: 'accion' },
      ...{ texto: `Nueva no conformidad: ${titulo}`, enlace: `/no-conformidades/${id}` },
    }),
  );
  if (responsable_id && responsable_id !== u.id)
    await db.batch(
      sentenciasNotificar(db, {
        ...{ para: [responsable_id], tipo: 'accion', enlace: `/no-conformidades/${id}` },
        texto: `Te toca llevar la no conformidad «${titulo}»`,
      }),
    );
  await auditar(c, {
    accion: 'calidad.crear',
    modulo: 'mejora',
    objeto: `no_conformidad:${id}`,
    detalle: titulo,
  }).run();
  return reply<'postNoConformidades'>(c, { id }, 201);
});

const NOMBRES: Record<string, string> = {
  titulo: 'Título',
  descripcion: 'Qué ha pasado',
  requisito: 'Qué se incumple',
  evidencia: 'Cómo se sabe',
  gravedad: 'Gravedad',
  contencion: 'Qué se hizo nada más verlo',
  alcance: 'A qué más puede afectar',
  disposicion: 'Qué se hace con ello',
  disposicion_detalle: 'Detalle de lo que se hace',
  necesita_accion: 'Si hay que quitar la causa',
  necesita_motivo: 'Por qué',
  ...{ impacto_seguridad: 'Daño a la seguridad', impacto_ambiente: 'Daño al ambiente' },
  ...{ impacto_produccion: 'Daño a la producción', impacto_coste: 'Coste', impacto_calidad: 'Daño a la calidad' },
  analisis_id: 'Análisis de la causa',
  responsable_id: 'Responsable',
  fecha_objetivo: 'Fecha objetivo',
  fecha_clase: 'De dónde sale la fecha',
  tipo_version_id: 'Tipo',
  area_id: 'Área',
};

noConformidades.put('/:id', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const x = await buscar(c);
  if (x.estado !== 'abierta') fail(409, 'Ya no está abierta: si hace falta, vuelve a abrirla');
  const b = await readOpBody<'putNoConformidadesById'>(c);
  const disposicion = b.disposicion ? oneOf(b.disposicion, DISPOSICIONES, 'Qué se hace') : null;
  const necesita = b.necesita_accion ?? null;
  const gravedad = b.gravedad ? oneOf(b.gravedad, GRAVEDADES, 'Gravedad') : null;
  // Con el mismo tipo siguen valiendo las reglas de cuando se le puso.
  const pedido = b.tipo_id === undefined ? x.tipo_id : optionalId(b.tipo_id, 'Tipo');
  const antes = await tipoDeVersion(db, x.tipo_version_id);
  const tipo = pedido === x.tipo_id ? antes : await tipoVigente(db, orgDe(u), pedido);
  if (pocoGrave(gravedad, tipo?.gravedad_minima ?? null))
    fail(400, `Las de «${tipo!.nombre}» como poco son ${tipo!.gravedad_minima === 'critica' ? 'críticas' : 'mayores'}`);
  const area_id = b.area_id === undefined ? x.area_id : optionalId(b.area_id, 'Área');
  if (area_id !== null && area_id !== x.area_id) await areaVigente(db, orgDe(u), area_id);
  const f = {
    titulo: text(b.titulo, 'el título', 160),
    descripcion: text(b.descripcion, 'qué ha pasado', 2000),
    requisito: text(b.requisito, 'qué se incumple', 1000),
    evidencia: optionalText(b.evidencia, 2000),
    gravedad,
    tipo_version_id: tipo?.id ?? null,
    area_id,
    fecha_clase: oneOf(b.fecha_clase ?? x.fecha_clase, CLASES_FECHA, 'De dónde sale la fecha'),
    contencion: optionalText(b.contencion, 2000),
    alcance: optionalText(b.alcance, 2000),
    disposicion,
    // Aceptar algo fuera de lo que se pide solo vale si queda escrito hasta dónde.
    disposicion_detalle:
      disposicion === 'concesion'
        ? text(b.disposicion_detalle, 'en qué condiciones se acepta así', 1000)
        : optionalText(b.disposicion_detalle, 1000),
    necesita_accion: necesita === null ? null : necesita ? 1 : 0,
    necesita_motivo: necesita === false ? text(b.necesita_motivo, 'por qué no hace falta quitar la causa', 500) : '',
    analisis_id: optionalId(b.analisis_id, 'Análisis'),
    responsable_id: optionalId(b.responsable_id, 'Responsable'),
    fecha_objetivo: fechaQueQueda(
      optionalDate(b.fecha_objetivo, 'Fecha objetivo'),
      x.fecha_objetivo,
      fechaDelTipo(x.detectada, x.gravedad, antes),
      fechaDelTipo(x.detectada, gravedad, tipo),
    ),
    ...Object.fromEntries(
      IMPACTOS.map((i) => {
        const v = b[`impacto_${i}`];
        return [`impacto_${i}`, v ? oneOf(v, CUANTO, 'A qué perjudica') : null];
      }),
    ),
  };
  if (f.fecha_clase !== 'casa' && !f.fecha_objetivo) fail(400, 'Di qué día marca el contrato o la ley');
  await comprobarPersona(db, f.responsable_id, orgDe(u));
  if (
    f.analisis_id !== null &&
    !(await db
      .prepare('SELECT 1 FROM analisis WHERE id = ? AND organizacion_id = ?')
      .bind(f.analisis_id, orgDe(u))
      .first())
  )
    fail(400, 'Ese análisis no existe');
  const cambia = Object.entries(f).filter(([k, v]) => x[k as keyof Guardada] !== v);
  const datos = await leerDatos(db, orgDe(u), tipo?.tipo_id ?? null, b.datos, await datosDe(db, x.id));
  if (!cambia.length && !datos.length) return reply<'putNoConformidadesById'>(c, { ok: true });
  // Si cambia lo que se acepta, lo autorizado antes ya no vale.
  const concesion = cambia.some(([k]) => k === 'disposicion' || k === 'disposicion_detalle');
  const propone = concesion && f.disposicion === 'concesion';
  await db.batch([
    exigir(db, '(SELECT estado FROM no_conformidades WHERE id = ?) = ?', x.id, x.estado),
    ...(concesion
      ? [
          db
            .prepare(
              'UPDATE no_conformidades SET propuesta_por = ?, autorizada_por = NULL, autorizada = NULL WHERE id = ?',
            )
            .bind(propone ? u.id : null, x.id),
        ]
      : []),
    ...(propone
      ? sentenciasNotificar(db, {
          ...{ para: 'ordenes.planificar', organizacion: orgDe(u), salvo: u.id, tipo: 'accion' },
          ...{ enlace: `/no-conformidades/${x.id}`, texto: `Hay que autorizar que se acepte así: «${f.titulo}»` },
        })
      : []),
    ...(cambia.length
      ? [
          db
            .prepare(`UPDATE no_conformidades SET ${cambia.map(([k]) => `${k} = ?`).join(', ')} WHERE id = ?`)
            .bind(...cambia.map(([, v]) => v), x.id),
        ]
      : []),
    ...guardarDatos(db, x.id, datos),
    apuntar(db, x.id, 'cambiada', [...cambia.map(([k]) => NOMBRES[k]), ...datos.map((k) => k.nombre)].join(', '), u.id),
    ...(f.responsable_id && f.responsable_id !== x.responsable_id && f.responsable_id !== u.id
      ? sentenciasNotificar(db, {
          ...{ para: [f.responsable_id], tipo: 'accion', enlace: `/no-conformidades/${x.id}` },
          texto: `Te han encargado la no conformidad «${f.titulo}»`,
        })
      : []),
    // Con una crítica no se espera a que alguien mire la lista.
    ...(f.gravedad === 'critica' && x.gravedad !== 'critica'
      ? sentenciasNotificar(db, {
          ...{ para: 'ordenes.planificar', organizacion: orgDe(u), salvo: u.id, tipo: 'alarma' },
          ...{ enlace: `/no-conformidades/${x.id}`, texto: `No conformidad crítica: «${f.titulo}»` },
        })
      : []),
  ]);
  return reply<'putNoConformidadesById'>(c, { ok: true });
});

/** Cerrarla, volver a abrirla o decir que es la misma que otra. */
noConformidades.post('/:id/estado', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const x = await buscar(c);
  const b = await readOpBody<'postNoConformidadesByIdEstado'>(c);
  const a = oneOf(b.estado, ['abierta', 'cerrada', 'duplicada'] as const, 'Estado');
  if (a === x.estado || (a !== 'abierta' && x.estado !== 'abierta')) fail(409, 'No puede pasar a ese estado');
  let detalle: string;
  let duplicada: number | null = null;
  if (a === 'cerrada') {
    const acciones = await accionesDe(db, x.id);
    const falta = faltaParaCerrar({
      ...x,
      acciones,
      pasos: (await leerOcho(db, x, acciones))?.pasos.map((p) => p.falta),
      analisis_abierto: x.analisis_estado === 'abierto',
      sin_autorizar: sinAutorizar(x),
      sin_mirar: await sinMirar(db, x.id),
      sin_contestar: await sinContestar(db, x.id),
      sin_resolver: await sinResolver(db, x.id),
    });
    falta.push(...(await datosQueFaltan(db, orgDe(u), x.tipo_id, await datosDe(db, x.id))));
    if (falta.length) fail(409, `Para cerrarla falta ${falta.join(', ')}`);
    detalle = optionalText(b.texto, 1000);
  } else if (a === 'abierta') detalle = text(b.texto, 'por qué se vuelve a abrir', 1000);
  else {
    const otra = await buscar(c, optionalId(b.duplicada_de, 'La otra') ?? fail(400, 'Di de cuál es repetida'));
    if (otra.id === x.id || otra.estado === 'duplicada') fail(400, 'Elige la que se va a seguir usando');
    duplicada = otra.id;
    detalle = `Es la misma que la ${otra.referencia}`;
  }
  await db.batch([
    exigir(db, '(SELECT estado FROM no_conformidades WHERE id = ?) = ?', x.id, x.estado),
    db
      .prepare('UPDATE no_conformidades SET estado = ?, cerrada = ?, duplicada_de = ? WHERE id = ?')
      .bind(a, a === 'abierta' ? null : nowStamp(), duplicada, x.id),
    // Lo que se había encargado sigue en la que se queda.
    ...(duplicada ? juntarAlcance(db, x.id, duplicada, u.id) : []),
    ...(duplicada
      ? [
          'acciones',
          'calidad_auditoria_puntos',
          'controles',
          'no_conformidad_peticiones',
          'no_conformidad_reclamaciones',
          'no_conformidad_ordenes',
          'cargos',
        ].map((t) =>
          db.prepare(`UPDATE ${t} SET no_conformidad_id = ? WHERE no_conformidad_id = ?`).bind(duplicada, x.id),
        )
      : []),
    apuntar(db, x.id, a === 'abierta' ? 'reabierta' : a, detalle, u.id),
  ]);
  await auditar(c, {
    ...{ accion: 'calidad.estado', modulo: 'mejora', objeto: `no_conformidad:${x.id}`, detalle: a, motivo: detalle },
  }).run();
  return reply<'postNoConformidadesByIdEstado'>(c, { ok: true });
});

rutasCoste(noConformidades, { buscar });
rutasAlcance(noConformidades, { buscar, apuntar });
rutasPeticiones(noConformidades, { buscar, apuntar });
rutasOcho(noConformidades, { buscar, apuntar });
rutasReclamaciones(noConformidades, { buscar, apuntar });
