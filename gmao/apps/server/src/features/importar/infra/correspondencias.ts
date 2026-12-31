import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, oneOf, optionalText, param, text } from '../../../shared/http.ts';
import { type Correspondencia, leerCorrespondencia, type TipoCarga } from '../domain/correspondencia.ts';

/**
 * Las correspondencias de la organización para migrar desde otro programa (ADR 0200). Las de máquinas las gestiona
 * quien edita máquinas; las de repuestos, quien gestiona el almacén. Se montan en /api/importar/correspondencias.
 */
export const correspondencias = new Hono<AppEnv>();

const TIPOS = ['activos', 'repuestos'] as const;
const PERMISO = { activos: 'activos.editar', repuestos: 'almacen.gestionar' } as const;

type Fila = {
  id: number;
  tipo: TipoCarga;
  nombre: string;
  origen: string;
  columnas: string;
  valores: string;
  fijos: string;
  version: number;
  creada: string;
  cambiada: string | null;
  cambiada_por: string | null;
  usada: number;
};
type Salida = OpResponse<'getImportarCorrespondencias'>[number];

const salida = (f: Fila): Salida => ({
  ...f,
  columnas: JSON.parse(f.columnas) as Salida['columnas'],
  valores: JSON.parse(f.valores) as Salida['valores'],
  fijos: JSON.parse(f.fijos) as Salida['fijos'],
});

const SELECT = `SELECT k.id, k.tipo, k.nombre, k.origen, k.columnas, k.valores, k.fijos, k.version, k.creada, k.cambiada,
       p.nombre AS cambiada_por, (SELECT COUNT(*) FROM importaciones i WHERE i.correspondencia_id = k.id) AS usada
  FROM correspondencias_importacion k LEFT JOIN usuarios p ON p.id = COALESCE(k.cambiada_por, k.creada_por)`;

/**
 * La correspondencia que pide una carga, de la organización, sin retirar y del mismo tipo. La usan las cargas de
 * /api/importar: quien carga ya tiene el permiso de la carga, que es el mismo que el de sus correspondencias.
 */
export async function correspondenciaDe(
  c: Context<AppEnv>,
  tipo: TipoCarga,
  id: unknown,
): Promise<(Correspondencia & { id: number; nombre: string }) | null> {
  if (id === undefined || id === null) return null;
  if (typeof id !== 'number' || !Number.isInteger(id) || id < 1) fail(400, 'Correspondencia no válida');
  const f = await c.env.DB.prepare(
    `SELECT id, tipo, nombre, columnas, valores, fijos FROM correspondencias_importacion
      WHERE id = ? AND organizacion_id = ? AND retirada IS NULL`,
  )
    .bind(id, orgDe(c.get('user')))
    .first<{ id: number; tipo: TipoCarga; nombre: string; columnas: string; valores: string; fijos: string }>();
  if (!f) fail(404, 'Esa correspondencia no existe o está retirada');
  if (f.tipo !== tipo)
    fail(400, `Esa correspondencia es para cargar ${f.tipo === 'activos' ? 'máquinas' : 'repuestos'}`);
  return {
    id: f.id,
    nombre: f.nombre,
    columnas: JSON.parse(f.columnas) as Correspondencia['columnas'],
    valores: JSON.parse(f.valores) as Correspondencia['valores'],
    fijos: JSON.parse(f.fijos) as Correspondencia['fijos'],
  };
}

correspondencias.get('/', async (c) => {
  const u = c.get('user');
  const tipos = TIPOS.filter((t) => tiene(u, PERMISO[t]));
  if (!tipos.length) requirePermiso(c, 'activos.editar');
  const { results } = await c.env.DB.prepare(
    `${SELECT} WHERE k.organizacion_id = ? AND k.retirada IS NULL
        AND k.tipo IN (SELECT value FROM json_each(?)) ORDER BY k.tipo, k.nombre`,
  )
    .bind(orgDe(u), JSON.stringify(tipos))
    .all<Fila>();
  return reply<'getImportarCorrespondencias'>(c, results.map(salida));
});

