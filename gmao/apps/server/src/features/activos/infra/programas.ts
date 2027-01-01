import { Hono } from 'hono';
import type { Context } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import {
  isoDate,
  nowStamp,
  oneOf,
  optionalId,
  optionalInteger,
  optionalNumber,
  optionalText,
  param,
  text,
} from '../../../shared/http.ts';
import { AMBIENTES, ENERGIAS, marcadas, REGIMENES } from '../domain/condiciones.ts';
import { buscarActivo } from './d1-repo.ts';

/**
 * Qué programas lleva la máquina, con sus versiones y la copia de cada una, y en qué condiciones trabaja. Solo se
 * apunta y se guarda: aquí no se carga ni se ejecuta nada. Se monta en /api/activos.
 */
export const programas = new Hono<AppEnv>();
programas.use('*', conPermiso('activos.ver'));

const TIPOS = ['automata', 'pantalla', 'variador', 'robot', 'control_numerico', 'otro'] as const;
type Programas = OpResponse<'getActivosByIdProgramas'>;
type Entrada = { version?: unknown; firmware?: unknown; fecha?: unknown; motivo?: unknown; adjunto_id?: unknown };

programas.get('/:id/programas', async (c) => {
  const db = c.env.DB;
  const a = await buscarActivo(db, param(c), c.get('user'));
  const [p, v] = await Promise.all([
    db
      .prepare(
        `SELECT id, tipo, nombre, referencia, herramienta, acceso, retirado FROM activo_programas
         WHERE activo_id = ? ORDER BY retirado IS NOT NULL, tipo, nombre, id`,
      )
      .bind(a.id)
      .all<Omit<Programas[number], 'versiones'>>(),
    db
      .prepare(
        `SELECT v.id, v.programa_id, v.version, v.firmware, v.fecha, v.motivo, v.adjunto_id, j.nombre AS archivo,
           v.huella, u.nombre AS creado_por
         FROM activo_programas p JOIN activo_programa_versiones v ON v.programa_id = p.id
         LEFT JOIN adjuntos j ON j.id = v.adjunto_id LEFT JOIN usuarios u ON u.id = v.creado_por
         WHERE p.activo_id = ? ORDER BY v.fecha DESC, v.id DESC`,
      )
      .bind(a.id)
      .all<Programas[number]['versiones'][number] & { programa_id: number }>(),
  ]);
  return reply<'getActivosByIdProgramas'>(
    c,
    p.results.map((x) => ({
      ...x,
      versiones: v.results.filter((y) => y.programa_id === x.id).map(({ programa_id: _, ...y }) => (void _, y)),
    })),
  );
});

const leerPrograma = (b: Record<string, unknown>) => [
  oneOf(b.tipo, TIPOS, 'Qué es'),
  text(b.nombre, 'qué equipo es', 100),
  optionalText(b.referencia, 100),
  optionalText(b.herramienta, 200),
  optionalText(b.acceso, 200),
];

/** La versión que se apunta. La copia tiene que ser un archivo de esa misma máquina, y se guarda su huella. */
async function leerVersion(db: D1Database, activo: number, b: Entrada) {
  const copia = optionalId(b.adjunto_id, 'Copia');
  const archivo =
    copia === null
      ? null
      : ((await db
          .prepare("SELECT huella FROM adjuntos WHERE id = ? AND entidad = 'activo' AND entidad_id = ?")
          .bind(copia, activo)
          .first<{ huella: string | null }>()) ?? fail(400, 'La copia tiene que ser un archivo de esta máquina'));
  return [
    text(b.version, 'la versión', 60),
    optionalText(b.firmware, 60),
    b.fecha ? isoDate(b.fecha) : nowStamp().slice(0, 10),
    optionalText(b.motivo, 300),
    copia,
    archivo?.huella ?? null,
  ];
}
const INSERTAR = `INSERT INTO activo_programa_versiones
  (version, firmware, fecha, motivo, adjunto_id, huella, creado_por, programa_id)`;

programas.post('/:id/programas', async (c) => {
  requirePermiso(c, 'activos.editar');
  const db = c.env.DB;
  const a = await buscarActivo(db, param(c), c.get('user'));
  const b = await readOpBody<'postActivosByIdProgramas'>(c);
  const datos = leerPrograma(b);
  const version = await leerVersion(db, a.id, b);
  const cuantos = await db
    .prepare('SELECT COUNT(*) AS n FROM activo_programas WHERE activo_id = ?')
    .bind(a.id)
    .first<number>('n');
  if ((cuantos ?? 0) >= 40) fail(409, 'Como mucho, 40 programas en cada máquina');
  const r = await db.batch<{ id: number }>([
    db
      .prepare(
        `INSERT INTO activo_programas (tipo, nombre, referencia, herramienta, acceso, activo_id)
         VALUES (?, ?, ?, ?, ?, ?) RETURNING id`,
      )
      .bind(...datos, a.id),
    db.prepare(`${INSERTAR} VALUES (?, ?, ?, ?, ?, ?, ?, last_insert_rowid())`).bind(...version, c.get('user').id),
    apunte(c, a, `${datos[1]}, versión ${version[0]}`),
  ]);
  return reply<'postActivosByIdProgramas'>(c, { id: r[0]!.results[0]!.id }, 201);
});

