import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import {
  flag,
  isoDate,
  nowStamp,
  oneOf,
  optionalDate,
  optionalId,
  optionalInteger,
  optionalText,
  param,
  text,
} from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { comprobarPersona } from '../../mejora/infra/http.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { METODOS, NOMBRE_NIVEL } from '../domain/niveles.ts';
import { type Nivel, niveles, ordenesSinSaber, porPersona } from './consultas.ts';
import { formaciones, leerFormaciones } from './formaciones.ts';
import { perfiles } from './perfiles.ts';

/**
 * Qué sabe hacer cada persona, qué se pide y qué falta. Lo lleva quien planifica; cada uno ve lo suyo y dice cómo se
 * ve, que se guarda aparte y no cuenta. Se monta en /api/competencias.
 */
export const competencias = new Hono<AppEnv>();
competencias.route('/formaciones', formaciones);
competencias.route('/perfiles', perfiles);

const hoy = () => nowStamp().slice(0, 10);
type R = OpResponse<'getCompetencias'>;
type Fila = Record<string, unknown>;
const apuntar = (c: Context<AppEnv>, accion: string, objeto: string, detalle: string) =>
  auditar(c, { organizacion_id: orgDe(c.get('user')), accion, objeto, detalle });

competencias.get('/', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const [ks, personas, tienen, pfs, pps, pide, propias] = await db.batch<Fila>([
    db
      .prepare(
        `SELECT id, familia, nombre, criterios, fuente, critica, activa FROM competencias WHERE organizacion_id = ?
         ORDER BY familia = '', familia, nombre LIMIT 1000`,
      )
      .bind(org),
    db
      .prepare(
        `SELECT u.id, u.nombre FROM usuarios u JOIN relaciones r ON r.usuario_id = u.id
         WHERE u.activo = 1 AND u.tecnica = 0 AND r.organizacion_id = ? AND r.estado = 'activa'
           AND (r.hasta IS NULL OR r.hasta > datetime('now')) ORDER BY u.nombre LIMIT 2000`,
      )
      .bind(org),
    niveles(db, org),
    db.prepare('SELECT id, nombre, clasificacion FROM perfiles WHERE organizacion_id = ? ORDER BY nombre').bind(org),
    db
      .prepare(
        `SELECT x.perfil_id, x.usuario_id FROM perfil_personas x JOIN perfiles p ON p.id = x.perfil_id
         WHERE p.organizacion_id = ?`,
      )
      .bind(org),
    db
      .prepare(
        `SELECT q.id, q.competencia_id, q.nivel, q.obligatorio, q.perfil_id, q.clase_id, q.activo_id,
           COALESCE(p.nombre, t.nombre, a.codigo || ' ' || a.nombre) AS donde
         FROM competencia_requisitos q JOIN competencias k ON k.id = q.competencia_id
         LEFT JOIN perfiles p ON p.id = q.perfil_id LEFT JOIN tax_clases t ON t.id = q.clase_id
         LEFT JOIN activos a ON a.id = q.activo_id
         WHERE k.organizacion_id = ? AND (a.id IS NULL OR ${filtroActivos(u)}) ORDER BY donde LIMIT 5000`,
      )
      .bind(org),
    db
      .prepare(
        `SELECT e.usuario_id, e.competencia_id, e.nivel FROM competencia_evaluaciones e
         JOIN competencias k ON k.id = e.competencia_id WHERE k.organizacion_id = ? AND e.metodo = 'propia'
           AND e.id = (SELECT MAX(x.id) FROM competencia_evaluaciones x WHERE x.competencia_id = e.competencia_id
             AND x.usuario_id = e.usuario_id AND x.metodo = 'propia')`,
      )
      .bind(org),
  ]);
  const filas = tienen!.results as unknown as Nivel[];
  const deEllos = pps!.results as unknown as { perfil_id: number; usuario_id: number }[];
  return reply<'getCompetencias'>(c, {
    competencias: (
      ks!.results as unknown as (Omit<R['competencias'][number], 'critica' | 'activa'> & {
        critica: 0 | 1;
        activa: 0 | 1;
      })[]
    ).map((k) => ({ ...k, critica: k.critica === 1, activa: k.activa === 1 })),
    personas: personas!.results as unknown as R['personas'],
    niveles: filas,
    propias: propias!.results as unknown as R['propias'],
    perfiles: (pfs!.results as unknown as Omit<R['perfiles'][number], 'personas'>[]).map((p) => ({
      ...p,
      personas: deEllos.filter((x) => x.perfil_id === p.id).map((x) => x.usuario_id),
    })),
    requisitos: (
      pide!.results as unknown as (Omit<R['requisitos'][number], 'obligatorio'> & { obligatorio: 0 | 1 })[]
    ).map((q) => ({ ...q, obligatorio: q.obligatorio === 1 })),
    ordenes: await ordenesSinSaber(db, u, porPersona(filas)),
    formaciones: await leerFormaciones(db, org),
  });
});

