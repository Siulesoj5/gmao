import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { flag, nowStamp, oneOf, optionalDate, optionalId, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';

/** Qué papeles tienen que tener en regla los proveedores y su gente para venir. Se monta en /api/papeles. */
export const papeles = new Hono<AppEnv>();
papeles.use('*', conPermiso('proveedores.ver'));

type Tipo = OpResponse<'getPapeles'>['tipos'][number];
type De = OpResponse<'getPapelesDeById'>;
const hoy = () => nowStamp().slice(0, 10);

/** Que un papel valga un día. `y` es proveedor_papeles. */
const vale = (dia: string) => `y.estado = 'vale' AND (y.hasta IS NULL OR y.hasta >= ${dia})`;
/** Falta a la empresa algún papel obligatorio ese día. Los parámetros son expresiones de la consulta. */
export const faltaEmpresa = (org: string, proveedor: string, dia: string) => `EXISTS (
  SELECT 1 FROM papeles_tipos t WHERE t.organizacion_id = ${org} AND t.de = 'empresa' AND t.obligatorio = 1
    AND t.activo = 1 AND NOT EXISTS (SELECT 1 FROM proveedor_papeles y WHERE y.tipo_id = t.id
      AND y.proveedor_id = ${proveedor} AND y.persona_id IS NULL AND ${vale(dia)}))`;
/** Alguien de la visita no puede venir: no está autorizado o le falta un papel obligatorio ese día. */
export const faltaPersona = (org: string, visita: string, dia: string) => `EXISTS (
  SELECT 1 FROM visita_personas vp JOIN proveedor_personas q ON q.id = vp.persona_id WHERE vp.visita_id = ${visita}
    AND (q.autorizada = 0 OR EXISTS (SELECT 1 FROM papeles_tipos t WHERE t.organizacion_id = ${org} AND t.de = 'persona'
      AND t.obligatorio = 1 AND t.activo = 1 AND NOT EXISTS (SELECT 1 FROM proveedor_papeles y WHERE y.tipo_id = t.id
        AND y.proveedor_id = q.proveedor_id AND y.persona_id = q.id AND ${vale(dia)}))))`;

/** No se confirma una visita si falta algo obligatorio. Dice qué. */
export async function exigirPapeles(
  db: D1Database,
  org: number,
  proveedor: number,
  dia: string,
  personas: readonly number[],
): Promise<void> {
  const { results } = await db
    .prepare(
      `SELECT t.nombre AS papel, NULL AS persona FROM papeles_tipos t
       WHERE t.organizacion_id = ?1 AND t.de = 'empresa' AND t.obligatorio = 1 AND t.activo = 1
         AND NOT EXISTS (SELECT 1 FROM proveedor_papeles y WHERE y.tipo_id = t.id AND y.proveedor_id = ?2
           AND y.persona_id IS NULL AND ${vale('?3')})
       UNION ALL
       SELECT t.nombre, q.nombre FROM json_each(?4) j JOIN proveedor_personas q ON q.id = j.value
         JOIN papeles_tipos t ON t.organizacion_id = ?1 AND t.de = 'persona' AND t.obligatorio = 1 AND t.activo = 1
       WHERE NOT EXISTS (SELECT 1 FROM proveedor_papeles y WHERE y.tipo_id = t.id AND y.proveedor_id = ?2
           AND y.persona_id = q.id AND ${vale('?3')})
       UNION ALL
       SELECT 'permiso para venir', q.nombre FROM json_each(?4) j JOIN proveedor_personas q ON q.id = j.value
       WHERE q.autorizada = 0`,
    )
    .bind(org, proveedor, dia, JSON.stringify(personas))
    .all<{ papel: string; persona: string | null }>();
  if (results.length)
    fail(
      409,
      `No se puede confirmar. Falta en regla: ${results.map((x) => (x.persona ? `${x.persona}, ${x.papel}` : x.papel)).join('; ')}`.slice(
        0,
        500,
      ),
    );
}

const tiposDe = (db: D1Database, org: number) =>
  db
    .prepare(
      'SELECT id, nombre, de, obligatorio, activo FROM papeles_tipos WHERE organizacion_id = ? ORDER BY de, nombre',
    )
    .bind(org)
    .all<Omit<Tipo, 'obligatorio' | 'activo'> & { obligatorio: 0 | 1; activo: 0 | 1 }>()
    .then((r) => r.results.map((x): Tipo => ({ ...x, obligatorio: !!x.obligatorio, activo: !!x.activo })));

/** Lo que se pide, y de cada proveedor con el que ya se trabaja así, lo que está por revisar, caduca o falta. */
papeles.get('/', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const org = orgDe(u);
  const [tipos, { results }] = await Promise.all([
    tiposDe(db, org),
    db
      .prepare(
        `WITH z AS (
           SELECT proveedor_id AS id FROM proveedor_papeles WHERE organizacion_id = ?1
           UNION SELECT proveedor_id FROM proveedor_personas WHERE organizacion_id = ?1
           UNION SELECT x.proveedor_id FROM visitas_proveedor x JOIN ordenes o ON o.id = x.orden_id
             JOIN activos a ON a.id = o.activo_id WHERE a.organizacion_id = ?1 AND x.dia >= ?2)
         SELECT p.id AS proveedor_id, p.nombre AS proveedor, ${faltaEmpresa('?1', 'p.id', '?2')} AS falta,
           (SELECT COUNT(*) FROM proveedor_papeles y WHERE y.proveedor_id = p.id AND y.organizacion_id = ?1
              AND y.estado = 'por_revisar') AS por_revisar,
           (SELECT MIN(y.hasta) FROM proveedor_papeles y WHERE y.proveedor_id = p.id AND y.organizacion_id = ?1
              AND y.estado = 'vale' AND y.hasta >= ?2) AS caduca
         FROM z JOIN proveedores p ON p.id = z.id ORDER BY falta DESC, por_revisar DESC, p.nombre`,
      )
      .bind(org, hoy())
      .all<{ proveedor_id: number; proveedor: string; falta: 0 | 1; por_revisar: number; caduca: string | null }>(),
  ]);
  return reply<'getPapeles'>(c, {
    tipos,
    puede: tiene(u, 'catalogos.gestionar'),
    proveedores: results.map((x) => ({ ...x, falta: !!x.falta })),
  });
});

