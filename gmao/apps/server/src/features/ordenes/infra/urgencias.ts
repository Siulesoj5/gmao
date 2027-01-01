import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { oneOf, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { buscarActivo } from '../../activos/infra/d1-repo.ts';
import { faltasEnMaquina } from '../../habilitaciones/infra/comprobar.ts';
import { comprobarEspecialidad } from '../../maestros/infra/http.ts';
import { rolesCon, sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { modalidadPara } from '../domain/cierre.ts';
import { cuandoFue, REVISIONES } from '../domain/urgencia.ts';
import { puedeVer } from './acceso.ts';
import { laboralesDe, type NuevaOrden, sentenciasCrearOrden } from './crear.ts';
import { buscarOrden, esAyudante, pideSeguridad } from './d1-repo.ts';
import { sentenciaFijarDocumentos } from './seguimiento.ts';

/**
 * Urgencias que se atienden antes de abrir la orden porque no podían esperar. Se apuntan después, con lo que pasó de
 * verdad y cuándo, y las revisa otra persona antes de cerrar la orden. Apuntarla no da permiso para nada: si se trabajó
 * sin la seguridad que pide la máquina, o sin la habilitación, se dice y quien revisa lo ve lo primero.
 * Se monta en /api/urgencias; `{id}` es el número de la orden.
 */
export const urgencias = new Hono<AppEnv>();

type Urgencia = NonNullable<OpResponse<'getUrgenciasById'>['urgencia']>;

const leer = (db: D1Database, orden: number) =>
  db
    .prepare(
      `SELECT x.motivo, x.medidas, x.segura, x.sin_seguridad, x.le_faltaba, x.empezo, x.acabo, x.registrada,
         x.registrada_por, r.nombre AS registra, x.resultado, x.comentario, x.revisada, x.revisada_por, v.nombre AS revisa
       FROM orden_urgencias x LEFT JOIN usuarios r ON r.id = x.registrada_por
         LEFT JOIN usuarios v ON v.id = x.revisada_por WHERE x.orden_id = ?`,
    )
    .bind(orden)
    .first<Omit<Urgencia, 'puede_revisar'>>();

/** Cuándo acabó de verdad, para el fin de la orden. Null si no es una urgencia o no se dijo. */
export const finDeUrgencia = (db: D1Database, orden: number) =>
  db.prepare('SELECT acabo FROM orden_urgencias WHERE orden_id = ?').bind(orden).first<string>('acabo');

/** Una urgencia no se cierra sin revisar. */
export async function exigirRevisada(db: D1Database, orden: number): Promise<void> {
  const falta = await db
    .prepare("SELECT 1 FROM orden_urgencias WHERE orden_id = ? AND resultado = ''")
    .bind(orden)
    .first();
  if (falta) fail(409, 'Se atendió antes de abrir la orden: falta que la revise otra persona');
}

/** ¿Hay otra persona en la organización que la pueda revisar? En un taller de una sola persona, la revisa ella misma. */
async function hayOtra(db: D1Database, org: number, usuario: number): Promise<boolean> {
  const n = await db
    .prepare(
      `SELECT 1 FROM relaciones r JOIN usuarios u ON u.id = r.usuario_id
       WHERE r.organizacion_id = ? AND r.estado = 'activa' AND (r.hasta IS NULL OR r.hasta > datetime('now'))
         AND u.activo = 1 AND u.tecnica = 0 AND u.id <> ? AND r.rol IN (SELECT value FROM json_each(?)) LIMIT 1`,
    )
    .bind(org, usuario, JSON.stringify(rolesCon('ordenes.planificar')))
    .first();
  return Boolean(n);
}

urgencias.post('/', async (c) => {
  requirePermiso(c, 'ordenes.ejecutar');
  const u = c.get('user');
  const db = c.env.DB;
  const org = orgDe(u);
  const b = await readOpBody<'postUrgencias'>(c);
  const activo = await buscarActivo(db, Number(b.activo_id) || fail(400, 'Elige la máquina'), u);
  if (activo.estado === 'baja') fail(409, 'Esa máquina está de baja');
  const { empezo, acabo } = cuandoFue(b);
  const titulo = text(b.titulo, 'qué pasaba', 160);
  const motivo = text(b.motivo, 'por qué no podía esperar', 1000);
  const medidas = text(b.medidas, 'qué se hizo para que no hubiera peligro', 1000);
  const pide = await pideSeguridad(db, activo.id);
  const segura = b.segura !== false;
  if (pide && typeof b.segura !== 'boolean') fail(400, 'Di si se consignó la máquina y se llevaban los EPI');
  const sinSeguridad = !segura ? text(b.sin_seguridad, 'por qué no se consignó', 1000) : '';
  const faltas = (await faltasEnMaquina(db, activo.id, [u.id], empezo.slice(0, 10))).get(u.id) ?? [];
  const parada = b.sigue_parada === true;
  const orden: NuevaOrden = {
    ...{ activo_id: activo.id, tipo: 'correctiva', prioridad: 1, estado: 'en_curso', titulo },
    ...{ descripcion: optionalText(b.descripcion, 4000), riesgo: b.riesgo === true },
    especialidad: await comprobarEspecialidad(db, b.especialidad),
    ...{ solicitante_id: u.id, asignado_id: u.id, horas_uso_fallo: activo.horas_uso },
    ...{ modalidad: modalidadPara('correctiva', undefined, 1), maquina_parada: parada },
    comentario: 'Apuntada después de atenderla',
  };
  const id = '(SELECT MAX(id) FROM ordenes)';
  const mal = [!segura ? 'sin consignar' : '', faltas.length ? 'sin habilitación' : ''].filter(Boolean);
  const [creada] = await db.batch<{ id: number }>([
    ...sentenciasCrearOrden(db, orden, await laboralesDe(db, { tipo: 'correctiva', activo_id: activo.id })),
    // La avería es de cuando pasó, no de cuando se apunta: de ahí salen los tiempos de respuesta y la fiabilidad.
    db.prepare(`UPDATE ordenes SET creada = ?1, inicio = ?1 WHERE id = ${id}`).bind(empezo),
    db
      .prepare(
        `INSERT INTO orden_urgencias (orden_id, motivo, medidas, segura, sin_seguridad, le_faltaba, empezo, acabo,
           registrada_por) VALUES (${id}, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(motivo, medidas, segura ? 1 : 0, sinSeguridad, faltas.join(', '), empezo, acabo, u.id),
  ]);
  const numero = creada!.results[0]!.id;
  await db.batch([
    sentenciaFijarDocumentos(db, numero, activo.id, org),
    auditar(c, {
      accion: 'urgencias.apuntar',
      modulo: 'ordenes',
      objeto: `orden:${numero}`,
      detalle: [titulo, ...mal].join('. '),
      motivo,
    }),
    ...sentenciasNotificar(db, {
      ...{ para: 'ordenes.planificar', organizacion: org, tipo: 'averia_urgente', salvo: u.id },
      texto:
        `Urgencia ya atendida en ${activo.codigo}, por revisar${mal.length ? ` (${mal.join(' y ')})` : ''}: ${titulo}`.slice(
          0,
          300,
        ),
      enlace: `/ordenes/${numero}`,
      clave: `averia:${numero}`,
    }),
    ...sentenciasNotificar(db, {
      para: [...new Set([activo.responsable_id, parada ? activo.operativo_id : null])].filter((x) => x !== null),
      ...{ organizacion: org, tipo: 'averia_urgente', salvo: u.id },
      texto: `Urgencia ya atendida en ${activo.codigo}: ${titulo}`.slice(0, 300),
      enlace: `/ordenes/${numero}`,
      clave: `averia:${numero}`,
    }),
  ]);
  return reply<'postUrgencias'>(c, { id: numero }, 201);
});

urgencias.get('/:id', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const o = await buscarOrden(db, param(c), u);
  if (!(await puedeVer(c, o))) fail(404, 'Esa orden no existe');
  const x = await leer(db, o.id);
  const suya = x !== null && (x.registrada_por === u.id || o.asignado_id === u.id);
  const puede_revisar =
    x?.resultado === '' && tiene(u, 'ordenes.planificar') && (!suya || !(await hayOtra(db, orgDe(u), u.id)));
  return reply<'getUrgenciasById'>(c, { urgencia: x && { ...x, puede_revisar } });
});

urgencias.post('/:id/revision', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const u = c.get('user');
  const db = c.env.DB;
  const o = await buscarOrden(db, param(c), u);
  const x = (await leer(db, o.id)) ?? fail(404, 'Esa orden no se atendió de urgencia');
  if (x.resultado) fail(409, 'Ya está revisada');
  const suya = x.registrada_por === u.id || o.asignado_id === u.id || (await esAyudante(db, o.id, u.id));
  if (suya && (await hayOtra(db, orgDe(u), u.id))) fail(403, 'La atendiste tú: la revisa otra persona');
  const b = await readOpBody<'postUrgenciasByIdRevision'>(c);
  const resultado = oneOf(b.resultado, REVISIONES, 'Qué se ve');
  const comentario = optionalText(b.comentario, 1000);
  if (!comentario && (resultado !== 'bien' || !x.segura || x.le_faltaba))
    fail(400, 'Explica qué se ha visto y qué se va a hacer');
  await db.batch([
    exigir(db, "(SELECT resultado FROM orden_urgencias WHERE orden_id = ?) = ''", o.id),
    db
      .prepare(
        `UPDATE orden_urgencias SET resultado = ?, comentario = ?, revisada = datetime('now'), revisada_por = ?
         WHERE orden_id = ?`,
      )
      .bind(resultado, comentario, u.id, o.id),
    auditar(c, {
      ...{ accion: 'urgencias.revisar', modulo: 'ordenes', objeto: `orden:${o.id}` },
      ...{ detalle: resultado, motivo: comentario },
    }),
    ...(x.registrada_por === null
      ? []
      : sentenciasNotificar(db, {
          ...{ para: [x.registrada_por], tipo: 'conversacion', salvo: u.id, enlace: `/ordenes/${o.id}` },
          texto: `Revisada la urgencia que atendiste en ${o.activo_codigo}${comentario ? `: ${comentario}` : ''}`.slice(
            0,
            300,
          ),
        })),
  ]);
  return reply<'postUrgenciasByIdRevision'>(c, { ok: true });
});
