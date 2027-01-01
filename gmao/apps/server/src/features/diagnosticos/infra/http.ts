import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, filtroActivos, orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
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
import { exigir } from '../../../shared/simultaneo.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { buscarActivo } from '../../activos/infra/d1-repo.ts';
import { comprobarParaMedir } from '../../instrumentos/infra/consultas.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { crearOrden } from '../../ordenes/infra/crear.ts';
import { comprobarProveedor } from '../../proveedores/infra/http.ts';
import { CONFIANZAS, MAX_MEDIDAS, type Medida, nivelDe, RESULTADOS, TECNICAS } from '../domain/diagnostico.ts';

/**
 * Informes de especialistas sobre el estado de una máquina: lo que se ha visto, lo que se cree que pasa y lo que se
 * espera. El informe propone; quien planifica decide. Se monta en /api/diagnosticos.
 */
export const diagnosticos = new Hono<AppEnv>();
diagnosticos.use('*', conPermiso('preventivo.ver'));

const hoy = () => new Date().toISOString().slice(0, 10);
const COLUMNAS = `d.id, d.activo_id, a.codigo || ' ' || a.nombre AS activo, d.tecnica, d.fecha, d.resultado, d.observacion,
  d.orden_id, d.decision, d.anulado, d.creado`;
const DESDE = 'FROM diagnosticos d JOIN activos a ON a.id = d.activo_id';
const POR_DECIDIR = "d.resultado <> 'bien' AND d.decidido IS NULL AND d.anulado IS NULL";

type Resumen = OpResponse<'getDiagnosticos'>['lista'][number];
type Ficha = Omit<OpResponse<'getDiagnosticosById'>, 'medidas' | 'puede_decidir' | 'puede_anular'>;
type FilaMedida = Medida & { id: number; nombre: string; unidad: string; punto_id: number | null };

diagnosticos.get('/', async (c) => {
  const u = c.get('user');
  const activo = Number(c.req.query('activo_id')) || null;
  const t = c.req.query('tecnica');
  const tecnica = t ? oneOf(t, TECNICAS, 'Técnica') : null;
  const db = c.env.DB;
  const donde = `d.organizacion_id = ? AND ${filtroActivos(u)} AND (? IS NULL OR d.activo_id = ?)`;
  const { results } = await db
    .prepare(
      `SELECT ${COLUMNAS} ${DESDE} WHERE ${donde} AND (? IS NULL OR d.tecnica = ?)
         ${c.req.query('por_decidir') ? `AND ${POR_DECIDIR}` : ''}
       ORDER BY d.fecha DESC, d.id DESC LIMIT 200`,
    )
    .bind(orgDe(u), activo, activo, tecnica, tecnica)
    .all<Resumen>();
  const n = await db
    .prepare(`SELECT COUNT(*) AS n ${DESDE} WHERE ${donde} AND ${POR_DECIDIR}`)
    .bind(orgDe(u), activo, activo)
    .first<{ n: number }>();
  return reply<'getDiagnosticos'>(c, { por_decidir: n?.n ?? 0, lista: results });
});

async function buscar(db: D1Database, id: number, u: SessionUser): Promise<Ficha> {
  return (
    (await db
      .prepare(
        `SELECT ${COLUMNAS}, d.metodo, d.carga_pct, d.velocidad_rpm, d.condiciones, d.especialista, d.diagnostico,
           d.pronostico, d.horizonte_dias, d.confianza, d.recomendacion, d.decision_motivo, d.decidido, d.anulado_motivo,
           i.codigo AS instrumento, p.nombre AS proveedor, x.nombre AS usuario, y.nombre AS decidido_por
         ${DESDE} LEFT JOIN instrumentos i ON i.id = d.instrumento_id LEFT JOIN proveedores p ON p.id = d.proveedor_id
         LEFT JOIN usuarios x ON x.id = d.usuario_id LEFT JOIN usuarios y ON y.id = d.decidido_por_id
         WHERE d.id = ? AND d.organizacion_id = ? AND ${filtroActivos(u)}`,
      )
      .bind(id, orgDe(u))
      .first<Ficha>()) ?? fail(404, 'Ese informe no existe')
  );
}

const medidasDe = async (db: D1Database, id: number) =>
  (
    await db
      .prepare(
        `SELECT id, nombre, valor, unidad, sentido, alerta, alarma, punto_id FROM diagnostico_medidas
         WHERE diagnostico_id = ? ORDER BY id`,
      )
      .bind(id)
      .all<FilaMedida>()
  ).results;

