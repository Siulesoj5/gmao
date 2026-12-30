import { Hono } from 'hono';
import type { Context } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { flag, nowStamp, oneOf, optionalId, optionalText, param, text } from '../../../shared/http.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { esModulo } from '../../organizaciones/domain/herencia.ts';
import { VERSION_PLATAFORMA } from '../../version/domain/version.ts';
import {
  comprobarCambio,
  comprobarMantenimiento,
  ESTADOS,
  type Estado,
  NIVEL_MAXIMO,
  plazos,
  type Tipo,
  TIPOS,
} from '../domain/expedientes.ts';

/**
 * Expedientes de soporte (ADR 0066). Quien trabaja en una organización abre los suyos y los ve; quien la administra ve
 * todos los de ella. Quien atiende (el soporte y la administración de la plataforma) ve los expedientes de todas, pero
 * no los datos de las organizaciones: para eso sigue necesitando un acceso autorizado. Las notas internas solo las ve
 * quien atiende. Se monta en /api/expedientes.
 */
export const expedientes = new Hono<AppEnv>();
type C = Context<AppEnv>;

/** Quien atiende los expedientes: el soporte y la administración de la plataforma. */
export const atiende = (u: Pick<SessionUser, 'rol'>): boolean => u.rol === 'soporte' || u.rol === 'plataforma';

/** Los expedientes que ve la persona, como condición SQL sobre `e`. */
function visibles(u: SessionUser): string {
  if (atiende(u)) return '1 = 1';
  if (tiene(u, 'usuarios.gestionar')) return `e.organizacion_id = ${orgDe(u)}`;
  return `e.organizacion_id = ${orgDe(u)} AND e.abierto_por = ${u.id}`;
}

const puedeAbrir = (u: SessionUser) => !u.tecnica && !u.soporte && (atiende(u) || u.rol_aqui !== 'consulta');

type Fila = OpResponse<'getExpedientes'>[number];
const COLUMNAS = `e.id, e.organizacion_id, o.nombre AS organizacion, e.tipo, e.titulo, e.prioridad, e.estado, e.modulo,
  e.version, e.entorno, e.ambito, e.clase, e.abierto_por AS abierto_por_id, ab.nombre AS abierto_por, e.asignado_id,
  asg.nombre AS asignado, e.nivel, e.problema_id, e.vence_respuesta, e.vence_resolucion, e.respondido, e.resuelto,
  e.cerrado, e.creado, e.actualizado`;
const DESDE = `expedientes e JOIN organizaciones o ON o.id = e.organizacion_id JOIN usuarios ab ON ab.id = e.abierto_por
  LEFT JOIN usuarios asg ON asg.id = e.asignado_id`;

const conVencimiento = <
  T extends { estado: string; respondido: string | null; vence_respuesta: string; vence_resolucion: string },
>(
  e: T,
  ahora = nowStamp(),
) => {
  const vivo = e.estado !== 'resuelto' && e.estado !== 'cerrado';
  return {
    ...e,
    fuera_de_plazo: vivo && (ahora > e.vence_resolucion || (!e.respondido && ahora > e.vence_respuesta)),
  };
};

expedientes.get('/', async (c) => {
  const u = c.get('user');
  const estado = c.req.query('estado');
  const filtro = estado && (ESTADOS as readonly string[]).includes(estado) ? ' AND e.estado = ?' : '';
  const q = c.env.DB.prepare(
    `SELECT ${COLUMNAS} FROM ${DESDE} WHERE ${visibles(u)}${filtro} ORDER BY e.estado = 'cerrado', e.prioridad, e.id DESC LIMIT 200`,
  );
  const { results } = await (filtro ? q.bind(estado) : q).all<Omit<Fila, 'fuera_de_plazo'>>();
  return reply<'getExpedientes'>(
    c,
    results.map((e) => conVencimiento(e)),
  );
});

expedientes.get('/conocimiento', async (c) => {
  // Lo aprendido, para todos: sin la organización, sin quién ni la descripción.
  const { results } = await c.env.DB.prepare(
    `SELECT id, tipo, titulo, modulo, solucion, causa_raiz, resuelto FROM expedientes
      WHERE conocimiento = 1 AND estado IN ('resuelto', 'cerrado') ORDER BY resuelto DESC LIMIT 100`,
  ).all<OpResponse<'getExpedientesConocimiento'>[number]>();
  return reply<'getExpedientesConocimiento'>(c, results);
});

async function cargar(c: C, id: number) {
  const u = c.get('user');
  const e = await c.env.DB.prepare(
    `SELECT ${COLUMNAS}, e.descripcion, e.causa_raiz, e.solucion, e.correccion, e.conocimiento
       FROM ${DESDE} WHERE e.id = ? AND ${visibles(u)}`,
  )
    .bind(id)
    .first<
      Omit<OpResponse<'getExpedientesById'>, 'entradas' | 'fuera_de_plazo' | 'conocimiento'> & { conocimiento: number }
    >();
  if (!e) fail(404, 'No existe ese expediente');
  return e;
}

