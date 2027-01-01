import { Hono } from 'hono';
import { comprobarCuotaAlta } from '../../derechos/infra/repo.ts';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, optionalDate, optionalId, optionalText, param } from '../../../shared/http.ts';
import { episDeLista } from '../../maestros/infra/http.ts';
import { comprobarPersona } from '../../mejora/infra/http.ts';
import { comprobarProveedor } from '../../proveedores/infra/http.ts';
import { copiarModelo, modeloDe } from '../../modelos/infra/copiar.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { diferencias } from '../../../shared/cambios.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { cambiosDeFicha, fechaEfectiva, motivoDeCambio } from '../domain/vida.ts';
import { criticidad } from './criticidad.ts';
import { enlaces } from './enlaces.ts';
import { contadores } from './contadores.ts';
import { codigoDeAlta } from '../../maestros/infra/codigos.ts';
import { borradores, datosDeBorrador } from './borradores.ts';
import { ficha } from './ficha.ts';
import { programas } from './programas.ts';
import { salidas } from './salidas.ts';
import { externos } from './externos.ts';
import { piezas } from './piezas.ts';
import { tecnica } from './tecnica.ts';
import { uso } from './uso.ts';
import { sentenciaEvento, vida } from './vida.ts';
import { camposActivo, COLUMNAS_ACTIVO } from '../domain/reglas.ts';
import { comprobarEscritura, ocultar } from '../../restricciones/domain/reglas.ts';
import { limites } from '../../restricciones/infra/http.ts';
import type { SessionUser } from '../../../shared/user.ts';
import {
  type Activo,
  activoPorCodigo,
  buscarActivo,
  centroCosteExiste,
  claseExiste,
  codigoLibre,
  comprobarPadreActivo,
  listarActivos,
  nombresDe,
  serieRepetida,
  ubicacionExiste,
} from './d1-repo.ts';

/** Máquinas e instalaciones, y el registro de su uso. Se monta en /api/activos. */
export const activos = new Hono<AppEnv>();
activos.use('*', conPermiso('activos.ver'));
activos.route('/borradores', borradores);
activos.route('/', vida);
activos.route('/', criticidad);
activos.route('/', uso);
activos.route('/', tecnica);
activos.route('/', piezas);
activos.route('/', enlaces);
activos.route('/', externos);
activos.route('/', salidas);
activos.route('/', ficha);
activos.route('/', programas);
activos.route('/', contadores);

// Los campos restringidos (ADR 0031) salen vacíos a quien no los puede ver.
activos.get('/', async (c) => {
  const [filas, l] = await Promise.all([
    listarActivos(c.env.DB, c.get('user')),
    limites(c.env.DB, c.get('user'), 'activos'),
  ]);
  return reply<'getActivos'>(c, ocultar('activos', filas, l));
});

/** Lo que abre la etiqueta QR de la máquina: el activo por su código. */
activos.get('/codigo/:codigo', async (c) => {
  const a = await activoPorCodigo(c.env.DB, c.req.param('codigo'), c.get('user'));
  const [visto] = ocultar('activos', [a], await limites(c.env.DB, c.get('user'), 'activos'));
  return reply<'getActivosCodigoByCodigo'>(c, visto!);
});

activos.get('/:id', async (c) => {
  const db = c.env.DB;
  const a = await buscarActivo(db, param(c), c.get('user'));
  const [riesgos, habilitaciones, personas, hijos] = await Promise.all([
    db
      .prepare(
        `SELECT r.codigo, r.nombre FROM activo_riesgos x JOIN riesgos r ON r.codigo = x.riesgo WHERE x.activo_id = ?
         ORDER BY r.nombre`,
      )
      .bind(a.id)
      .all<{ codigo: string; nombre: string }>(),
    db
      .prepare(
        `SELECT t.codigo, t.nombre FROM activo_habilitaciones x JOIN tipos_habilitacion t ON t.codigo = x.tipo
         WHERE x.activo_id = ? ORDER BY t.nombre`,
      )
      .bind(a.id)
      .all<{ codigo: string; nombre: string }>(),
    db
      .prepare(
        `SELECT h.usuario_id, u.nombre, h.caduca FROM habilitaciones_maquina h JOIN usuarios u ON u.id = h.usuario_id
         WHERE h.activo_id = ? ORDER BY u.nombre`,
      )
      .bind(a.id)
      .all<{ usuario_id: number; nombre: string; caduca: string | null }>(),
    db
      .prepare('SELECT id, codigo, nombre FROM activos WHERE padre_id = ? ORDER BY codigo')
      .bind(a.id)
      .all<{ id: number; codigo: string; nombre: string }>(),
  ]);
  const [visto] = ocultar('activos', [a], await limites(db, c.get('user'), 'activos'));
  return reply<'getActivosById'>(c, {
    ...visto!,
    riesgos: riesgos.results,
    habilitaciones: habilitaciones.results,
    personas_habilitadas: personas.results,
    hijos: hijos.results,
  });
});

