import { Hono } from 'hono';
import type { Context } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { flag, nowStamp, oneOf, optionalId, optionalNumber, optionalText, param, text } from '../../../shared/http.ts';
import { comprobarPasos, evaluar, fechaHora, horasEntre, type Paso } from '../domain/continuidad.ts';

/**
 * Plan de continuidad (ADR 0062): los servicios críticos con su prioridad, objetivos de recuperación, responsable y a
 * quién se avisa, y cada simulacro o ensayo de restauración con su secuencia y lo real frente a los objetivos. Lo
 * gestiona quien gestiona los ajustes. Se monta en /api/continuidad.
 */
export const continuidad = new Hono<AppEnv>();
type C = Context<AppEnv>;

continuidad.use('*', async (c, next) => {
  requirePermiso(c, 'ajustes.gestionar');
  await next();
});

type Servicio = OpResponse<'getContinuidad'>['servicios'][number];
type Simulacion = OpResponse<'getContinuidad'>['simulaciones'][number];

continuidad.get('/', async (c) => {
  const db = c.env.DB;
  const [servicios, simulaciones, ensayos] = await db.batch([
    db.prepare(
      `SELECT s.id, s.nombre, s.criticidad, s.prioridad, s.rpo_horas, s.rto_horas, s.responsable_id,
              u.nombre AS responsable, s.comunicaciones, s.procedimiento, s.activo, s.cambiado,
              (SELECT r.resultado FROM simulaciones_recuperacion r WHERE r.servicio_id = s.id ORDER BY r.id DESC LIMIT 1) AS ultimo_resultado,
              (SELECT r.fin FROM simulaciones_recuperacion r WHERE r.servicio_id = s.id ORDER BY r.id DESC LIMIT 1) AS ultima_simulacion
         FROM servicios_criticos s JOIN usuarios u ON u.id = s.responsable_id
        ORDER BY s.activo DESC, s.prioridad, s.nombre`,
    ),
    db.prepare(
      `SELECT r.id, r.servicio_id, s.nombre AS servicio, r.tipo, r.copia_registro_id, r.inicio, r.fin, r.perdida_horas,
              r.duracion_horas, r.rpo_horas, r.rto_horas, r.datos_utilizables, r.pasos, r.resultado, r.incumple,
              r.conclusiones, r.registrada, u.nombre AS registrada_por
         FROM simulaciones_recuperacion r JOIN servicios_criticos s ON s.id = r.servicio_id
         LEFT JOIN usuarios u ON u.id = r.registrada_por
        ORDER BY r.id DESC LIMIT 50`,
    ),
    // Restauraciones informadas por el programa de copias que aún no son un ensayo.
    db.prepare(
      `SELECT c.id, c.copia, c.resultado, c.creado, c.segundos, c.horas_copia FROM copias_registro c
        WHERE c.operacion = 'restaurar'
          AND NOT EXISTS (SELECT 1 FROM simulaciones_recuperacion r WHERE r.copia_registro_id = c.id)
        ORDER BY c.id DESC LIMIT 20`,
    ),
  ]);
  return reply<'getContinuidad'>(c, {
    servicios: (servicios!.results as Servicio[]).map((s) => ({ ...s, activo: Boolean(s.activo) })),
    simulaciones: (
      simulaciones!.results as (Omit<Simulacion, 'pasos' | 'incumple'> & { pasos: string; incumple: string })[]
    ).map((r) => ({
      ...r,
      datos_utilizables: Boolean(r.datos_utilizables),
      pasos: JSON.parse(r.pasos) as Paso[],
      incumple: r.incumple ? r.incumple.split('\n') : [],
    })),
    restauraciones: ensayos!.results as OpResponse<'getContinuidad'>['restauraciones'],
  });
});