correspondencias.post('/', async (c) => {
  // Quien no puede hacer ninguna carga no llega a que se mire lo que manda.
  if (!TIPOS.some((t) => tiene(c.get('user'), PERMISO[t]))) requirePermiso(c, 'activos.editar');
  const b = await readOpBody<'postImportarCorrespondencia'>(c);
  const tipo = oneOf(b.tipo, TIPOS, 'Tipo');
  requirePermiso(c, PERMISO[tipo]);
  const nombre = text(b.nombre, 'el nombre', 80);
  const origen = optionalText(b.origen, 80);
  const k = leerCorrespondencia(tipo, b);
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const repetida = await db
    .prepare(
      'SELECT 1 FROM correspondencias_importacion WHERE organizacion_id = ? AND tipo = ? AND nombre = ? AND retirada IS NULL',
    )
    .bind(org, tipo, nombre)
    .first();
  if (repetida) fail(409, `Ya hay una correspondencia «${nombre}»`);
  const r = await db
    .prepare(
      `INSERT INTO correspondencias_importacion (organizacion_id, tipo, nombre, origen, columnas, valores, fijos, creada, creada_por)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
    )
    .bind(
      org,
      tipo,
      nombre,
      origen,
      JSON.stringify(k.columnas),
      JSON.stringify(k.valores),
      JSON.stringify(k.fijos),
      nowStamp(),
      u.id,
    )
    .first<{ id: number }>();
  await auditar(c, {
    accion: 'importacion.correspondencia',
    modulo: tipo === 'activos' ? 'activos' : 'almacen',
    objeto: `correspondencia:${String(r!.id)}`,
    organizacion_id: org,
    detalle: `Nueva «${nombre}»: ${String(Object.keys(k.columnas).length)} columnas`,
  }).run();
  return reply<'postImportarCorrespondencia'>(c, { id: r!.id }, 201);
});

/** La correspondencia de la organización, para cambiarla o retirarla, con el permiso de su tipo. */
async function propia(c: Context<AppEnv>) {
  const id = param(c);
  const f = await c.env.DB.prepare(
    'SELECT id, tipo, nombre, version FROM correspondencias_importacion WHERE id = ? AND organizacion_id = ? AND retirada IS NULL',
  )
    .bind(id, orgDe(c.get('user')))
    .first<{ id: number; tipo: TipoCarga; nombre: string; version: number }>();
  if (!f) fail(404, 'Esa correspondencia no existe o está retirada');
  requirePermiso(c, PERMISO[f.tipo]);
  return f;
}

correspondencias.put('/:id', async (c) => {
  const f = await propia(c);
  const b = await readOpBody<'putImportarCorrespondencia'>(c);
  const nombre = text(b.nombre, 'el nombre', 80);
  const origen = optionalText(b.origen, 80);
  const k = leerCorrespondencia(f.tipo, b);
  const version = b.version;
  if (typeof version !== 'number' || !Number.isInteger(version)) fail(400, 'Falta la versión que se ha leído');
  const db = c.env.DB;
  const u = c.get('user');
  if (nombre !== f.nombre) {
    const repetida = await db
      .prepare(
        `SELECT 1 FROM correspondencias_importacion
          WHERE organizacion_id = ? AND tipo = ? AND nombre = ? AND retirada IS NULL AND id <> ?`,
      )
      .bind(orgDe(u), f.tipo, nombre, f.id)
      .first();
    if (repetida) fail(409, `Ya hay una correspondencia «${nombre}»`);
  }
  // Se guarda solo si nadie la ha cambiado desde que se leyó: si no, se pisaría su cambio sin saberlo.
  const r = await db
    .prepare(
      `UPDATE correspondencias_importacion
          SET nombre = ?, origen = ?, columnas = ?, valores = ?, fijos = ?, version = version + 1, cambiada = ?, cambiada_por = ?
        WHERE id = ? AND version = ?`,
    )
    .bind(
      nombre,
      origen,
      JSON.stringify(k.columnas),
      JSON.stringify(k.valores),
      JSON.stringify(k.fijos),
      nowStamp(),
      u.id,
      f.id,
      b.version,
    )
    .run();
  if (!r.meta.changes) fail(409, 'Otra persona la ha cambiado mientras la editabas: vuelve a abrirla');
  await auditar(c, {
    accion: 'importacion.correspondencia',
    modulo: f.tipo === 'activos' ? 'activos' : 'almacen',
    objeto: `correspondencia:${String(f.id)}`,
    organizacion_id: orgDe(u),
    detalle: `Cambiada «${nombre}» (versión ${String(version + 1)})`,
  }).run();
  return reply<'putImportarCorrespondencia'>(c, { version: version + 1 });
});

correspondencias.post('/:id/retirar', async (c) => {
  const f = await propia(c);
  const u = c.get('user');
  await c.env.DB.prepare('UPDATE correspondencias_importacion SET retirada = ?, cambiada_por = ? WHERE id = ?')
    .bind(nowStamp(), u.id, f.id)
    .run();
  await auditar(c, {
    accion: 'importacion.correspondencia',
    modulo: f.tipo === 'activos' ? 'activos' : 'almacen',
    objeto: `correspondencia:${String(f.id)}`,
    organizacion_id: orgDe(u),
    detalle: `Retirada «${f.nombre}»`,
  }).run();
  return reply<'postImportarCorrespondenciaRetirar'>(c, { ok: true });
});
