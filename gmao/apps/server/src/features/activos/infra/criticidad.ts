import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, optionalDate, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import {
  evaluar,
  leerMetodo,
  leerPuntos,
  LETRA,
  type Metodo,
  METODO_INICIAL,
  type Nivel,
} from '../domain/criticidad.ts';
import { buscarActivo } from './d1-repo.ts';
import { sentenciaEvento } from './vida.ts';

async function metodoDe(db: D1Database, org: number): Promise<Metodo & { version: number }> {
  const m = await db
    .prepare('SELECT version, metodo FROM criticidad_metodos WHERE organizacion_id = ? ORDER BY version DESC LIMIT 1')
    .bind(org)
    .first<{ version: number; metodo: string }>();
  return m ? { ...(JSON.parse(m.metodo) as Metodo), version: m.version } : { ...METODO_INICIAL, version: 0 };
}

/** Los criterios de la organización en la que se trabaja. Se monta en /api/criticidad. */
export const metodoCriticidad = new Hono<AppEnv>();
metodoCriticidad.use('*', conPermiso('activos.ver'));
const puedeCambiar = (c: Context<AppEnv>) => c.get('user').administra.includes(orgDe(c.get('user')));

metodoCriticidad.get('/metodo', async (c) =>
  reply<'getCriticidadMetodo'>(c, {
    ...(await metodoDe(c.env.DB, orgDe(c.get('user')))),
    puede_cambiar: puedeCambiar(c),
  }),
);

/** Cambia los criterios para las evaluaciones que se hagan desde ahora. Las hechas no se tocan. */
metodoCriticidad.put('/metodo', async (c) => {
  if (!puedeCambiar(c)) fail(403, 'Los criterios los cambia quien administra la organización');
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const b = await readOpBody<'putCriticidadMetodo'>(c);
  const metodo = leerMetodo(b);
  const motivo = text(b.motivo, 'el motivo', 300);
  const actual = await metodoDe(db, org);
  if (b.version !== actual.version) fail(409, 'Otra persona ha cambiado los criterios: ábrelos otra vez');
  await db.batch([
    exigir(
      db,
      '(SELECT COALESCE(MAX(version), 0) FROM criticidad_metodos WHERE organizacion_id = ?) = ?',
      org,
      actual.version,
    ),
    db
      .prepare(
        'INSERT INTO criticidad_metodos (organizacion_id, version, metodo, motivo, usuario_id) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(org, actual.version + 1, JSON.stringify(metodo), motivo, c.get('user').id),
    auditar(c, { accion: 'criticidad.metodo', detalle: `Versión ${actual.version + 1}`, motivo }),
  ]);
  return reply<'putCriticidadMetodo'>(c, { ok: true });
});

/** Las evaluaciones de cada máquina. Se monta en /api/activos. */
export const criticidad = new Hono<AppEnv>();
criticidad.use('*', conPermiso('activos.ver'));

criticidad.get('/:id/criticidad', async (c) => {
  const a = await buscarActivo(c.env.DB, param(c), c.get('user'));
  const { results } = await c.env.DB.prepare(
    `SELECT e.id, e.version, e.metodo, e.puntos, e.media, e.nivel, e.por_veto, e.evidencias, e.revisar, e.creado,
       u.nombre AS persona
     FROM criticidad_evaluaciones e LEFT JOIN usuarios u ON u.id = e.usuario_id
     WHERE e.activo_id = ? ORDER BY e.id DESC LIMIT 20`,
  )
    .bind(a.id)
    .all<{
      id: number;
      version: number;
      metodo: string;
      puntos: string;
      media: number;
      nivel: Nivel;
      por_veto: string;
      evidencias: string;
      revisar: string | null;
      creado: string;
      persona: string | null;
    }>();
  return reply<'getActivosByIdCriticidad'>(
    c,
    results.map(({ metodo, puntos, ...e }) => {
      const p = JSON.parse(puntos) as Record<string, number>;
      return {
        ...e,
        puntos: (JSON.parse(metodo) as Metodo).criterios.map((x) => ({
          clave: x.clave,
          nombre: x.nombre,
          peso: x.peso,
          puntos: p[x.clave]!,
        })),
      };
    }),
  );
});

/** Evalúa la máquina con los criterios de ahora. De ahí sale la letra de su ficha. */
criticidad.post('/:id/criticidad', async (c) => {
  requirePermiso(c, 'activos.editar');
  const db = c.env.DB;
  const a = await buscarActivo(db, param(c), c.get('user'));
  const b = await readOpBody<'postActivosByIdCriticidad'>(c);
  const { version, ...metodo } = await metodoDe(db, orgDe(c.get('user')));
  if (b.version !== version) fail(409, 'Han cambiado los criterios mientras evaluabas: ábrelo otra vez');
  const puntos = leerPuntos(metodo, b.puntos);
  const evidencias = text(b.evidencias, 'en qué te basas', 1000);
  const hoy = nowStamp().slice(0, 10);
  const revisar = optionalDate(b.revisar, 'Cuándo se revisa');
  if (revisar && revisar <= hoy) fail(400, 'La revisión tiene que ser más adelante');
  const r = evaluar(metodo, puntos);
  const letra = LETRA[r.nivel];
  await db.batch([
    exigir(db, '(SELECT version FROM activos WHERE id = ?) = ?', a.id, a.version),
    db
      .prepare(
        `INSERT INTO criticidad_evaluaciones (activo_id, version, metodo, puntos, media, nivel, por_veto, evidencias,
           revisar, usuario_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        a.id,
        version,
        JSON.stringify(metodo),
        JSON.stringify(puntos),
        r.media,
        r.nivel,
        r.por_veto,
        evidencias,
        revisar,
        c.get('user').id,
      ),
    db.prepare('UPDATE activos SET criticidad = ?, version = version + 1 WHERE id = ?').bind(letra, a.id),
    ...(letra === a.criticidad
      ? []
      : [
          sentenciaEvento(c, a.id, {
            tipo: 'criticidad',
            fecha: hoy,
            antes: a.criticidad,
            despues: letra,
            motivo: evidencias.slice(0, 300),
          }),
        ]),
    auditar(c, {
      accion: 'activo.criticidad',
      objeto: `activo:${a.id}`,
      detalle: `${a.codigo}: ${r.nivel}, media ${r.media}${r.por_veto ? `, por ${r.por_veto}` : ''}`,
    }),
  ]);
  return reply<'postActivosByIdCriticidad'>(c, { ...r, criticidad: letra }, 201);
});