async function datosServicio(c: C, b: Record<string, unknown>) {
  const responsable = optionalId(b.responsable_id, 'Responsable');
  if (responsable === null) fail(400, 'Falta el responsable');
  const p = await c.env.DB.prepare("SELECT id FROM usuarios WHERE id = ? AND tecnica = 0 AND estado_cuenta = 'activa'")
    .bind(responsable)
    .first();
  if (!p) fail(400, 'El responsable tiene que ser una persona con la cuenta activa');
  const horas = (v: unknown, campo: string) => {
    const n = optionalNumber(v, campo, 0.01, 8760);
    if (n === null) fail(400, `Falta ${campo}`);
    return n;
  };
  const prioridad = optionalNumber(b.prioridad, 'La prioridad', 1, 99);
  if (prioridad === null || !Number.isInteger(prioridad)) fail(400, 'La prioridad es un número entero de 1 a 99');
  return {
    nombre: text(b.nombre, 'el nombre del servicio', 100),
    criticidad: oneOf(b.criticidad, ['alta', 'media', 'baja'] as const, 'Criticidad'),
    prioridad,
    rpo_horas: horas(b.rpo_horas, 'el punto de recuperación'),
    rto_horas: horas(b.rto_horas, 'el tiempo de recuperación'),
    responsable_id: responsable,
    comunicaciones: optionalText(b.comunicaciones, 1000),
    procedimiento: optionalText(b.procedimiento, 4000),
  };
}

const unico = (e: unknown) => {
  if (String(e).includes('UNIQUE')) fail(409, 'Ya hay un servicio con ese nombre');
  throw e;
};