/** Un informe con sus medidas y, de cada una, lo que salió la vez anterior en la misma máquina con la misma técnica. */
diagnosticos.get('/:id', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const d = await buscar(db, param(c), u);
  const [medidas, previas] = await Promise.all([
    medidasDe(db, d.id),
    db
      .prepare(
        `SELECT m.nombre, m.unidad, m.valor, d.fecha FROM diagnosticos d JOIN diagnostico_medidas m ON m.diagnostico_id = d.id
         WHERE d.activo_id = ?1 AND d.tecnica = ?2 AND d.anulado IS NULL AND (d.fecha < ?3 OR (d.fecha = ?3 AND d.id < ?4))
         ORDER BY d.fecha DESC, d.id DESC LIMIT 400`,
      )
      .bind(d.activo_id, d.tecnica, d.fecha, d.id)
      .all<{ nombre: string; unidad: string; valor: number; fecha: string }>(),
  ]);
  const vivo = !d.anulado;
  return reply<'getDiagnosticosById'>(c, {
    ...d,
    medidas: medidas.map((m) => {
      const antes = previas.results.find((p) => p.nombre === m.nombre && p.unidad === m.unidad);
      return { ...m, nivel: nivelDe(m), antes: antes ? { valor: antes.valor, fecha: antes.fecha } : null };
    }),
    puede_decidir: vivo && !d.decidido && tiene(u, 'ordenes.planificar'),
    puede_anular: vivo && !d.decidido && tiene(u, 'preventivo.gestionar'),
  });
});

interface Punto {
  id: number;
  nombre: string;
  magnitud: string;
  unidad: string;
  sentido: 'sube' | 'baja';
  valor_alerta: number | null;
  valor_alarma: number;
}

/** Las medidas que llegan. Las de un punto de la máquina toman su nombre, su unidad y sus límites. */
async function leerMedidas(db: D1Database, v: unknown, activoId: number) {
  const lista = Array.isArray(v) ? (v as Record<string, unknown>[]) : [];
  if (lista.length > MAX_MEDIDAS) fail(400, `Como mucho, ${MAX_MEDIDAS} medidas`);
  const ids = lista.map((m) => optionalId(m.punto_id, 'Punto de medida'));
  const conPunto = ids.filter((x) => x !== null);
  if (new Set(conPunto).size !== conPunto.length) fail(400, 'Hay un punto de medida repetido');
  const { results } = await db
    .prepare(
      `SELECT p.id, p.nombre, p.magnitud, m.unidad, p.sentido, p.valor_alerta, p.valor_alarma
       FROM puntos_medida p JOIN magnitudes m ON m.codigo = p.magnitud
       WHERE p.activo_id = ? AND p.activo = 1 AND p.id IN (SELECT value FROM json_each(?))`,
    )
    .bind(activoId, JSON.stringify(conPunto))
    .all<Punto>();
  return lista.map((m, i) => {
    const valor = optionalNumber(m.valor, 'Valor', -1e9, 1e9) ?? fail(400, 'Falta el valor de una medida');
    if (ids[i] !== null) {
      const p = results.find((x) => x.id === ids[i]) ?? fail(400, 'Ese punto de medida no es de esta máquina');
      return {
        ...{ valor, nombre: p.nombre, unidad: p.unidad, sentido: p.sentido, magnitud: p.magnitud },
        ...{ alerta: p.valor_alerta, alarma: p.valor_alarma, punto_id: p.id },
      };
    }
    const sentido = oneOf(m.sentido ?? 'sube', ['sube', 'baja'] as const, 'Sentido');
    const alerta = optionalNumber(m.alerta, 'Alerta', -1e9, 1e9);
    const alarma = optionalNumber(m.alarma, 'Alarma', -1e9, 1e9);
    if (alerta !== null && alarma !== null && (sentido === 'sube' ? alerta > alarma : alerta < alarma))
      fail(400, 'La alerta tiene que llegar antes que la alarma');
    return {
      ...{ valor, sentido, alerta, alarma, punto_id: null, magnitud: '' },
      ...{ nombre: text(m.nombre, 'qué se ha medido', 120), unidad: optionalText(m.unidad, 20) },
    };
  });
}