expedientes.get('/:id', async (c) => {
  const u = c.get('user');
  const e = await cargar(c, param(c));
  const { results } = await c.env.DB.prepare(
    `SELECT x.id, x.tipo, x.texto, x.usuario_id, us.nombre AS usuario, x.creado FROM expediente_entradas x
       LEFT JOIN usuarios us ON us.id = x.usuario_id
      WHERE x.expediente_id = ?${atiende(u) ? '' : " AND x.tipo <> 'interna'"} ORDER BY x.id`,
  )
    .bind(e.id)
    .all<OpResponse<'getExpedientesById'>['entradas'][number]>();
  return reply<'getExpedientesById'>(c, {
    ...conVencimiento(e),
    conocimiento: Boolean(e.conocimiento),
    entradas: results,
  });
});

const entrada = (c: C, id: number, tipo: string, textoEntrada: string, ahora: string) =>
  c.env.DB.prepare(
    'INSERT INTO expediente_entradas (expediente_id, tipo, texto, usuario_id, creado) VALUES (?, ?, ?, ?, ?)',
  ).bind(id, tipo, textoEntrada, c.get('user').id, ahora);

/** Avisa a quien atiende (el asignado, o todos si no hay) o a quien lo abrió. */
async function avisar(c: C, para: 'soporte' | number, textoAviso: string, id: number) {
  const db = c.env.DB;
  let ids: number[];
  if (para === 'soporte') {
    const e = await db
      .prepare('SELECT asignado_id FROM expedientes WHERE id = ?')
      .bind(id)
      .first<number | null>('asignado_id');
    ids = e
      ? [e]
      : (
          await db
            .prepare(
              "SELECT id FROM usuarios WHERE rol IN ('soporte', 'plataforma') AND estado_cuenta = 'activa' AND tecnica = 0",
            )
            .all<{ id: number }>()
        ).results.map((r) => r.id);
  } else ids = [para];
  return sentenciasNotificar(db, {
    tipo: 'expediente',
    texto: textoAviso,
    enlace: `/soporte/${id}`,
    para: ids,
    salvo: c.get('user').id,
  });
}