continuidad.post('/servicios', async (c) => {
  const s = await datosServicio(c, await readOpBody<'postContinuidadServicios'>(c));
  const u = c.get('user');
  const db = c.env.DB;
  const [r] = await db
    .batch([
      db
        .prepare(
          `INSERT INTO servicios_criticos (nombre, criticidad, prioridad, rpo_horas, rto_horas, responsable_id,
             comunicaciones, procedimiento, cambiado, cambiado_por)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
        )
        .bind(
          s.nombre,
          s.criticidad,
          s.prioridad,
          s.rpo_horas,
          s.rto_horas,
          s.responsable_id,
          s.comunicaciones,
          s.procedimiento,
          nowStamp(),
          u.id,
        ),
      auditar(c, {
        accion: 'continuidad.servicio',
        modulo: 'continuidad',
        detalle: `Alta de «${s.nombre}» (${s.criticidad}, prioridad ${s.prioridad}, RPO ${s.rpo_horas} h, RTO ${s.rto_horas} h)`,
      }),
    ])
    .catch(unico);
  return reply<'postContinuidadServicios'>(c, { id: (r!.results[0] as { id: number }).id }, 201);
});

continuidad.post('/servicios/:id', async (c) => {
  const id = param(c);
  const b = await readOpBody<'postContinuidadServiciosById'>(c);
  const antes = await c.env.DB.prepare('SELECT nombre FROM servicios_criticos WHERE id = ?')
    .bind(id)
    .first<string>('nombre');
  if (antes === null) fail(404, 'No existe ese servicio');
  const s = await datosServicio(c, b);
  const activo = flag(b.activo, true);
  const db = c.env.DB;
  await db
    .batch([
      db
        .prepare(
          `UPDATE servicios_criticos SET nombre = ?, criticidad = ?, prioridad = ?, rpo_horas = ?, rto_horas = ?,
             responsable_id = ?, comunicaciones = ?, procedimiento = ?, activo = ?, cambiado = ?, cambiado_por = ?
           WHERE id = ?`,
        )
        .bind(
          s.nombre,
          s.criticidad,
          s.prioridad,
          s.rpo_horas,
          s.rto_horas,
          s.responsable_id,
          s.comunicaciones,
          s.procedimiento,
          activo,
          nowStamp(),
          c.get('user').id,
          id,
        ),
      auditar(c, {
        accion: 'continuidad.servicio',
        modulo: 'continuidad',
        objeto: `servicio_critico:${id}`,
        detalle: `«${antes}» → «${s.nombre}» (${s.criticidad}, prioridad ${s.prioridad}, RPO ${s.rpo_horas} h, RTO ${s.rto_horas} h${activo ? '' : ', retirado'})`,
      }),
    ])
    .catch(unico);
  return reply<'postContinuidadServiciosById'>(c, { id });
});

interface Restauracion {
  id: number;
  copia: string;
  resultado: 'bien' | 'mal';
  creado: string;
  segundos: number | null;
  horas_copia: number | null;
}

continuidad.post('/simulaciones', async (c) => {
  const b = await readOpBody<'postContinuidadSimulaciones'>(c);
  const db = c.env.DB;
  const servicioId = optionalId(b.servicio_id, 'Servicio');
  const servicio =
    servicioId === null
      ? null
      : await db
          .prepare('SELECT id, nombre, rpo_horas, rto_horas FROM servicios_criticos WHERE id = ? AND activo = 1')
          .bind(servicioId)
          .first<{ id: number; nombre: string; rpo_horas: number; rto_horas: number }>();
  if (!servicio) fail(400, 'Elige un servicio del plan');
  const tipo = oneOf(b.tipo, ['simulacro', 'ensayo_restauracion'] as const, 'Tipo');
  let inicio: string;
  let fin: string;
  let perdida: number;
  let utilizables: boolean;
  let pasos: Paso[];
  let copiaId: number | null = null;
  if (tipo === 'ensayo_restauracion') {
    // Lo medido sale de lo que informó el programa de copias, no de lo que se escribe a mano.
    copiaId = optionalId(b.copia_registro_id, 'Restauración');
    const r = copiaId
      ? await db
          .prepare(
            `SELECT id, copia, resultado, creado, segundos, horas_copia FROM copias_registro
              WHERE id = ? AND operacion = 'restaurar'`,
          )
          .bind(copiaId)
          .first<Restauracion>()
      : null;
    if (!r) fail(400, 'Elige una restauración informada por el programa de copias');
    if (r.segundos === null || r.horas_copia === null)
      fail(400, 'Esa restauración no dice cuánto tardó ni lo vieja que era la copia');
    fin = r.creado;
    inicio = new Date(Date.parse(`${r.creado.replace(' ', 'T')}Z`) - r.segundos * 1000)
      .toISOString()
      .replace('T', ' ')
      .slice(0, 19);
    perdida = r.horas_copia;
    // La restauración compara tabla a tabla lo restaurado con la copia: si salió bien, los datos se pueden usar.
    utilizables = r.resultado === 'bien';
    pasos = [
      { paso: `Restaurar «${r.copia}» en una base de datos vacía`, hora: inicio, resultado: r.resultado, nota: '' },
      { paso: 'Comparar lo restaurado con la copia, tabla a tabla', hora: fin, resultado: r.resultado, nota: '' },
    ];
  } else {
    inicio = fechaHora(b.inicio, 'El inicio');
    fin = fechaHora(b.fin, 'El fin');
    if (fin < inicio) fail(400, 'El fin va después del inicio');
    if (fin > nowStamp()) fail(400, 'Solo se registran simulaciones ya hechas');
    const p = optionalNumber(b.perdida_horas, 'Las horas de datos perdidas', 0, 100_000);
    if (p === null) fail(400, 'Di cuántas horas de datos se habrían perdido');
    perdida = p;
    if (typeof b.datos_utilizables !== 'boolean') fail(400, 'Di si los datos recuperados se pueden usar');
    utilizables = b.datos_utilizables;
    pasos = comprobarPasos(b.pasos, inicio, fin);
  }
  const duracion = horasEntre(inicio, fin);
  const { resultado, incumple } = evaluar(
    { perdida_horas: perdida, duracion_horas: duracion, datos_utilizables: utilizables },
    servicio,
  );
  const conclusiones = optionalText(b.conclusiones, 2000);
  const [ins] = await db
    .batch([
      db
        .prepare(
          `INSERT INTO simulaciones_recuperacion (servicio_id, tipo, copia_registro_id, inicio, fin, perdida_horas,
           duracion_horas, rpo_horas, rto_horas, datos_utilizables, pasos, resultado, incumple, conclusiones, registrada,
           registrada_por)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
        )
        .bind(
          servicio.id,
          tipo,
          copiaId,
          inicio,
          fin,
          perdida,
          duracion,
          servicio.rpo_horas,
          servicio.rto_horas,
          utilizables ? 1 : 0,
          JSON.stringify(pasos),
          resultado,
          incumple.join('\n'),
          conclusiones,
          nowStamp(),
          c.get('user').id,
        ),
      auditar(c, {
        accion: 'continuidad.simulacion',
        modulo: 'continuidad',
        objeto: `servicio_critico:${servicio.id}`,
        detalle: `${tipo === 'simulacro' ? 'Simulacro' : 'Ensayo de restauración'} de «${servicio.nombre}»: ${resultado === 'cumple' ? 'cumple' : 'no cumple'} (${perdida} h perdidas, ${duracion} h)`,
      }),
    ])
    .catch((e: unknown) => {
      if (String(e).includes('UNIQUE')) fail(409, 'Esa restauración ya está registrada como ensayo');
      throw e;
    });
  return reply<'postContinuidadSimulaciones'>(
    c,
    { id: (ins!.results[0] as { id: number }).id, resultado, incumple, duracion_horas: duracion },
    201,
  );
});