// ─── Lo mío ───

competencias.get('/mias', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const { results } = await db
    .prepare(
      `SELECT k.id, k.nombre, k.familia, k.criterios,
         (SELECT CASE WHEN e.retirada IS NULL THEN e.nivel END FROM competencia_evaluaciones e
            WHERE e.competencia_id = k.id AND e.usuario_id = ?1 AND e.metodo <> 'propia'
            ORDER BY e.fecha DESC, e.id DESC LIMIT 1) AS nivel,
         (SELECT e.nivel FROM competencia_evaluaciones e WHERE e.competencia_id = k.id AND e.usuario_id = ?1
            AND e.metodo = 'propia' ORDER BY e.id DESC LIMIT 1) AS propia,
         (SELECT MAX(q.nivel) FROM competencia_requisitos q JOIN perfil_personas p ON p.perfil_id = q.perfil_id
            WHERE q.competencia_id = k.id AND p.usuario_id = ?1) AS pide
       FROM competencias k WHERE k.organizacion_id = ?2 AND k.activa = 1
       ORDER BY k.familia = '', k.familia, k.nombre LIMIT 1000`,
    )
    .bind(u.id, org)
    .all<OpResponse<'getCompetenciasMias'>['competencias'][number]>();
  const cursos = await leerFormaciones(db, org, u.id);
  return reply<'getCompetenciasMias'>(c, {
    competencias: results,
    formaciones: cursos.map(({ id, nombre, entidad, modalidad, horas, desde, hasta, personas }) => ({
      ...{ id, nombre, entidad, modalidad, horas, desde, hasta },
      resultado: personas.find((p) => p.usuario_id === u.id)!.resultado,
    })),
  });
});

const buscar = async (c: Context<AppEnv>, id: number | null): Promise<{ id: number; nombre: string }> =>
  (await c.env.DB.prepare('SELECT id, nombre FROM competencias WHERE id = ? AND organizacion_id = ?')
    .bind(id ?? 0, orgDe(c.get('user')))
    .first<{ id: number; nombre: string }>()) ?? fail(404, 'Esa competencia no existe');

const leerNivel = (v: unknown, min: number): number =>
  optionalInteger(v, 'Nivel', min, 4) ?? fail(400, 'Elige el nivel');

/** Cómo me veo yo. Queda aparte: no cuenta para asignar trabajo. */
competencias.put('/mias/:id', async (c) => {
  const k = await buscar(c, param(c));
  const b = await readOpBody<'putCompetenciasMiasById'>(c);
  const yo = c.get('user').id;
  await c.env.DB.prepare(
    `INSERT INTO competencia_evaluaciones (competencia_id, usuario_id, nivel, metodo, fecha, evaluador_id)
     VALUES (?1, ?2, ?3, 'propia', ?4, ?2)`,
  )
    .bind(k.id, yo, leerNivel(b.nivel, 0), hoy())
    .run();
  return reply<'putCompetenciasMiasById'>(c, { ok: true });
});

// ─── Evaluar ───

competencias.get('/personas/:id', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const { results } = await c.env.DB.prepare(
    `SELECT e.id, e.competencia_id, e.nivel, e.metodo, e.fecha, e.revisar, e.nota, u.nombre AS evaluador, e.retirada,
       e.retirada_motivo FROM competencia_evaluaciones e JOIN competencias k ON k.id = e.competencia_id
     LEFT JOIN usuarios u ON u.id = e.evaluador_id
     WHERE e.usuario_id = ? AND k.organizacion_id = ? ORDER BY e.fecha DESC, e.id DESC LIMIT 1000`,
  )
    .bind(param(c), orgDe(c.get('user')))
    .all<OpResponse<'getCompetenciasPersonasById'>[number]>();
  return reply<'getCompetenciasPersonasById'>(c, results);
});