/**
 * Seguridad de la máquina: sus riesgos (tabla maestra), cómo se consigna (dejarla sin energía, bloqueada y
 * señalizada) y los EPI. Si tiene algo de esto, quien empieza una orden tiene que confirmarlo antes.
 */
activos.put('/:id/seguridad', async (c) => {
  requirePermiso(c, 'activos.editar');
  const db = c.env.DB;
  const a = await buscarActivo(db, param(c), c.get('user'));
  const b = await readOpBody<'putActivosByIdSeguridad'>(c);
  const riesgos = [...new Set(Array.isArray(b.riesgos) ? b.riesgos.map(String) : [])];
  for (const r of riesgos) {
    if (!(await db.prepare('SELECT 1 FROM riesgos WHERE codigo = ?').bind(r).first()))
      fail(400, `El riesgo ${r} no existe`);
  }
  const epis = await episDeLista(db, b.epis, a.epis);
  await db.batch([
    db
      .prepare('UPDATE activos SET consignacion = ?, epis = ? WHERE id = ?')
      .bind(optionalText(b.consignacion, 4000), epis, a.id),
    db.prepare('DELETE FROM activo_riesgos WHERE activo_id = ?').bind(a.id),
    ...riesgos.map((r) => db.prepare('INSERT INTO activo_riesgos (activo_id, riesgo) VALUES (?, ?)').bind(a.id, r)),
  ]);
  return reply<'putActivosByIdSeguridad'>(c, { ok: true });
});

/**
 * Habilitaciones que pide la máquina (tipos de la tabla maestra) y personas habilitadas para ella en concreto, con
 * caducidad. Con esto, una orden de la máquina solo se asigna a quien cumple (ver habilitaciones/).
 */
activos.put('/:id/habilitaciones', async (c) => {
  requirePermiso(c, 'activos.editar');
  const u = c.get('user');
  const db = c.env.DB;
  const a = await buscarActivo(db, param(c), u);
  const b = await readOpBody<'putActivosByIdHabilitaciones'>(c);
  const tipos = [...new Set(Array.isArray(b.tipos) ? b.tipos.map(String) : [])];
  for (const t of tipos) {
    if (!(await db.prepare('SELECT 1 FROM tipos_habilitacion WHERE codigo = ?').bind(t).first()))
      fail(400, `La habilitación ${t} no existe`);
  }
  const personas = (Array.isArray(b.personas) ? b.personas : []).map((p) => ({
    id: optionalId(p?.usuario_id, 'Persona') ?? fail(400, 'Falta la persona'),
    caduca: optionalDate(p?.caduca, 'Caducidad'),
  }));
  for (const p of personas) {
    if (
      !(await db
        .prepare("SELECT 1 FROM relaciones WHERE usuario_id = ? AND organizacion_id = ? AND estado = 'activa'")
        .bind(p.id, orgDe(u))
        .first())
    )
      fail(400, 'Esa persona no es de esta organización');
  }
  await db.batch([
    db.prepare('DELETE FROM activo_habilitaciones WHERE activo_id = ?').bind(a.id),
    db.prepare('DELETE FROM habilitaciones_maquina WHERE activo_id = ?').bind(a.id),
    ...tipos.map((t) => db.prepare('INSERT INTO activo_habilitaciones (activo_id, tipo) VALUES (?, ?)').bind(a.id, t)),
    ...[...new Map(personas.map((p) => [p.id, p])).values()].map((p) =>
      db
        .prepare('INSERT INTO habilitaciones_maquina (usuario_id, activo_id, caduca) VALUES (?, ?, ?)')
        .bind(p.id, a.id, p.caduca),
    ),
  ]);
  return reply<'putActivosByIdHabilitaciones'>(c, { ok: true });
});

const nombrePersona = async (db: D1Database, id: number | null) =>
  id === null ? null : await db.prepare('SELECT nombre FROM usuarios WHERE id = ?').bind(id).first<string>('nombre');

const CAMPOS_CONSERVADOS = [
  'responsable_id',
  'operativo_id',
  'titularidad',
  'fecha_compra',
  'vendedor_id',
  'coste_compra',
  'serie_motivo',
  'titularidad_hasta',
  'titularidad_notas',
] as const;

