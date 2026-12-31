import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, orgDe } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { isoDate, oneOf, optionalNumber, optionalText, param, text } from '../../../shared/http.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { leerPersonas } from './perfiles.ts';

/** Los cursos: quién va, para qué sirven y cómo acabó cada uno. Se monta en /api/competencias/formaciones. */
export const formaciones = new Hono<AppEnv>();
formaciones.use('*', conPermiso('ordenes.planificar'));

type Formacion = OpResponse<'getCompetencias'>['formaciones'][number];
const RESULTADOS = ['apuntada', 'superada', 'no_superada', 'no_fue'] as const;

/** Las de la organización o, con `persona`, solo aquellas a las que va. */
export async function leerFormaciones(
  db: D1Database,
  org: number,
  persona: number | null = null,
): Promise<Formacion[]> {
  const cuales = `SELECT f.id FROM formaciones f WHERE f.organizacion_id = ?1 AND (?2 IS NULL OR EXISTS (SELECT 1
    FROM formacion_personas y WHERE y.formacion_id = f.id AND y.usuario_id = ?2)) ORDER BY f.desde DESC, f.id DESC LIMIT 500`;
  const [fs, ps, ks] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `SELECT id, nombre, entidad, modalidad, horas, desde, hasta FROM formaciones WHERE id IN (${cuales})
         ORDER BY desde DESC, id DESC`,
      )
      .bind(org, persona),
    db
      .prepare(
        `SELECT x.formacion_id, x.usuario_id, u.nombre, x.resultado FROM formacion_personas x
         JOIN usuarios u ON u.id = x.usuario_id WHERE x.formacion_id IN (${cuales}) ORDER BY u.nombre`,
      )
      .bind(org, persona),
    db
      .prepare(`SELECT formacion_id, competencia_id FROM formacion_competencias WHERE formacion_id IN (${cuales})`)
      .bind(org, persona),
  ]);
  const personas = ps!.results as unknown as (Formacion['personas'][number] & { formacion_id: number })[];
  const sirven = ks!.results as unknown as { formacion_id: number; competencia_id: number }[];
  return (fs!.results as unknown as Omit<Formacion, 'personas' | 'competencias'>[]).map((f) => ({
    ...f,
    personas: personas
      .filter((p) => p.formacion_id === f.id)
      .map(({ usuario_id, nombre, resultado }) => ({ usuario_id, nombre, resultado })),
    competencias: sirven.filter((k) => k.formacion_id === f.id).map((k) => k.competencia_id),
  }));
}

async function leer(c: Context<AppEnv>) {
  const b = await readOpBody<'postCompetenciasFormaciones'>(c);
  const org = orgDe(c.get('user'));
  const nombre = text(b.nombre, 'el nombre', 160);
  const modalidad = oneOf(b.modalidad, ['presencial', 'en_linea', 'puesto'] as const, 'Cómo es');
  const horas = optionalNumber(b.horas, 'Horas', 0.25, 5000);
  const desde = isoDate(b.desde) ?? fail(400, 'Pon cuándo empieza');
  const hasta = isoDate(b.hasta) ?? desde;
  if (hasta < desde) fail(400, 'No puede acabar antes de empezar');
  const lista = (Array.isArray(b.personas) ? b.personas : []).map((p) => ({
    id: Number(p?.usuario_id),
    resultado: oneOf(p?.resultado ?? 'apuntada', RESULTADOS, 'Resultado'),
  }));
  const ids = await leerPersonas(
    c,
    lista.map((p) => p.id),
  );
  if (ids.length !== lista.length) fail(400, 'Hay una persona repetida');
  const competencias = Array.isArray(b.competencias) ? [...new Set(b.competencias.map(Number))] : [];
  if (competencias.length > 100 || competencias.some((n) => !Number.isInteger(n))) fail(400, 'Competencias no válidas');
  const { results } = await c.env.DB.prepare(
    'SELECT id FROM competencias WHERE organizacion_id = ? AND id IN (SELECT value FROM json_each(?))',
  )
    .bind(org, JSON.stringify(competencias))
    .all();
  if (results.length !== competencias.length) fail(400, 'Alguna competencia no existe');
  const f = [nombre, optionalText(b.entidad, 120), modalidad, horas, desde, hasta] as const;
  return { f, ids, desde, nombre, personas: JSON.stringify(lista), competencias: JSON.stringify(competencias) };
}