expedientes.post('/', async (c) => {
  const u = c.get('user');
  if (!puedeAbrir(u)) fail(403, 'No puedes abrir expedientes');
  const b = await readOpBody<'postExpedientes'>(c);
  const tipo = oneOf(b.tipo, TIPOS, 'Tipo') as Tipo;
  if (tipo === 'mantenimiento' && !atiende(u))
    fail(403, 'Las intervenciones técnicas las apunta quien atiende la plataforma');
  const ambito = optionalText(b.ambito, 40);
  const clase = optionalText(b.clase, 40);
  comprobarMantenimiento(tipo, ambito, clase);
  const prioridad = Number(b.prioridad);
  if (![1, 2, 3, 4].includes(prioridad)) fail(400, 'La prioridad va de 1 (urgente) a 4 (baja)');
  const modulo = optionalText(b.modulo, 40);
  if (modulo && !esModulo(modulo)) fail(400, 'Ese módulo no existe');
  const titulo = text(b.titulo, 'el título', 200);
  const descripcion = optionalText(b.descripcion, 4000);
  const ahora = new Date();
  const p = plazos(prioridad as 1 | 2 | 3 | 4, ahora);
  const sello = nowStamp(ahora);
  const db = c.env.DB;
  // Quien atiende y no está dentro de una organización lo apunta en la raíz: la propia plataforma.
  const organizacion =
    orgDe(u) ||
    ((await db
      .prepare('SELECT id FROM organizaciones WHERE padre_id IS NULL ORDER BY id LIMIT 1')
      .first<number>('id')) ??
      fail(409, 'No hay ninguna organización'));
  const [ins] = await db.batch([
    db
      .prepare(
        `INSERT INTO expedientes (organizacion_id, tipo, titulo, descripcion, prioridad, modulo, version, entorno, ambito,
           clase, abierto_por, vence_respuesta, vence_resolucion, creado, actualizado)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      )
      .bind(
        organizacion,
        tipo,
        titulo,
        descripcion,
        prioridad,
        modulo,
        VERSION_PLATAFORMA,
        u.org?.entorno ?? 'produccion',
        ambito,
        clase,
        u.id,
        p.respuesta,
        p.resolucion,
        sello,
        sello,
      ),
    auditar(c, {
      accion: 'expediente.abrir',
      modulo: 'soporte',
      organizacion_id: organizacion,
      detalle: `${tipo}, prioridad ${prioridad}: «${titulo}»`,
    }),
  ]);
  const id = (ins!.results[0] as { id: number }).id;
  if (!atiende(u))
    await db.batch(await avisar(c, 'soporte', `Expediente nuevo (${tipo}, prioridad ${prioridad}): ${titulo}`, id));
  return reply<'postExpedientes'>(c, { id }, 201);
});

expedientes.post('/:id/entradas', async (c) => {
  const u = c.get('user');
  const e = await cargar(c, param(c));
  const b = await readOpBody<'postExpedientesByIdEntradas'>(c);
  const tipo = oneOf(b.tipo, ['mensaje', 'interna', 'evidencia'] as const, 'Tipo');
  if (tipo === 'interna' && !atiende(u)) fail(403, 'Las notas internas son del soporte');
  if (e.estado === 'cerrado') fail(409, 'El expediente está cerrado');
  const texto = text(b.texto, 'el texto', 4000);
  const ahora = nowStamp();
  const db = c.env.DB;
  const primera = atiende(u) && tipo !== 'interna' && !e.respondido;
  await db.batch([
    entrada(c, e.id, tipo, texto, ahora),
    db
      .prepare(`UPDATE expedientes SET actualizado = ?${primera ? ', respondido = ?' : ''} WHERE id = ?`)
      .bind(...(primera ? [ahora, ahora, e.id] : [ahora, e.id])),
    ...(tipo === 'interna'
      ? []
      : await avisar(
          c,
          atiende(u) ? e.abierto_por_id : 'soporte',
          `Novedad en el expediente ${e.id}: ${e.titulo}`,
          e.id,
        )),
  ]);
  return reply<'postExpedientesByIdEntradas'>(c, { id: e.id }, 201);
});

expedientes.post('/:id/estado', async (c) => {
  const u = c.get('user');
  const e = await cargar(c, param(c));
  const b = await readOpBody<'postExpedientesByIdEstado'>(c);
  const a = oneOf(b.estado, ESTADOS, 'Estado') as Estado;
  const solucion = optionalText(b.solucion, 4000) || e.solucion;
  const causa = optionalText(b.causa_raiz, 2000) || e.causa_raiz;
  // Quien abrió el expediente y no atiende solo puede reabrirlo o darlo por cerrado.
  const deSoporte = atiende(u);
  if (!deSoporte && e.abierto_por_id !== u.id && !tiene(u, 'usuarios.gestionar')) fail(403, 'No es tu expediente');
  comprobarCambio(e.tipo as Tipo, e.estado as Estado, a, deSoporte, { solucion, causa_raiz: causa });
  const motivo = optionalText(b.motivo, 1000);
  const ahora = nowStamp();
  const db = c.env.DB;
  const conocimiento =
    deSoporte && a === 'resuelto' && b.conocimiento !== undefined ? flag(b.conocimiento, false) : null;
  await db.batch([
    db
      .prepare(
        `UPDATE expedientes SET estado = ?, actualizado = ?, solucion = ?, causa_raiz = ?, correccion = COALESCE(?, correccion),
           resuelto = CASE WHEN ? = 'resuelto' THEN ? WHEN ? IN ('en_curso', 'en_espera') THEN NULL ELSE resuelto END,
           cerrado = CASE WHEN ? = 'cerrado' THEN ? ELSE cerrado END,
           conocimiento = COALESCE(?, conocimiento)
         WHERE id = ?`,
      )
      .bind(
        a,
        ahora,
        solucion,
        causa,
        b.correccion === undefined ? null : optionalText(b.correccion, 300),
        a,
        ahora,
        a,
        a,
        ahora,
        conocimiento,
        e.id,
      ),
    entrada(c, e.id, 'estado', `${e.estado} → ${a}${motivo ? `: ${motivo}` : ''}`, ahora),
    auditar(c, {
      accion: 'expediente.estado',
      modulo: 'soporte',
      objeto: `expediente:${e.id}`,
      organizacion_id: e.organizacion_id,
      detalle: `${e.estado} → ${a}`,
      motivo,
    }),
    ...(await avisar(
      c,
      deSoporte ? e.abierto_por_id : 'soporte',
      `El expediente ${e.id} pasa a ${a.replace('_', ' ')}: ${e.titulo}`,
      e.id,
    )),
  ]);
  return reply<'postExpedientesByIdEstado'>(c, { id: e.id, estado: a });
});

expedientes.post('/:id/asignar', async (c) => {
  const u = c.get('user');
  if (!atiende(u)) fail(403, 'Asigna quien atiende los expedientes');
  const e = await cargar(c, param(c));
  const b = await readOpBody<'postExpedientesByIdAsignar'>(c);
  const quien = optionalId(b.asignado_id, 'Persona');
  if (quien === null) fail(400, 'Di a quién se asigna');
  const p = await c.env.DB.prepare(
    "SELECT nombre FROM usuarios WHERE id = ? AND rol IN ('soporte', 'plataforma') AND estado_cuenta = 'activa' AND tecnica = 0",
  )
    .bind(quien)
    .first<string>('nombre');
  if (p === null) fail(400, 'Solo se asigna a quien atiende los expedientes');
  const ahora = nowStamp();
  const db = c.env.DB;
  await db.batch([
    db.prepare('UPDATE expedientes SET asignado_id = ?, actualizado = ? WHERE id = ?').bind(quien, ahora, e.id),
    entrada(c, e.id, 'asignacion', `Asignado a ${p}`, ahora),
    ...(await avisar(c, quien, `Te han asignado el expediente ${e.id}: ${e.titulo}`, e.id)),
  ]);
  return reply<'postExpedientesByIdAsignar'>(c, { id: e.id });
});

expedientes.post('/:id/escalar', async (c) => {
  const u = c.get('user');
  if (!atiende(u)) fail(403, 'Escala quien atiende los expedientes');
  const e = await cargar(c, param(c));
  const b = await readOpBody<'postExpedientesByIdEscalar'>(c);
  const motivo = text(b.motivo, 'el motivo', 1000);
  if (e.nivel >= NIVEL_MAXIMO) fail(409, `Ya está en el nivel ${NIVEL_MAXIMO}, el último`);
  if (e.estado === 'resuelto' || e.estado === 'cerrado') fail(409, 'Un expediente resuelto no se escala');
  const problema = optionalId(b.problema_id, 'Problema');
  if (problema !== null) {
    const ok = await c.env.DB.prepare("SELECT 1 FROM expedientes WHERE id = ? AND tipo = 'problema' AND id <> ?")
      .bind(problema, e.id)
      .first();
    if (!ok) fail(400, 'Eso no es un expediente de problema');
  }
  const ahora = nowStamp();
  const db = c.env.DB;
  await db.batch([
    db
      .prepare(
        'UPDATE expedientes SET nivel = nivel + 1, problema_id = COALESCE(?, problema_id), actualizado = ? WHERE id = ?',
      )
      .bind(problema, ahora, e.id),
    entrada(c, e.id, 'escalado', `Al nivel ${e.nivel + 1}: ${motivo}`, ahora),
    auditar(c, {
      accion: 'expediente.escalar',
      modulo: 'soporte',
      objeto: `expediente:${e.id}`,
      organizacion_id: e.organizacion_id,
      detalle: `Nivel ${e.nivel} → ${e.nivel + 1}`,
      motivo,
    }),
  ]);
  return reply<'postExpedientesByIdEscalar'>(c, { id: e.id, nivel: e.nivel + 1 });
});

/**
 * Tarea programada: avisa una vez de cada expediente vivo que se pasa de plazo, a quien lo tiene o a quien atiende.
 */
export async function revisarExpedientes(db: D1Database, ahora: Date): Promise<number> {
  const sello = nowStamp(ahora);
  const { results } = await db
    .prepare(
      `SELECT id, titulo, asignado_id, respondido, vence_respuesta, vence_resolucion FROM expedientes
        WHERE estado NOT IN ('resuelto', 'cerrado') AND (vence_resolucion < ?1 OR (respondido IS NULL AND vence_respuesta < ?1))`,
    )
    .bind(sello)
    .all<{
      id: number;
      titulo: string;
      asignado_id: number | null;
      respondido: string | null;
      vence_respuesta: string;
      vence_resolucion: string;
    }>();
  if (!results.length) return 0;
  const atienden = (
    await db
      .prepare(
        "SELECT id FROM usuarios WHERE rol IN ('soporte', 'plataforma') AND estado_cuenta = 'activa' AND tecnica = 0",
      )
      .all<{ id: number }>()
  ).results.map((r) => r.id);
  const lote = results.flatMap((e) => {
    const hito = sello > e.vence_resolucion ? 'resolucion' : 'respuesta';
    const para = e.asignado_id ? [e.asignado_id] : atienden;
    if (!para.length) return [];
    return sentenciasNotificar(db, {
      tipo: 'expediente',
      texto: `Expediente ${e.id} fuera de plazo de ${hito === 'resolucion' ? 'resolución' : 'primera respuesta'}: ${e.titulo}`,
      enlace: `/soporte/${e.id}`,
      para,
      clave: `expediente:${e.id}:${hito}`,
    });
  });
  if (!lote.length) return 0;
  const r = await db.batch(lote);
  return r.reduce((n, x) => n + Number(x.meta.changes ?? 0), 0);
}
