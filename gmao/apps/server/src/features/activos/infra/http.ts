import { Hono } from 'hono';
import { comprobarCuotaAlta } from '../../derechos/infra/repo.ts';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { isoDate, nowStamp, optionalDate, optionalId, optionalText, param } from '../../../shared/http.ts';
import { episDeLista } from '../../maestros/infra/http.ts';
import { comprobarProveedor } from '../../proveedores/infra/http.ts';
import { copiarModelo, modeloDe } from '../../modelos/infra/copiar.ts';
import { camposActivo, COLUMNAS_ACTIVO, horasDesdeContador, horasDeUso } from '../domain/reglas.ts';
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
  ubicacionExiste,
} from './d1-repo.ts';

/** Máquinas e instalaciones, y el registro de su uso. Se monta en /api/activos. */
export const activos = new Hono<AppEnv>();
activos.use('*', conPermiso('activos.ver'));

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
}

activos.post('/', async (c) => {
  requirePermiso(c, 'activos.editar');
  const f = comprobarEscritura(
    'activos',
    camposActivo(await readOpBody<'postActivos'>(c)),
    null,
    await limites(c.env.DB, c.get('user'), 'activos'),
  );
  await comprobar(c.env.DB, f, c.get('user'));
  await comprobarCuotaAlta(c.env.DB, orgDe(c.get('user')), 'maquinas', nowStamp().slice(0, 10));
  const fila = await c.env.DB.prepare(
    `INSERT INTO activos (${COLUMNAS_ACTIVO.join(', ')}, organizacion_id)
     VALUES (${COLUMNAS_ACTIVO.map(() => '?').join(', ')}, ?) RETURNING id`,
  )
    .bind(...COLUMNAS_ACTIVO.map((k) => f[k]), orgDe(c.get('user')))
    .first<{ id: number }>();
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

activos.put('/:id', async (c) => {
  requirePermiso(c, 'activos.editar');
  const id = param(c);
  const actual = await buscarActivo(c.env.DB, id, c.get('user'));
  const f = comprobarEscritura(
    'activos',
    camposActivo(await readOpBody<'putActivosById'>(c)),
    actual,
    await limites(c.env.DB, c.get('user'), 'activos'),
  );
  await comprobar(c.env.DB, f, c.get('user'), actual);
  const r = await c.env.DB.prepare(
    `UPDATE activos SET ${COLUMNAS_ACTIVO.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`,
  )
    .bind(...COLUMNAS_ACTIVO.map((k) => f[k]), id)
    .run();
  if (!r.meta.changes) fail(404, 'Ese activo no existe');
  return reply<'putActivosById'>(c, { ok: true });
});

/** Apunta horas de funcionamiento (y la práctica o el trabajo hecho). Suma al contador de horas del activo. */
activos.post('/:id/uso', async (c) => {
  requirePermiso(c, 'uso.registrar');
  const id = param(c);
  const activo = await buscarActivo(c.env.DB, id, c.get('user'));
  const b = await readOpBody<'postActivosByIdUso'>(c);
  // O las horas de esta sesión, o lo que marca el contador de horas de la máquina.
  const horas =
    b.lectura_contador !== undefined && b.lectura_contador !== null
      ? horasDesdeContador(b.lectura_contador, activo.horas_uso)
      : horasDeUso(b.horas);
  const fecha =
    b.fecha === undefined ? new Date().toISOString().slice(0, 10) : (isoDate(b.fecha) ?? fail(400, 'Fecha no válida'));
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO usos (activo_id, usuario_id, fecha, horas, trabajo) VALUES (?, ?, ?, ?, ?)').bind(
      id,
      c.get('user').id,
      fecha,
      horas,
      optionalText(b.trabajo, 200),
    ),
    c.env.DB.prepare('UPDATE activos SET horas_uso = horas_uso + ? WHERE id = ?').bind(horas, id),
  ]);
  return reply<'postActivosByIdUso'>(c, { ok: true }, 201);
});