const campoTipo = (b: Record<string, unknown>) => ({
  nombre: text(b.nombre, 'qué papel es', 120),
  obligatorio: flag(b.obligatorio, true),
  activo: flag(b.activo, true),
});
async function sinRepetir(db: D1Database, org: number, de: string, nombre: string, id = 0) {
  const ya = await db
    .prepare(
      'SELECT 1 FROM papeles_tipos WHERE organizacion_id = ? AND de = ? AND nombre = ? COLLATE NOCASE AND id <> ?',
    )
    .bind(org, de, nombre, id)
    .first();
  if (ya) fail(409, `Ya se pide «${nombre}»`);
}

papeles.post('/tipos', async (c) => {
  requirePermiso(c, 'catalogos.gestionar');
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const b = await readOpBody<'postPapelesTipos'>(c);
  const de = oneOf(b.de, ['empresa', 'persona'] as const, 'De quién es');
  const f = campoTipo(b);
  await sinRepetir(db, org, de, f.nombre);
  await db.batch([
    db
      .prepare('INSERT INTO papeles_tipos (organizacion_id, nombre, de, obligatorio, activo) VALUES (?, ?, ?, ?, ?)')
      .bind(org, f.nombre, de, f.obligatorio, f.activo),
    auditar(c, {
      ...{ accion: 'papeles.pedir', modulo: 'proveedores', objeto: 'papel_tipo' },
      detalle: `${f.nombre}${f.obligatorio ? ', obligatorio' : ''}`,
    }),
  ]);
  return reply<'postPapelesTipos'>(c, { ok: true }, 201);
});

papeles.put('/tipos/:id', async (c) => {
  requirePermiso(c, 'catalogos.gestionar');
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const t =
    (await db
      .prepare('SELECT id, de FROM papeles_tipos WHERE id = ? AND organizacion_id = ?')
      .bind(param(c), org)
      .first<{ id: number; de: string }>()) ?? fail(404, 'Ese papel no existe');
  const f = campoTipo(await readOpBody<'putPapelesTiposById'>(c));
  await sinRepetir(db, org, t.de, f.nombre, t.id);
  await db.batch([
    db
      .prepare('UPDATE papeles_tipos SET nombre = ?, obligatorio = ?, activo = ? WHERE id = ?')
      .bind(f.nombre, f.obligatorio, f.activo, t.id),
    auditar(c, {
      ...{ accion: 'papeles.pedir', modulo: 'proveedores', objeto: `papel_tipo:${t.id}` },
      detalle: `${f.nombre}: ${f.activo ? (f.obligatorio ? 'obligatorio' : 'no obligatorio') : 'ya no se pide'}`,
    }),
  ]);
  return reply<'putPapelesTiposById'>(c, { ok: true });
});