/** Pone a la gente y las competencias. `de` es el id del curso o la consulta que lo da. */
const detalle = (db: D1Database, de: string, x: Awaited<ReturnType<typeof leer>>) => [
  db
    .prepare(
      `INSERT INTO formacion_personas (formacion_id, usuario_id, resultado)
       SELECT ${de}, value ->> 'id', value ->> 'resultado' FROM json_each(?)`,
    )
    .bind(x.personas),
  db
    .prepare(`INSERT INTO formacion_competencias (formacion_id, competencia_id) SELECT ${de}, value FROM json_each(?)`)
    .bind(x.competencias),
];
const avisar = (c: Context<AppEnv>, para: number[], x: { desde: string; nombre: string }) =>
  sentenciasNotificar(c.env.DB, {
    ...{ para, tipo: 'plan', salvo: c.get('user').id, enlace: '/cuenta' },
    texto: `Tienes una formación el ${x.desde}: «${x.nombre}»`,
  });
const hoy = () => new Date().toISOString().slice(0, 10);
const apuntar = (c: Context<AppEnv>, detalle: string) =>
  auditar(c, { organizacion_id: orgDe(c.get('user')), accion: 'formacion.cambio', objeto: 'formaciones', detalle });

formaciones.post('/', async (c) => {
  const x = await leer(c);
  const db = c.env.DB;
  const u = c.get('user');
  const [r] = await db.batch<{ id: number }>([
    db
      .prepare(
        `INSERT INTO formaciones (organizacion_id, creado_por_id, nombre, entidad, modalidad, horas, desde, hasta)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      )
      .bind(orgDe(u), u.id, ...x.f),
    ...detalle(db, '(SELECT MAX(id) FROM formaciones)', x),
    ...(x.desde >= hoy() ? avisar(c, x.ids, x) : []),
    apuntar(c, `Alta: ${x.nombre}`),
  ]);
  return reply<'postCompetenciasFormaciones'>(c, { id: r!.results[0]!.id }, 201);
});

const buscar = async (c: Context<AppEnv>): Promise<{ id: number; nombre: string; desde: string }> =>
  (await c.env.DB.prepare('SELECT id, nombre, desde FROM formaciones WHERE id = ? AND organizacion_id = ?')
    .bind(param(c), orgDe(c.get('user')))
    .first<{ id: number; nombre: string; desde: string }>()) ?? fail(404, 'Esa formación no existe');

formaciones.put('/:id', async (c) => {
  const antes = await buscar(c);
  const x = await leer(c);
  const db = c.env.DB;
  const { results } = await db
    .prepare('SELECT usuario_id FROM formacion_personas WHERE formacion_id = ?')
    .bind(antes.id)
    .all<{ usuario_id: number }>();
  const nuevos = x.desde === antes.desde ? x.ids.filter((id) => !results.some((p) => p.usuario_id === id)) : x.ids;
  await db.batch([
    db
      .prepare(
        `UPDATE formaciones SET nombre = ?, entidad = ?, modalidad = ?, horas = ?, desde = ?, hasta = ? WHERE id = ?`,
      )
      .bind(...x.f, antes.id),
    db.prepare('DELETE FROM formacion_personas WHERE formacion_id = ?').bind(antes.id),
    db.prepare('DELETE FROM formacion_competencias WHERE formacion_id = ?').bind(antes.id),
    ...detalle(db, String(antes.id), x),
    ...(x.desde >= hoy() ? avisar(c, nuevos, x) : []),
    apuntar(c, x.nombre),
  ]);
  return reply<'putCompetenciasFormacionesById'>(c, { ok: true });
});

formaciones.delete('/:id', async (c) => {
  const f = await buscar(c);
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM formaciones WHERE id = ?').bind(f.id),
    apuntar(c, `Quitada: ${f.nombre}`),
  ]);
  return reply<'deleteCompetenciasFormacionesById'>(c, { ok: true });
});