competencias.post('/evaluaciones', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const b = await readOpBody<'postCompetenciasEvaluaciones'>(c);
  const persona = optionalId(b.usuario_id, 'Persona') ?? fail(400, 'Elige a quién');
  if (persona === u.id) fail(400, 'Tu nivel lo tiene que poner otra persona. En «Mi cuenta» puedes decir cómo te ves');
  await comprobarPersona(db, persona, orgDe(u));
  const k = await buscar(c, optionalId(b.competencia_id, 'Competencia'));
  const nivel = leerNivel(b.nivel, 0);
  const metodo = oneOf(b.metodo, METODOS, 'Cómo se ha visto');
  if (metodo === 'propia') fail(400, 'Eso lo dice cada persona en «Mi cuenta»');
  const fecha = isoDate(b.fecha) ?? fail(400, 'Pon el día');
  if (fecha > hoy()) fail(400, 'Ese día no ha llegado todavía');
  const revisar = optionalDate(b.revisar, 'Cuándo se revisa');
  if (revisar !== null && revisar <= fecha) fail(400, 'Se tiene que revisar después del día en que se ha visto');
  await db.batch([
    db
      .prepare(
        `INSERT INTO competencia_evaluaciones (competencia_id, usuario_id, nivel, metodo, fecha, revisar, nota, evaluador_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(k.id, persona, nivel, metodo, fecha, revisar, optionalText(b.nota, 500), u.id),
    ...sentenciasNotificar(db, {
      ...{ para: [persona], tipo: 'plan', enlace: '/cuenta' },
      texto: `«${k.nombre}»: te han puesto el nivel ${nivel}, ${NOMBRE_NIVEL[nivel]}`,
    }),
    apuntar(c, 'competencia.evaluacion', `usuario:${persona}`, `${k.nombre}: ${nivel}`),
  ]);
  return reply<'postCompetenciasEvaluaciones'>(c, { ok: true }, 201);
});

/** Retirar el nivel: la persona queda sin evaluar hasta que se la vuelva a ver. No vale el que tuviera antes. */
competencias.post('/evaluaciones/:id/retirar', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const id = param(c);
  const x =
    (await db
      .prepare(
        `SELECT e.usuario_id, e.retirada, k.nombre FROM competencia_evaluaciones e
         JOIN competencias k ON k.id = e.competencia_id WHERE e.id = ? AND k.organizacion_id = ? AND e.metodo <> 'propia'`,
      )
      .bind(id, orgDe(u))
      .first<{ usuario_id: number; retirada: string | null; nombre: string }>()) ??
    fail(404, 'Esa evaluación no existe');
  const motivo = text(
    (await readOpBody<'postCompetenciasEvaluacionesRetirarById'>(c)).motivo,
    'por qué se retira',
    300,
  );
  if (x.retirada) fail(409, 'Ya estaba retirada');
  await db.batch([
    exigir(db, 'EXISTS (SELECT 1 FROM competencia_evaluaciones WHERE id = ? AND retirada IS NULL)', id),
    db
      .prepare('UPDATE competencia_evaluaciones SET retirada = ?, retirada_motivo = ?, retirada_por = ? WHERE id = ?')
      .bind(nowStamp(), motivo, u.id, id),
    ...sentenciasNotificar(db, {
      ...{ para: [x.usuario_id], tipo: 'plan', salvo: u.id, enlace: '/cuenta' },
      texto: `«${x.nombre}»: te han retirado el nivel. ${motivo}`.slice(0, 300),
    }),
    apuntar(c, 'competencia.retirada', `usuario:${x.usuario_id}`, x.nombre),
  ]);
  return reply<'postCompetenciasEvaluacionesRetirarById'>(c, { ok: true });
});

// ─── Lo que se pide ───

competencias.post('/requisitos', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const b = await readOpBody<'postCompetenciasRequisitos'>(c);
  const k = await buscar(c, optionalId(b.competencia_id, 'Competencia'));
  const nivel = leerNivel(b.nivel, 1);
  const perfil = optionalId(b.perfil_id, 'Perfil');
  const clase = optionalId(b.clase_id, 'Tipo de máquina');
  const activo = optionalId(b.activo_id, 'Máquina');
  if ([perfil, clase, activo].filter((x) => x !== null).length !== 1)
    fail(400, 'Elige para qué se pide: un perfil, un tipo de máquina o una máquina');
  const [sql, id] =
    perfil !== null
      ? [`SELECT nombre FROM perfiles WHERE id = ? AND organizacion_id = ${org}`, perfil]
      : clase !== null
        ? ['SELECT nombre FROM tax_clases WHERE id = ?', clase]
        : [`SELECT a.codigo AS nombre FROM activos a WHERE a.id = ? AND ${filtroActivos(u)}`, activo];
  const donde = (await db.prepare(sql).bind(id).first<{ nombre: string }>()) ?? fail(400, 'Eso no existe');
  await db.batch([
    db
      .prepare(
        `DELETE FROM competencia_requisitos WHERE competencia_id = ? AND perfil_id IS ? AND clase_id IS ? AND activo_id IS ?`,
      )
      .bind(k.id, perfil, clase, activo),
    db
      .prepare(
        `INSERT INTO competencia_requisitos (competencia_id, nivel, obligatorio, perfil_id, clase_id, activo_id)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(k.id, nivel, perfil === null ? flag(b.obligatorio, false) : 0, perfil, clase, activo),
    apuntar(c, 'competencia.requisito', `competencia:${k.id}`, `${donde.nombre}: ${k.nombre}, ${nivel}`),
  ]);
  return reply<'postCompetenciasRequisitos'>(c, { ok: true }, 201);
});