async function comprobar(
  db: D1Database,
  f: ReturnType<typeof camposActivo>,
  u: SessionUser,
  actual?: Activo,
): Promise<void> {
  const id = actual?.id ?? 0;
  const modelo = await modeloDe(db, f.modelo_id, actual?.modelo_id);
  if (modelo) {
    // El fabricante y el nombre del modelo son los de su ficha; la clase, si no se dice otra.
    f.fabricante = modelo.fabricante;
    f.modelo = modelo.nombre;
    f.clase_id ??= modelo.clase_id;
  }
  await codigoLibre(db, f.codigo, id);
  await claseExiste(db, f.clase_id, actual !== undefined && actual.clase_id === null);
  await ubicacionExiste(db, f.ubicacion_id, u);
  await comprobarProveedor(db, f.proveedor_id);
  await comprobarPadreActivo(db, id, f.padre_id, u);
  await centroCosteExiste(db, f.centro_coste, actual?.centro_coste);
  // Quien ya la llevaba puede haberse ido: solo se mira a quien se pone ahora.
  if (f.responsable_id !== actual?.responsable_id) await comprobarPersona(db, f.responsable_id, orgDe(u));
  if (f.operativo_id !== actual?.operativo_id) await comprobarPersona(db, f.operativo_id, orgDe(u));
  await comprobarProveedor(db, f.vendedor_id);
  const igual = actual && (['numero_serie', 'fabricante', 'serie_motivo'] as const).every((k) => f[k] === actual[k]);
  if (!igual) await serieRepetida(db, f, id, u);
}

activos.post('/', async (c) => {
  requirePermiso(c, 'activos.editar');
  const db = c.env.DB;
  const u = c.get('user');
  const b = await readOpBody<'postActivos'>(c);
  const borrador = optionalId(b.borrador_id, 'Ficha a medias');
  const antes = borrador === null ? null : await datosDeBorrador(db, orgDe(u), borrador);
  const l = await limites(db, u, 'activos');
  const cod = await codigoDeAlta(db, orgDe(u), 'activo', b.codigo);
  let f = comprobarEscritura('activos', camposActivo({ ...b, codigo: cod.provisional }), antes, l);
  if (borrador !== null && f.ubicacion_id === null && f.responsable_id === null)
    fail(400, 'Di dónde está o quién la mantiene');
  await comprobar(db, f, u);
  await comprobarCuotaAlta(db, orgDe(u), 'maquinas', nowStamp().slice(0, 10));
  f = await cod.dar(f);
  const [alta] = await db.batch<{ id: number }>([
    db
      .prepare(
        `INSERT INTO activos (${COLUMNAS_ACTIVO.join(', ')}, organizacion_id)
         VALUES (${COLUMNAS_ACTIVO.map(() => '?').join(', ')}, ?) RETURNING id`,
      )
      .bind(...COLUMNAS_ACTIVO.map((k) => f[k]), orgDe(u)),
    ...(borrador === null ? [] : [db.prepare('DELETE FROM activo_borradores WHERE id = ?').bind(borrador)]),
  ]);
  const fila = alta!.results[0];
  await sentenciaEvento(c, fila!.id, {
    tipo: 'alta',
    fecha: nowStamp().slice(0, 10),
    antes: '',
    despues: (await nombresDe(c.env.DB, f.ubicacion_id, null)).ubicacion,
    motivo: '',
  }).run();
  if (f.modelo_id !== null) await copiarModelo(c.env.DB, fila!.id, c.get('user'));
  return reply<'postActivos'>(c, { id: fila!.id }, 201);
});

/** Pone los repuestos y los planes del modelo que la máquina todavía no tiene. No cambia los que ya están. */
activos.post('/:id/modelo', async (c) => {
  requirePermiso(c, 'activos.editar');
  const a = await buscarActivo(c.env.DB, param(c), c.get('user'));
  if (a.modelo_id === null) fail(409, 'Esta máquina no tiene modelo: elígelo antes en su ficha');
  return reply<'postActivosByIdModelo'>(c, await copiarModelo(c.env.DB, a.id, c.get('user')));
});

/**
 * Cambia la ficha. Lo que importa para su vida (sitio, código, conjunto, criticidad, estado) queda en su historial, y el
 * código de antes sigue llevando a ella. Con `version`, no se guarda encima del cambio de otra persona.
 */
