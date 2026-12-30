import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, filtroActivos, orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, oneOf, optionalId, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { activoPorCodigo, buscarActivo, claseExiste, nombresDe, ubicacionExiste } from '../../activos/infra/d1-repo.ts';
import { sentenciaEvento } from '../../activos/infra/vida.ts';
import {
  comprobarCierre,
  comprobarResolucion,
  CONDICIONES,
  recuento,
  type Resolucion,
  RESOLUCIONES,
  type Resultado,
  resultadoDe,
} from '../domain/inventario.ts';

/** Inventario físico de las máquinas. Se monta en /api/inventarios. */
export const inventarios = new Hono<AppEnv>();
inventarios.use('*', conPermiso('activos.ver'));

/** Las ubicaciones que cuelgan de una, ella incluida. */
const DENTRO = `WITH RECURSIVE dentro (id) AS (
  SELECT ? UNION SELECT u.id FROM ubicaciones u JOIN dentro ON u.padre_id = dentro.id)`;
const RUTAS = `ru (id, ruta) AS (SELECT id, nombre FROM ubicaciones WHERE padre_id IS NULL
  UNION ALL SELECT u.id, ru.ruta || ' › ' || u.nombre FROM ubicaciones u JOIN ru ON u.padre_id = ru.id)`;

interface Inventario {
  id: number;
  nombre: string;
  alcance: string;
  ubicacion_id: number | null;
  estado: 'abierto' | 'cerrado';
  justificacion: string;
  creado: string;
  creado_por: string | null;
  cerrado: string | null;
  cerrado_por: string | null;
}
const COLUMNAS = `i.id, i.nombre, i.alcance, i.ubicacion_id, i.estado, i.justificacion, i.creado, p.nombre AS creado_por,
  i.cerrado, q.nombre AS cerrado_por`;
const DESDE = `inventarios i LEFT JOIN usuarios p ON p.id = i.creado_por LEFT JOIN usuarios q ON q.id = i.cerrado_por`;

interface Linea {
  id: number;
  inventario_id: number;
  activo_id: number;
  codigo: string;
  nombre: string;
  de_baja: 0 | 1;
  prevista: 0 | 1;
  esperada: string;
  resultado: Resultado | null;
  vista_id: number | null;
  vista: string;
  condicion: (typeof CONDICIONES)[number];
  nota: string;
  comprobada_por: string | null;
  comprobada: string | null;
  resolucion: Resolucion | null;
  resolucion_nota: string;
  resuelta_por: string | null;
}

async function lineasDe(c: Context<AppEnv>, donde: string, valor: number, todas = false): Promise<Linea[]> {
  const u = c.get('user');
  const { results } = await c.env.DB.prepare(
    `SELECT l.id, l.inventario_id, l.activo_id, a.codigo, a.nombre, a.estado = 'baja' AS de_baja, l.prevista, l.esperada,
       l.resultado, l.vista_id, l.vista, l.condicion, l.nota, p.nombre AS comprobada_por, l.comprobada, l.resolucion,
       l.resolucion_nota, q.nombre AS resuelta_por
     FROM inventario_lineas l JOIN inventarios i ON i.id = l.inventario_id JOIN activos a ON a.id = l.activo_id
     LEFT JOIN usuarios p ON p.id = l.comprobada_por LEFT JOIN usuarios q ON q.id = l.resuelta_por
     WHERE i.organizacion_id = ${orgDe(u)} AND ${todas ? '1 = 1' : filtroActivos(u)} AND ${donde} = ?
     ORDER BY l.esperada, a.codigo`,
  )
    .bind(valor)
    .all<Linea>();
  return results;
}