competencias.delete('/requisitos/:id', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const id = param(c);
  const x =
    (await db
      .prepare(
        `SELECT k.id, k.nombre FROM competencia_requisitos q JOIN competencias k ON k.id = q.competencia_id
         LEFT JOIN activos a ON a.id = q.activo_id
         WHERE q.id = ? AND k.organizacion_id = ? AND (a.id IS NULL OR ${filtroActivos(u)})`,
      )
      .bind(id, orgDe(u))
      .first<{ id: number; nombre: string }>()) ?? fail(404, 'Ese requisito no existe');
  await db.batch([
    db.prepare('DELETE FROM competencia_requisitos WHERE id = ?').bind(id),
    apuntar(c, 'competencia.requisito', `competencia:${x.id}`, `Deja de pedirse: ${x.nombre}`),
  ]);
  return reply<'deleteCompetenciasRequisitosById'>(c, { ok: true });
});

// ─── La lista ───

async function campos(c: Context<AppEnv>) {
  const b = await readOpBody<'postCompetencias'>(c);
  return [
    optionalText(b.familia, 60),
    text(b.nombre, 'qué sabe hacer', 160),
    optionalText(b.criterios, 1000),
    optionalText(b.fuente, 200),
    flag(b.critica, false),
    flag(b.activa, true),
  ] as const;
}

competencias.post('/', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const f = await campos(c);
  const [r] = await c.env.DB.batch<{ id: number }>([
    c.env.DB.prepare(
      `INSERT INTO competencias (organizacion_id, familia, nombre, criterios, fuente, critica, activa)
       VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id`,
    ).bind(orgDe(c.get('user')), ...f),
    apuntar(c, 'competencia.cambio', 'competencias', `Alta: ${f[1]}`),
  ]);
  return reply<'postCompetencias'>(c, { id: r!.results[0]!.id }, 201);
});

competencias.put('/:id', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const k = await buscar(c, param(c));
  const f = await campos(c);
  await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE competencias SET familia = ?, nombre = ?, criterios = ?, fuente = ?, critica = ?, activa = ? WHERE id = ?`,
    ).bind(...f, k.id),
    apuntar(
      c,
      'competencia.cambio',
      `competencia:${k.id}`,
      f[1] === k.nombre ? k.nombre : `Antes «${k.nombre}», ahora «${f[1]}»`,
    ),
  ]);
  return reply<'putCompetenciasById'>(c, { ok: true });
});