const apunte = (c: Context<AppEnv>, a: { id: number; codigo: string }, detalle: string) =>
  auditar(c, { accion: 'activo.programa', objeto: `activo:${a.id}`, detalle: `${a.codigo}: ${detalle}` });

async function buscarPrograma(c: Context<AppEnv>, activo: number) {
  const p = await c.env.DB.prepare('SELECT id, nombre, retirado FROM activo_programas WHERE id = ? AND activo_id = ?')
    .bind(param(c, 'programa'), activo)
    .first<{ id: number; nombre: string; retirado: string | null }>();
  return p ?? fail(404, 'Ese programa no existe');
}

programas.put('/:id/programas/:programa', async (c) => {
  requirePermiso(c, 'activos.editar');
  const db = c.env.DB;
  const a = await buscarActivo(db, param(c), c.get('user'));
  const p = await buscarPrograma(c, a.id);
  const b = await readOpBody<'putActivosByIdProgramasByPrograma'>(c);
  const datos = leerPrograma(b);
  const retirado = b.retirado === true ? (p.retirado ?? nowStamp().slice(0, 10)) : null;
  await db.batch([
    db
      .prepare(
        `UPDATE activo_programas SET tipo = ?, nombre = ?, referencia = ?, herramienta = ?, acceso = ?, retirado = ?
         WHERE id = ?`,
      )
      .bind(...datos, retirado, p.id),
    apunte(c, a, `${datos[1]}${retirado && !p.retirado ? ', ya no está en la máquina' : ', cambiado'}`),
  ]);
  return reply<'putActivosByIdProgramasByPrograma'>(c, { ok: true });
});

/** Se ha cargado otra versión en la máquina. Las de antes se quedan, por si hay que volver atrás. */
programas.post('/:id/programas/:programa/versiones', async (c) => {
  requirePermiso(c, 'activos.editar');
  const db = c.env.DB;
  const a = await buscarActivo(db, param(c), c.get('user'));
  const p = await buscarPrograma(c, a.id);
  if (p.retirado) fail(409, 'Ese equipo ya no está en la máquina');
  const b = await readOpBody<'postActivosByIdProgramasByProgramaVersiones'>(c);
  const version = await leerVersion(db, a.id, b);
  text(b.motivo, 'por qué se ha cambiado', 300);
  const r = await db
    .prepare(`${INSERTAR} VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (programa_id, version) DO NOTHING`)
    .bind(...version, c.get('user').id, p.id)
    .run();
  if (!r.meta.changes) fail(409, 'Esa versión ya está apuntada');
  await apunte(c, a, `${p.nombre}, versión ${version[0]}`).run();
  return reply<'postActivosByIdProgramasByProgramaVersiones'>(c, { ok: true }, 201);
});

programas.get('/:id/condiciones', async (c) => {
  const a = await buscarActivo(c.env.DB, param(c), c.get('user'));
  const x = await c.env.DB.prepare(
    `SELECT x.regimen, x.horas_dia, x.dias_semana, x.ambiente, x.energias, x.acceso, x.cambiado, u.nombre AS cambiado_por
     FROM activo_condiciones x LEFT JOIN usuarios u ON u.id = x.cambiado_por WHERE x.activo_id = ?`,
  )
    .bind(a.id)
    .first<{
      regimen: keyof typeof REGIMENES;
      horas_dia: number | null;
      dias_semana: number | null;
      ambiente: string;
      energias: string;
      acceso: string;
      cambiado: string;
      cambiado_por: string | null;
    }>();
  return reply<'getActivosByIdCondiciones'>(c, {
    regimen: x?.regimen ?? '',
    horas_dia: x?.horas_dia ?? null,
    dias_semana: x?.dias_semana ?? null,
    ambiente: marcadas(AMBIENTES, JSON.parse(x?.ambiente ?? '[]')),
    energias: marcadas(ENERGIAS, JSON.parse(x?.energias ?? '[]')),
    acceso: x?.acceso ?? '',
    cambiado: x?.cambiado ?? null,
    cambiado_por: x?.cambiado_por ?? null,
  });
});

programas.put('/:id/condiciones', async (c) => {
  requirePermiso(c, 'activos.editar');
  const db = c.env.DB;
  const a = await buscarActivo(db, param(c), c.get('user'));
  const b = await readOpBody<'putActivosByIdCondiciones'>(c);
  const regimen = oneOf(b.regimen, Object.keys(REGIMENES) as (keyof typeof REGIMENES)[], 'Cuánto trabaja');
  await db.batch([
    db
      .prepare(
        `INSERT OR REPLACE INTO activo_condiciones
           (activo_id, regimen, horas_dia, dias_semana, ambiente, energias, acceso, cambiado, cambiado_por)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        a.id,
        regimen,
        optionalNumber(b.horas_dia, 'Horas al día', 0, 24),
        optionalInteger(b.dias_semana, 'Días a la semana', 0, 7),
        JSON.stringify(marcadas(AMBIENTES, b.ambiente)),
        JSON.stringify(marcadas(ENERGIAS, b.energias)),
        optionalText(b.acceso, 300),
        nowStamp(),
        c.get('user').id,
      ),
    auditar(c, { accion: 'activo.condiciones', objeto: `activo:${a.id}`, detalle: a.codigo }),
  ]);
  return reply<'putActivosByIdCondiciones'>(c, { ok: true });
});