async function buscar(c: Context<AppEnv>, abierto = false): Promise<Inventario> {
  const i =
    (await c.env.DB.prepare(`SELECT ${COLUMNAS} FROM ${DESDE} WHERE i.id = ? AND i.organizacion_id = ?`)
      .bind(param(c), orgDe(c.get('user')))
      .first<Inventario>()) ?? fail(404, 'Ese inventario no existe');
  if (abierto && i.estado !== 'abierto') fail(409, 'Este inventario está cerrado');
  return i;
}
const sigueAbierto = (db: D1Database, id: number) =>
  exigir(db, "(SELECT estado FROM inventarios WHERE id = ?) = 'abierto'", id);

inventarios.get('/', async (c) => {
  const org = orgDe(c.get('user'));
  const { results } = await c.env.DB.prepare(
    `SELECT ${COLUMNAS} FROM ${DESDE} WHERE i.organizacion_id = ? ORDER BY i.id DESC LIMIT 100`,
  )
    .bind(org)
    .all<Inventario>();
  const lineas = await lineasDe(c, 'i.organizacion_id', org);
  return reply<'getInventarios'>(
    c,
    results.map((i) => ({ ...i, recuento: recuento(lineas.filter((l) => l.inventario_id === i.id)) })),
  );
});

inventarios.get('/:id', async (c) => {
  const i = await buscar(c);
  const lineas = await lineasDe(c, 'i.id', i.id);
  return reply<'getInventariosById'>(c, {
    ...i,
    recuento: recuento(lineas),
    lineas: lineas.map(
      ({ inventario_id: _, ...l }) => (void _, { ...l, de_baja: !!l.de_baja, prevista: !!l.prevista }),
    ),
  });
});

/** Empezar: guarda qué máquinas en uso debería haber y dónde. */
inventarios.post('/', async (c) => {
  requirePermiso(c, 'activos.editar');
  const db = c.env.DB;
  const u = c.get('user');
  const b = await readOpBody<'postInventarios'>(c);
  const nombre = text(b.nombre, 'el nombre', 100);
  const ubicacion = optionalId(b.ubicacion_id, 'Ubicación');
  const clase = optionalId(b.clase_id, 'Clase');
  await ubicacionExiste(db, ubicacion, u);
  if (clase !== null) await claseExiste(db, clase);
  const nombreClase = clase
    ? (await db.prepare('SELECT nombre FROM tax_clases WHERE id = ?').bind(clase).first<{ nombre: string }>())!.nombre
    : '';
  const sitio = (await nombresDe(db, ubicacion, null)).ubicacion;
  const alcance = [sitio, nombreClase].filter(Boolean).join(' · ') || 'Todas las máquinas';
  const previstas = `FROM activos a WHERE a.estado <> 'baja' AND ${filtroActivos(u)}
    ${ubicacion ? 'AND a.ubicacion_id IN (SELECT id FROM dentro)' : ''} ${clase ? `AND a.clase_id = ${clase}` : ''}`;
  const n = await db.prepare(`${DENTRO} SELECT COUNT(*) AS n ${previstas}`).bind(ubicacion).first<{ n: number }>();
  if (!n!.n) fail(409, 'Ahí no hay ninguna máquina en uso');
  const [alta] = await db.batch<{ id: number }>([
    db
      .prepare(
        `INSERT INTO inventarios (organizacion_id, nombre, ubicacion_id, clase_id, alcance, creado_por)
         VALUES (?, ?, ?, ?, ?, ?) RETURNING id`,
      )
      .bind(orgDe(u), nombre, ubicacion, clase, alcance, u.id),
    db
      .prepare(
        `${DENTRO}, ${RUTAS} INSERT INTO inventario_lineas (inventario_id, activo_id, prevista, esperada_id, esperada)
         SELECT (SELECT MAX(id) FROM inventarios), a.id, 1, a.ubicacion_id,
           COALESCE((SELECT ruta FROM ru WHERE ru.id = a.ubicacion_id), '') ${previstas}`,
      )
      .bind(ubicacion),
    auditar(c, { accion: 'inventario.inicio', detalle: `${nombre}: ${alcance}` }),
  ]);
  return reply<'postInventarios'>(c, { id: alta!.results[0]!.id }, 201);
});