async function proveedorExiste(db: D1Database, id: number) {
  if (!(await db.prepare('SELECT 1 FROM proveedores WHERE id = ?').bind(id).first()))
    fail(404, 'Ese proveedor no existe');
}

papeles.get('/de/:id', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const org = orgDe(u);
  const id = param(c);
  await proveedorExiste(db, id);
  const [tipos, personas, suyos] = await Promise.all([
    tiposDe(db, org),
    db
      .prepare(
        `SELECT id, nombre, cometido, autorizada, motivo FROM proveedor_personas
         WHERE proveedor_id = ? AND organizacion_id = ? ORDER BY nombre`,
      )
      .bind(id, org)
      .all<Omit<De['personas'][number], 'faltan' | 'autorizada'> & { autorizada: 0 | 1 }>(),
    db
      .prepare(
        `SELECT x.id, x.persona_id, x.tipo_id, t.nombre AS tipo, x.emisor, x.referencia, x.hasta, x.estado, x.motivo,
           x.revisado, r.nombre AS revisado_por, x.creado
         FROM proveedor_papeles x JOIN papeles_tipos t ON t.id = x.tipo_id LEFT JOIN usuarios r ON r.id = x.revisado_por
         WHERE x.proveedor_id = ? AND x.organizacion_id = ? ORDER BY x.id DESC`,
      )
      .bind(id, org)
      .all<De['papeles'][number]>(),
  ]);
  const dia = hoy();
  const faltan = (de: 'empresa' | 'persona', persona: number | null) =>
    tipos
      .filter((t) => t.de === de && t.activo && t.obligatorio)
      .filter(
        (t) =>
          !suyos.results.some(
            (x) =>
              x.tipo_id === t.id && x.persona_id === persona && x.estado === 'vale' && (!x.hasta || x.hasta >= dia),
          ),
      )
      .map((t) => t.nombre);
  return reply<'getPapelesDeById'>(c, {
    tipos: tipos.filter((t) => t.activo),
    puede: tiene(u, 'ordenes.planificar'),
    faltan: faltan('empresa', null),
    papeles: suyos.results,
    personas: personas.results.map((x) => ({ ...x, autorizada: !!x.autorizada, faltan: faltan('persona', x.id) })),
  });
});

async function buscarPersona(c: Context<AppEnv>, id: number) {
  return (
    (await c.env.DB.prepare(
      'SELECT id, proveedor_id, nombre, autorizada FROM proveedor_personas WHERE id = ? AND organizacion_id = ?',
    )
      .bind(id, orgDe(c.get('user')))
      .first<{ id: number; proveedor_id: number; nombre: string; autorizada: 0 | 1 }>()) ??
    fail(404, 'Esa persona no existe')
  );
}