activos.put('/:id', async (c) => {
  requirePermiso(c, 'activos.editar');
  const db = c.env.DB;
  const b = await readOpBody<'putActivosById'>(c);
  const a = await buscarActivo(db, param(c), c.get('user'));
  if (b.version !== undefined && b.version !== a.version)
    fail(409, 'Otra persona ha cambiado esta ficha mientras la editabas: ábrela otra vez para ver sus cambios');
  const l = await limites(db, c.get('user'), 'activos');
  // Un programa de antes no manda estos datos: se quedan como estaban, no se borran.
  const [visto] = ocultar('activos', [a], l);
  const nuevos = Object.fromEntries(CAMPOS_CONSERVADOS.map((k) => [k, visto![k]]));
  const f = comprobarEscritura(
    'activos',
    camposActivo({ ...nuevos, ...b, estado: b.estado ?? a.estado, criticidad: b.criticidad ?? a.criticidad }),
    a,
    l,
  );
  if (a.criticidad_nivel !== null && f.criticidad !== a.criticidad)
    fail(409, 'Su criticidad sale de una evaluación: para cambiarla, evalúala otra vez');
  await comprobar(db, f, c.get('user'), a);
  const nombres = await nombresDe(db, f.ubicacion_id, f.padre_id);
  const eventos = cambiosDeFicha(
    { ...a, conjunto: a.padre_codigo ?? '' },
    { ...f, ubicacion: nombres.ubicacion, conjunto: nombres.conjunto },
  );
  const motivo = motivoDeCambio(eventos, b.motivo);
  const hoy = nowStamp().slice(0, 10);
  const fecha = fechaEfectiva(b.fecha_cambio, hoy);
  const otroCodigo = eventos.some((e) => e.tipo === 'codigo');
  // Lo de antes y lo de después de cada campo (ubicación y conjunto, por su nombre).
  const cambios = diferencias(
    { ...a, ubicacion: a.ubicacion ?? null, conjunto: a.padre_codigo ?? null },
    {
      ...f,
      ubicacion: nombres.ubicacion || null,
      conjunto: nombres.conjunto || null,
      responsable: await nombrePersona(db, f.responsable_id),
      operativo: await nombrePersona(db, f.operativo_id),
    },
    CAMPOS_HISTORIAL_ACTIVO,
  );
  await db.batch([
    exigir(db, '(SELECT version FROM activos WHERE id = ?) = ?', a.id, a.version),
    db
      .prepare(
        `UPDATE activos SET ${COLUMNAS_ACTIVO.map((k) => `${k} = ?`).join(', ')}, version = version + 1 WHERE id = ?`,
      )
      .bind(...COLUMNAS_ACTIVO.map((k) => f[k]), a.id),
    ...(otroCodigo
      ? [
          db.prepare('DELETE FROM activo_alias WHERE codigo = ? AND activo_id = ?').bind(f.codigo, a.id),
          db.prepare('INSERT INTO activo_alias (codigo, activo_id, hasta) VALUES (?, ?, ?)').bind(a.codigo, a.id, hoy),
        ]
      : []),
    ...eventos.map((e) => sentenciaEvento(c, a.id, { ...e, fecha, motivo })),
    ...(eventos.length || cambios.length
      ? [
          auditar(c, {
            accion: 'activo.cambio',
            objeto: `activo:${a.id}`,
            detalle: eventos.map((e) => `${e.tipo}: ${e.antes || '—'} → ${e.despues || '—'}`).join('. '),
            motivo,
            cambios,
          }),
        ]
      : []),
  ]);
  return reply<'putActivosById'>(c, { ok: true });
});

/** Los campos de la ficha de una máquina que se apuntan en el historial, con su nombre. */
const CAMPOS_HISTORIAL_ACTIVO: Record<string, string> = {
  codigo: 'Código',
  nombre: 'Nombre',
  fabricante: 'Fabricante',
  modelo: 'Modelo',
  anio: 'Año',
  ubicacion: 'Ubicación',
  conjunto: 'Conjunto',
  criticidad: 'Criticidad',
  estado: 'Estado',
  notas: 'Notas',
  numero_serie: 'Número de serie',
  fecha_puesta_servicio: 'Puesta en servicio',
  garantia_hasta: 'Garantía hasta',
  valor_reposicion: 'Valor de reposición',
  ciclo_ideal_s: 'Ciclo ideal (s)',
  centro_coste: 'Centro de coste',
  responsable: 'Quién la mantiene',
  operativo: 'Quién responde de su uso',
  titularidad: 'De quién es',
  titularidad_hasta: 'Hasta cuándo',
  titularidad_notas: 'Quién la tiene que mantener',
  fecha_compra: 'Fecha de compra',
  coste_compra: 'Lo que costó',
  serie_motivo: 'Por qué tiene el mismo número de serie que otra',
};