function descodificar(v: string): string {
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
}

/** Apuntar que se ha visto una máquina (por su código o su etiqueta) o que no está. Repetirlo corrige lo de antes. */
inventarios.post('/:id/comprobar', async (c) => {
  if (!tiene(c.get('user'), 'activos.editar')) requirePermiso(c, 'ordenes.ejecutar');
  const db = c.env.DB;
  const u = c.get('user');
  const i = await buscar(c, true);
  const b = await readOpBody<'postInventariosByIdComprobar'>(c);
  // El lector de etiquetas da la dirección entera: el código es lo último.
  const ultimo = text(b.codigo, 'el código', 300).split('/').at(-1)!;
  const codigo = /%[0-9a-f]{2}/i.test(ultimo) ? descodificar(ultimo) : ultimo;
  const a = await activoPorCodigo(db, codigo, u);
  const linea = await db
    .prepare('SELECT id, prevista, esperada_id FROM inventario_lineas WHERE inventario_id = ? AND activo_id = ?')
    .bind(i.id, a.id)
    .first<{ id: number; prevista: number; esperada_id: number | null }>();
  const noEsta = b.no_esta === true;
  if (noEsta && !linea?.prevista) fail(400, 'Esa máquina no estaba en este inventario');
  const esperada = linea ? linea.esperada_id : a.ubicacion_id;
  const dicha = optionalId(b.ubicacion_id, 'Dónde está');
  await ubicacionExiste(db, dicha, u);
  const vista = noEsta ? null : (dicha ?? (linea?.prevista ? esperada : (i.ubicacion_id ?? esperada)));
  const resultado = resultadoDe(noEsta, esperada, vista);
  const ruta = vista === null ? '' : (await nombresDe(db, vista, null)).ubicacion;
  await db.batch([
    sigueAbierto(db, i.id),
    db
      .prepare(
        `INSERT INTO inventario_lineas (inventario_id, activo_id, prevista, esperada_id, esperada, resultado, vista_id, vista,
           condicion, nota, comprobada_por, comprobada) VALUES (?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (inventario_id, activo_id) DO UPDATE SET resultado = excluded.resultado, vista_id = excluded.vista_id,
           vista = excluded.vista, condicion = excluded.condicion, nota = excluded.nota,
           comprobada_por = excluded.comprobada_por, comprobada = excluded.comprobada, resolucion = NULL,
           resolucion_nota = '', resuelta_por = NULL, resuelta = NULL`,
      )
      .bind(
        ...[i.id, a.id, a.ubicacion_id, a.ubicacion, resultado, vista, ruta],
        oneOf(b.condicion ?? '', CONDICIONES, 'Cómo está'),
        optionalText(b.nota, 300),
        u.id,
        nowStamp(),
      ),
  ]);
  return reply<'postInventariosByIdComprobar'>(c, {
    codigo: a.codigo,
    nombre: a.nombre,
    resultado,
    prevista: linea?.prevista === 1,
    de_baja: a.estado === 'baja',
  });
});