diagnosticos.post('/', async (c) => {
  requirePermiso(c, 'preventivo.medir');
  const u = c.get('user');
  const db = c.env.DB;
  const b = await readOpBody<'postDiagnosticos'>(c);
  const activo = await buscarActivo(db, Number(b.activo_id) || fail(400, 'Elige la máquina'), u);
  const fecha = isoDate(b.fecha) ?? fail(400, 'Fecha no válida');
  if (fecha > hoy()) fail(400, 'La fecha no puede ser futura');
  const pronostico = optionalText(b.pronostico, 2000);
  const horizonte = optionalInteger(b.horizonte_dias, 'En cuántos días', 1, 3650);
  const confianza = b.confianza ? oneOf(b.confianza, CONFIANZAS, 'Confianza') : null;
  if (!pronostico && horizonte !== null) fail(400, 'Di qué se espera que pase en ese plazo');
  const resultado = oneOf(b.resultado, RESULTADOS, 'Resultado');
  const medidas = await leerMedidas(db, b.medidas, activo.id);
  const proveedor_id = optionalId(b.proveedor_id, 'Empresa');
  await comprobarProveedor(db, proveedor_id);
  const instrumento_id = optionalId(b.instrumento_id, 'Con qué se ha medido');
  const aparato =
    instrumento_id === null
      ? null
      : ((await db
          .prepare('SELECT magnitud FROM instrumentos WHERE id = ? AND organizacion_id = ?')
          .bind(instrumento_id, orgDe(u))
          .first<{ magnitud: string }>()) ?? fail(400, 'Ese aparato no existe'));
  if (aparato) await comprobarParaMedir(db, instrumento_id, orgDe(u), aparato.magnitud, fecha);
  const campos = {
    organizacion_id: orgDe(u),
    activo_id: activo.id,
    tecnica: oneOf(b.tecnica, TECNICAS, 'Técnica'),
    fecha,
    metodo: optionalText(b.metodo, 200),
    carga_pct: optionalNumber(b.carga_pct, 'Carga', 0, 200),
    velocidad_rpm: optionalNumber(b.velocidad_rpm, 'Velocidad', 0, 1e6),
    condiciones: optionalText(b.condiciones, 500),
    instrumento_id,
    proveedor_id,
    especialista: optionalText(b.especialista, 120),
    observacion: text(b.observacion, 'lo que se ha visto', 4000),
    diagnostico: optionalText(b.diagnostico, 2000),
    pronostico,
    horizonte_dias: horizonte,
    confianza,
    resultado,
    recomendacion: optionalText(b.recomendacion, 2000),
    usuario_id: u.id,
  };
  const claves = Object.keys(campos) as (keyof typeof campos)[];
  // Los ids no se reutilizan, así que el último es el que acaba de crear la misma transacción.
  const ID = '(SELECT MAX(id) FROM diagnosticos)';
  const [alta] = await db.batch<{ id: number }>([
    db
      .prepare(
        `INSERT INTO diagnosticos (${claves.join(', ')}) VALUES (${claves.map(() => '?').join(', ')}) RETURNING id`,
      )
      .bind(...claves.map((k) => campos[k])),
    // Lo medido en un punto de la máquina entra también en su gráfica.
    db
      .prepare(
        `INSERT INTO lecturas (punto_id, fecha, valor, usuario_id, comentario, instrumento_id)
         SELECT value ->> 'punto_id', ?, value ->> 'valor', ?, 'Informe ' || ${ID},
           CASE WHEN value ->> 'magnitud' = ? THEN ? END
         FROM json_each(?) WHERE value ->> 'punto_id' IS NOT NULL`,
      )
      .bind(fecha, u.id, aparato?.magnitud ?? '', instrumento_id, JSON.stringify(medidas)),
    db
      .prepare(
        `INSERT INTO diagnostico_medidas (diagnostico_id, nombre, valor, unidad, sentido, alerta, alarma, punto_id, lectura_id)
         SELECT ${ID}, value ->> 'nombre', value ->> 'valor', value ->> 'unidad', value ->> 'sentido',
           value ->> 'alerta', value ->> 'alarma', value ->> 'punto_id',
           (SELECT MAX(l.id) FROM lecturas l WHERE l.punto_id = value ->> 'punto_id')
         FROM json_each(?) ORDER BY key`,
      )
      .bind(JSON.stringify(medidas)),
  ]);
  const id = alta!.results[0]!.id;
  if (resultado === 'actuar')
    await db.batch(
      sentenciasNotificar(db, {
        ...{ para: 'ordenes.planificar', organizacion: orgDe(u), salvo: u.id, tipo: 'alarma' },
        ...{ texto: `${activo.codigo}: un informe propone hacer algo`, enlace: `/diagnosticos/${id}` },
      }),
    );
  return reply<'postDiagnosticos'>(c, { id }, 201);
});