/** Se apunta sin revisar. No sustituye al que hay hasta que alguien dice que vale. */
papeles.post('/', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const b = await readOpBody<'postPapeles'>(c);
  const proveedor = optionalId(b.proveedor_id, 'Proveedor') ?? fail(400, 'Falta el proveedor');
  await proveedorExiste(db, proveedor);
  const persona = optionalId(b.persona_id, 'Persona');
  if (persona && (await buscarPersona(c, persona)).proveedor_id !== proveedor) fail(404, 'Esa persona no existe');
  const tipo = await db
    .prepare('SELECT id FROM papeles_tipos WHERE id = ? AND organizacion_id = ? AND activo = 1 AND de = ?')
    .bind(optionalId(b.tipo_id, 'Papel'), org, persona ? 'persona' : 'empresa')
    .first<{ id: number }>();
  if (!tipo) fail(400, 'Di qué papel es');
  await db
    .prepare(
      `INSERT INTO proveedor_papeles (organizacion_id, proveedor_id, persona_id, tipo_id, emisor, referencia, hasta,
         creado_por) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      ...[org, proveedor, persona, tipo.id, optionalText(b.emisor, 160), optionalText(b.referencia, 200)],
      ...[optionalDate(b.hasta, 'Hasta cuándo vale'), c.get('user').id],
    )
    .run();
  return reply<'postPapeles'>(c, { ok: true }, 201);
});

papeles.post('/:id/revision', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const x =
    (await db
      .prepare(
        `SELECT x.id, x.proveedor_id, x.estado, x.hasta, t.nombre FROM proveedor_papeles x
         JOIN papeles_tipos t ON t.id = x.tipo_id WHERE x.id = ? AND x.organizacion_id = ?`,
      )
      .bind(param(c), orgDe(c.get('user')))
      .first<{ id: number; proveedor_id: number; estado: string; hasta: string | null; nombre: string }>()) ??
    fail(404, 'Ese papel no existe');
  const b = await readOpBody<'postPapelesByIdRevision'>(c);
  const estado = b.vale ? 'vale' : 'no_vale';
  if (estado === x.estado) fail(409, b.vale ? 'Ya estaba dado por bueno' : 'Ya estaba rechazado');
  if (b.vale && x.hasta && x.hasta < hoy()) fail(409, 'Ese papel ya ha caducado');
  const motivo = b.vale ? '' : text(b.motivo, 'por qué no vale', 300);
  await db.batch([
    exigir(db, 'EXISTS (SELECT 1 FROM proveedor_papeles WHERE id = ? AND estado = ?)', x.id, x.estado),
    db
      .prepare(
        "UPDATE proveedor_papeles SET estado = ?, motivo = ?, revisado = datetime('now'), revisado_por = ? WHERE id = ?",
      )
      .bind(estado, motivo, c.get('user').id, x.id),
    auditar(c, {
      ...{ accion: 'papeles.revisar', modulo: 'proveedores', objeto: `proveedor:${x.proveedor_id}` },
      detalle: `${x.nombre}: ${b.vale ? 'vale' : 'no vale'}`,
    }),
  ]);
  return reply<'postPapelesByIdRevision'>(c, { ok: true });
});

papeles.post('/personas', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const b = await readOpBody<'postPapelesPersonas'>(c);
  const proveedor = optionalId(b.proveedor_id, 'Proveedor') ?? fail(400, 'Falta el proveedor');
  await proveedorExiste(db, proveedor);
  await db
    .prepare(
      'INSERT INTO proveedor_personas (organizacion_id, proveedor_id, nombre, cometido, creado_por) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(
      ...[orgDe(c.get('user')), proveedor, text(b.nombre, 'el nombre', 120), optionalText(b.cometido, 120)],
      c.get('user').id,
    )
    .run();
  return reply<'postPapelesPersonas'>(c, { ok: true }, 201);
});

/** Quitarle o devolverle el permiso para venir, siempre con su motivo. */
papeles.post('/personas/:id/permiso', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const x = await buscarPersona(c, param(c));
  const b = await readOpBody<'postPapelesPersonasByIdPermiso'>(c);
  const autorizada = b.autorizada ? 1 : 0;
  if (autorizada === x.autorizada) fail(409, autorizada ? 'Ya puede venir' : 'Ya no podía venir');
  const motivo = text(b.motivo, 'por qué', 300);
  await db.batch([
    exigir(db, 'EXISTS (SELECT 1 FROM proveedor_personas WHERE id = ? AND autorizada = ?)', x.id, x.autorizada),
    db.prepare('UPDATE proveedor_personas SET autorizada = ?, motivo = ? WHERE id = ?').bind(autorizada, motivo, x.id),
    auditar(c, {
      ...{ accion: 'papeles.permiso', modulo: 'proveedores', objeto: `proveedor:${x.proveedor_id}` },
      detalle: autorizada ? 'puede volver a venir' : 'ya no puede venir',
      motivo,
    }),
  ]);
  return reply<'postPapelesPersonasByIdPermiso'>(c, { ok: true });
});

/** Se borra del todo, con sus papeles: son datos de alguien que no es del taller y ya no hacen falta. */
papeles.delete('/personas/:id', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const x = await buscarPersona(c, param(c));
  await db.batch([
    db.prepare('DELETE FROM proveedor_personas WHERE id = ?').bind(x.id),
    auditar(c, {
      ...{ accion: 'papeles.borrar_persona', modulo: 'proveedores', objeto: `proveedor:${x.proveedor_id}` },
      detalle: 'Persona borrada con sus papeles',
    }),
  ]);
  return reply<'deletePapelesPersonasById'>(c, { ok: true });
});