/** Decidir qué se hace con lo que no cuadra. Solo el traslado cambia la máquina; la baja se propone y se da en su ficha. */
inventarios.post('/:id/lineas/:linea/resolver', async (c) => {
  requirePermiso(c, 'activos.editar');
  const db = c.env.DB;
  const i = await buscar(c, true);
  const l = (await lineasDe(c, 'l.id', param(c, 'linea'))).find((x) => x.inventario_id === i.id);
  if (!l) return fail(404, 'Esa máquina no está en este inventario');
  const b = await readOpBody<'postInventariosByIdLineasByLineaResolver'>(c);
  const que = oneOf(b.que, RESOLUCIONES, 'Qué se hace');
  const nota = optionalText(b.nota, 300);
  comprobarResolucion(l, que, nota);
  if (l.resolucion === 'traslado') fail(409, 'Ya se ha trasladado: compruébala otra vez si no está bien');
  const a = await buscarActivo(db, l.activo_id, c.get('user'));
  if (que === 'traslado' && a.estado === 'baja') fail(409, 'Está de baja: vuelve a ponerla en uso desde su ficha');
  await db.batch([
    sigueAbierto(db, i.id),
    exigir(db, '(SELECT comprobada FROM inventario_lineas WHERE id = ?) = ?', l.id, l.comprobada),
    ...(que === 'traslado' && a.ubicacion_id !== l.vista_id
      ? [
          exigir(db, '(SELECT version FROM activos WHERE id = ?) = ?', a.id, a.version),
          db.prepare('UPDATE activos SET ubicacion_id = ?, version = version + 1 WHERE id = ?').bind(l.vista_id, a.id),
          sentenciaEvento(c, a.id, {
            tipo: 'traslado',
            fecha: nowStamp().slice(0, 10),
            antes: a.ubicacion,
            despues: l.vista,
            motivo: `Inventario «${i.nombre}»${nota ? `: ${nota}` : ''}`.slice(0, 300),
          }),
        ]
      : []),
    db
      .prepare(
        'UPDATE inventario_lineas SET resolucion = ?, resolucion_nota = ?, resuelta_por = ?, resuelta = ? WHERE id = ?',
      )
      .bind(que, nota, c.get('user').id, nowStamp(), l.id),
    auditar(c, {
      accion: 'inventario.resolucion',
      objeto: `activo:${a.id}`,
      detalle: `${i.nombre}, ${a.codigo}: ${que}`,
      motivo: nota,
    }),
  ]);
  return reply<'postInventariosByIdLineasByLineaResolver'>(c, { ok: true });
});

inventarios.post('/:id/cerrar', async (c) => {
  requirePermiso(c, 'activos.editar');
  const db = c.env.DB;
  const i = await buscar(c, true);
  const justificacion = optionalText((await readOpBody<'postInventariosByIdCerrar'>(c)).justificacion, 500);
  const lineas = await lineasDe(c, 'i.id', i.id, true);
  comprobarCierre(lineas, justificacion);
  await db.batch([
    sigueAbierto(db, i.id),
    exigir(
      db,
      `(SELECT COUNT(*) FROM inventario_lineas WHERE inventario_id = ? AND resolucion IS NULL
         AND (resultado <> 'localizada' OR (resultado IS NOT NULL AND prevista = 0))) = 0`,
      i.id,
    ),
    db
      .prepare(
        "UPDATE inventarios SET estado = 'cerrado', cerrado = ?, cerrado_por = ?, justificacion = ? WHERE id = ?",
      )
      .bind(nowStamp(), c.get('user').id, justificacion, i.id),
    auditar(c, {
      accion: 'inventario.cierre',
      objeto: `inventario:${i.id}`,
      detalle: `${i.nombre}. Sin mirar: ${recuento(lineas).pendientes}`,
      motivo: justificacion,
    }),
  ]);
  return reply<'postInventariosByIdCerrar'>(c, { ok: true });
});

inventarios.post('/:id/reabrir', async (c) => {
  requirePermiso(c, 'activos.editar');
  const db = c.env.DB;
  const i = await buscar(c);
  if (i.estado !== 'cerrado') fail(409, 'Este inventario ya está abierto');
  const motivo = text((await readOpBody<'postInventariosByIdReabrir'>(c)).motivo, 'el motivo', 300);
  await db.batch([
    exigir(db, "(SELECT estado FROM inventarios WHERE id = ?) = 'cerrado'", i.id),
    db.prepare("UPDATE inventarios SET estado = 'abierto', cerrado = NULL, cerrado_por = NULL WHERE id = ?").bind(i.id),
    auditar(c, { accion: 'inventario.reapertura', objeto: `inventario:${i.id}`, detalle: i.nombre, motivo }),
  ]);
  return reply<'postInventariosByIdReabrir'>(c, { ok: true });
});