const LIBRE = 'EXISTS (SELECT 1 FROM diagnosticos WHERE id = ? AND decidido IS NULL AND anulado IS NULL)';

/** Lo que se decide con el informe: una orden nueva, una que ya hay, o nada y por qué. */
diagnosticos.post('/:id/decidir', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const u = c.get('user');
  const db = c.env.DB;
  const d = await buscar(db, param(c), u);
  if (d.anulado) fail(409, 'Este informe está anulado');
  if (d.decidido) fail(409, 'Ya está decidido');
  const b = await readOpBody<'postDiagnosticosByIdDecidir'>(c);
  const decision = oneOf(b.decision, ['orden', 'nada'] as const, 'Qué se hace');
  const motivo = decision === 'nada' ? text(b.motivo, 'por qué no se hace nada', 500) : optionalText(b.motivo, 500);
  let orden = decision === 'orden' ? optionalId(b.orden_id, 'Orden') : null;
  if (orden !== null) {
    const o = await db
      .prepare("SELECT 1 FROM ordenes WHERE id = ? AND activo_id = ? AND estado <> 'cancelada'")
      .bind(orden, d.activo_id)
      .first();
    if (!o) fail(400, 'Esa orden no es de esta máquina');
  } else if (decision === 'orden') {
    const titulo = text(b.titulo, 'qué hay que hacer', 200);
    const prioridad = optionalInteger(b.prioridad, 'Prioridad', 1, 4) ?? 3;
    const malas = (await medidasDe(db, d.id)).filter((m) => m.punto_id !== null && nivelDe(m) === 'alarma');
    // Con su punto de medida, la revisión automática no abre otra orden por lo mismo.
    orden = await crearOrden(db, {
      ...{ activo_id: d.activo_id, tipo: 'preventiva', modalidad: 'condicional', estado: 'pendiente' },
      ...{ titulo, prioridad, solicitante_id: u.id, punto_id: malas[0]?.punto_id ?? null },
      descripcion: [`Del informe ${d.id}, del ${d.fecha}.`, d.observacion, d.diagnostico, d.recomendacion]
        .filter(Boolean)
        .join('\n'),
      comentario: `Del informe ${d.id}`,
    });
  }
  await db.batch([
    exigir(db, LIBRE, d.id),
    db
      .prepare(
        `UPDATE diagnosticos SET decision = ?, orden_id = ?, decision_motivo = ?, decidido = ?, decidido_por_id = ?
         WHERE id = ?`,
      )
      .bind(decision, orden, motivo, nowStamp(), u.id, d.id),
  ]);
  return reply<'postDiagnosticosByIdDecidir'>(c, { orden_id: orden });
});

/** Un informe mal apuntado se anula, no se borra. Sus medidas salen de las gráficas. */
diagnosticos.post('/:id/anular', async (c) => {
  requirePermiso(c, 'preventivo.gestionar');
  const db = c.env.DB;
  const d = await buscar(db, param(c), c.get('user'));
  if (d.anulado) fail(409, 'Este informe ya está anulado');
  if (d.decidido) fail(409, 'Ya se ha decidido qué hacer con él');
  const motivo = text((await readOpBody<'postDiagnosticosByIdAnular'>(c)).motivo, 'por qué se anula', 500);
  await db.batch([
    exigir(db, LIBRE, d.id),
    db
      .prepare('DELETE FROM lecturas WHERE id IN (SELECT lectura_id FROM diagnostico_medidas WHERE diagnostico_id = ?)')
      .bind(d.id),
    db.prepare('UPDATE diagnosticos SET anulado = ?, anulado_motivo = ? WHERE id = ?').bind(nowStamp(), motivo, d.id),
    auditar(c, { accion: 'diagnostico.anular', objeto: `diagnostico:${d.id}`, motivo }),
  ]);
  return reply<'postDiagnosticosByIdAnular'>(c, { ok: true });
});
