import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { oneOf, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import {
  type Campo,
  DEL_MODELO,
  leerCampos,
  leerValor,
  mismoDato,
  PLANTILLA_INICIAL,
  type TipoCampo,
} from '../domain/tecnica.ts';
import { buscarActivo } from './d1-repo.ts';

async function plantillaDe(
  db: D1Database,
  org: number,
  clase: number | null,
): Promise<{ version: number; campos: Campo[] }> {
  const p = await db
    .prepare(
      'SELECT version, campos FROM plantillas_tecnicas WHERE organizacion_id = ? AND clase_id = ? ORDER BY version DESC LIMIT 1',
    )
    .bind(org, clase)
    .first<{ version: number; campos: string }>();
  return p
    ? { version: p.version, campos: JSON.parse(p.campos) as Campo[] }
    : { version: 0, campos: PLANTILLA_INICIAL };
}

/** Qué datos técnicos se piden a cada clase de máquina. Se monta en /api/plantillas-tecnicas. */
export const plantillasTecnicas = new Hono<AppEnv>();
plantillasTecnicas.use('*', conPermiso('activos.ver'));

const puedeCambiar = (c: Context<AppEnv>) => c.get('user').administra.includes(orgDe(c.get('user')));

async function claseDe(c: Context<AppEnv>): Promise<{ id: number; nombre: string }> {
  return (
    (await c.env.DB.prepare('SELECT id, nombre FROM tax_clases WHERE id = ?')
      .bind(param(c, 'clase'))
      .first<{ id: number; nombre: string }>()) ?? fail(404, 'Esa clase no existe')
  );
}

plantillasTecnicas.get('/:clase', async (c) => {
  const clase = await claseDe(c);
  return reply<'getPlantillasTecnicasByClase'>(c, {
    ...(await plantillaDe(c.env.DB, orgDe(c.get('user')), clase.id)),
    puede_cambiar: puedeCambiar(c),
  });
});

/** Los datos que dejarían de pedirse así y en cuántas máquinas están puestos. */
async function impacto(db: D1Database, org: number, clase: number, antes: Campo[], despues: Campo[]) {
  const { results } = await db
    .prepare(
      `SELECT x.clave, x.tipo, x.unidad, COUNT(*) AS maquinas FROM activo_atributos x JOIN activos a ON a.id = x.activo_id
       WHERE a.organizacion_id = ? AND a.clase_id = ? AND x.estado = 'valor' GROUP BY x.clave, x.tipo, x.unidad`,
    )
    .bind(org, clase)
    .all<{ clave: string; tipo: TipoCampo; unidad: string; maquinas: number }>();
  return antes
    .filter((x) => !despues.some((y) => mismoDato(x, y)))
    .map((x) => ({
      nombre: x.nombre,
      cambia: despues.some((y) => y.clave === x.clave),
      maquinas: results.find((r) => mismoDato(r, x))?.maquinas ?? 0,
    }));
}

plantillasTecnicas.post('/:clase/impacto', async (c) => {
  if (!puedeCambiar(c)) fail(403, 'Los datos que se piden los cambia quien administra la organización');
  const clase = await claseDe(c);
  const org = orgDe(c.get('user'));
  const campos = leerCampos((await readOpBody<'postPlantillasTecnicasByClaseImpacto'>(c)).campos);
  const { campos: antes } = await plantillaDe(c.env.DB, org, clase.id);
  return reply<'postPlantillasTecnicasByClaseImpacto'>(c, await impacto(c.env.DB, org, clase.id, antes, campos));
});

/** Guarda otra versión. Los valores ya puestos no se borran ni se convierten. */
plantillasTecnicas.put('/:clase', async (c) => {
  if (!puedeCambiar(c)) fail(403, 'Los datos que se piden los cambia quien administra la organización');
  const db = c.env.DB;
  const clase = await claseDe(c);
  const org = orgDe(c.get('user'));
  const b = await readOpBody<'putPlantillasTecnicasByClase'>(c);
  const campos = leerCampos(b.campos);
  const motivo = text(b.motivo, 'el motivo', 300);
  const { version } = await plantillaDe(db, org, clase.id);
  if (b.version !== version) fail(409, 'Otra persona ha cambiado esta lista: ábrela otra vez');
  await db.batch([
    exigir(
      db,
      '(SELECT COALESCE(MAX(version), 0) FROM plantillas_tecnicas WHERE organizacion_id = ? AND clase_id = ?) = ?',
      ...[org, clase.id, version],
    ),
    db
      .prepare(
        'INSERT INTO plantillas_tecnicas (organizacion_id, clase_id, version, campos, motivo, usuario_id) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .bind(org, clase.id, version + 1, JSON.stringify(campos), motivo, c.get('user').id),
    auditar(c, {
      accion: 'activo.plantilla',
      objeto: `clase:${clase.id}`,
      detalle: `${clase.nombre}: versión ${version + 1}, ${campos.length} datos`,
      motivo,
    }),
  ]);
  return reply<'putPlantillasTecnicasByClase'>(c, { ok: true });
});

/** Los datos técnicos de cada máquina. Se monta en /api/activos. */
export const tecnica = new Hono<AppEnv>();
tecnica.use('*', conPermiso('activos.ver'));

interface Atributo {
  clave: string;
  tipo: TipoCampo;
  unidad: string;
  nombre: string;
  estado: 'valor' | 'desconocido' | 'no_aplica';
  valor: string | null;
}
const atributosDe = async (db: D1Database, id: number): Promise<Atributo[]> =>
  (
    await db
      .prepare('SELECT clave, tipo, unidad, nombre, estado, valor FROM activo_atributos WHERE activo_id = ?')
      .bind(id)
      .all<Atributo>()
  ).results;

tecnica.get('/:id/tecnica', async (c) => {
  const db = c.env.DB;
  const a = await buscarActivo(db, param(c), c.get('user'));
  const [p, puestos, modelo] = await Promise.all([
    plantillaDe(db, orgDe(c.get('user')), a.clase_id),
    atributosDe(db, a.id),
    a.modelo_id === null
      ? null
      : db
          .prepare(
            'SELECT potencia_kw, tension_v, presion_bar, velocidad_max_rpm, masa_kg FROM modelos_maquina WHERE id = ?',
          )
          .bind(a.modelo_id)
          .first<Record<string, number | null>>(),
  ]);
  return reply<'getActivosByIdTecnica'>(c, {
    version: p.version,
    campos: p.campos.map((x) => {
      const suyo = puestos.find((v) => mismoDato(v, x));
      const m = DEL_MODELO[x.clave];
      const delModelo = m && x.tipo === 'numero' && m.unidad === x.unidad ? modelo?.[m.columna] : null;
      return {
        ...x,
        estado: suyo?.estado ?? 'pendiente',
        valor: suyo?.valor ?? null,
        del_modelo: delModelo == null ? null : String(delModelo),
      };
    }),
    anteriores: puestos
      .filter((v) => v.valor !== null && !p.campos.some((x) => mismoDato(x, v)))
      .map(({ nombre, tipo, unidad, valor }) => ({ nombre, tipo, unidad, valor: valor! })),
  });
});

tecnica.put('/:id/tecnica', async (c) => {
  requirePermiso(c, 'activos.editar');
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const a = await buscarActivo(db, param(c), c.get('user'));
  const b = await readOpBody<'putActivosByIdTecnica'>(c);
  if (b.version_ficha !== a.version) fail(409, 'Otra persona ha cambiado esta máquina: ábrela otra vez');
  const p = await plantillaDe(db, org, a.clase_id);
  if (b.version !== p.version) fail(409, 'Han cambiado los datos que se piden: ábrelo otra vez');
  if (!Array.isArray(b.valores)) return fail(400, 'Faltan los datos');
  const puestos = await atributosDe(db, a.id);
  const cambios: D1PreparedStatement[] = [];
  const nombres: string[] = [];
  for (const v of b.valores) {
    const x = p.campos.find((y) => y.clave === v?.clave) ?? fail(400, 'Ese dato no se pide a esta clase de máquina');
    const estado = oneOf(v.estado, ['valor', 'desconocido', 'no_aplica', 'pendiente'] as const, x.nombre);
    const antes = puestos.find((y) => mismoDato(y, x));
    // Lo que no cambia no se vuelve a comprobar: la plantilla puede ser ahora más estricta.
    if (estado === (antes?.estado ?? 'pendiente') && (estado !== 'valor' || v.valor === antes?.valor)) continue;
    nombres.push(x.nombre);
    const clave = [a.id, x.clave, x.tipo, x.unidad] as const;
    cambios.push(
      estado === 'pendiente'
        ? db
            .prepare('DELETE FROM activo_atributos WHERE activo_id = ? AND clave = ? AND tipo = ? AND unidad = ?')
            .bind(...clave)
        : db
            .prepare(
              `INSERT OR REPLACE INTO activo_atributos (activo_id, clave, tipo, unidad, nombre, estado, valor, usuario_id)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .bind(...clave, x.nombre, estado, estado === 'valor' ? leerValor(x, v.valor) : null, c.get('user').id),
    );
  }
  if (cambios.length)
    await db.batch([
      exigir(db, '(SELECT version FROM activos WHERE id = ?) = ?', a.id, a.version),
      db.prepare('UPDATE activos SET version = version + 1 WHERE id = ?').bind(a.id),
      ...cambios,
      auditar(c, {
        accion: 'activo.tecnica',
        objeto: `activo:${a.id}`,
        detalle: `${a.codigo}: ${nombres.join(', ')}`,
      }),
    ]);
  return reply<'putActivosByIdTecnica'>(c, { ok: true });
});
