import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, text } from '../../../shared/http.ts';
import { comprobarCopia } from '../domain/copia.ts';
import { administrada, auditar, type Fila } from './comun.ts';
import { type Copiado, copiadoPor, copiarAPrueba, deshacerAmpliacion, manifiestoAmpliacion } from './copia.ts';

type C = Context<AppEnv>;
type Transferencia = OpResponse<'getOrganizacionesByIdTransferencias'>[number];

/**
 * Transferencias a un entorno de prueba: ampliarlo con lo que se ha dado de alta en la organización real después de
 * crearlo. Los datos van siempre de la real a su prueba (ADR 0049):
 *
 * 1. **Simular**: se propone con un motivo y se calcula el manifiesto (cuánto de cada cosa se copiaría). No se copia
 *    nada.
 * 2. **Aprobar**: otra persona que administre la organización real la aprueba. Si desde la simulación ha cambiado lo
 *    que se copiaría, hay que volver a simular. Se copia todo en un lote y se **concilia**: lo copiado en el destino
 *    tiene que coincidir con el manifiesto, y el origen no cambia.
 * 3. **Deshacer**: se borra del destino lo que copió, mientras nadie haya trabajado con ello.
 *
 * La copia no incluye personas, órdenes, medidas, pedidos ni integraciones: en la prueba no llega nada que mande
 * mensajes o actúe sobre sistemas reales. Se monta en /api/organizaciones.
 */
export const transferencias = new Hono<AppEnv>();

const COLUMNAS = `t.id, t.origen_id, t.destino_id, d.nombre AS destino, t.estado, t.motivo, t.manifiesto, t.resultado,
  t.propuesta, p.nombre AS propuesta_por, t.resuelta, r.nombre AS resuelta_por, t.deshecha, t.motivo_cierre`;
const DESDE = `transferencias t JOIN organizaciones d ON d.id = t.destino_id
  LEFT JOIN usuarios p ON p.id = t.propuesta_por LEFT JOIN usuarios r ON r.id = t.resuelta_por`;

type FilaT = Omit<Transferencia, 'manifiesto' | 'resultado'> & {
  manifiesto: string;
  resultado: string | null;
  propuesta_por_id: number | null;
};
const leer = (f: Omit<FilaT, 'propuesta_por_id'>): Transferencia => {
  return {
    ...f,
    manifiesto: JSON.parse(f.manifiesto) as Copiado,
    resultado: f.resultado ? (JSON.parse(f.resultado) as Transferencia['resultado']) : null,
  };
};

async function buscar(c: C, org: Fila): Promise<FilaT> {
  const f = await c.env.DB.prepare(
    `SELECT ${COLUMNAS}, t.propuesta_por AS propuesta_por_id FROM ${DESDE} WHERE t.id = ? AND t.origen_id = ?`,
  )
    .bind(Number(c.req.param('tid')), org.id)
    .first<FilaT>();
  return f ?? fail(404, 'Esa transferencia no existe');
}

/** El entorno de prueba de destino, que tiene que ser de esta organización. */
function destinoDe(filas: Fila[], org: Fila, id: number): Fila {
  const d = filas.find((o) => o.id === id) ?? fail(404, 'Ese entorno de prueba no existe');
  comprobarCopia(org, d);
  return d;
}

const total = (m: Copiado) => Object.values(m).reduce((a, b) => a + b, 0);
const iguales = (a: Copiado, b: Copiado) =>
  (Object.keys(a) as (keyof Copiado)[]).every((k) => Number(a[k]) === Number(b[k]));

/** Cuánto hay en el origen: tiene que ser lo mismo antes y después de copiar. */
async function huellaOrigen(db: D1Database, o: number): Promise<string> {
  const f = await db
    .prepare(
      `SELECT (SELECT COUNT(*) || ':' || COALESCE(MAX(id), 0) FROM ubicaciones WHERE organizacion_id = ?1)
         || '|' || (SELECT COUNT(*) || ':' || COALESCE(MAX(id), 0) FROM activos WHERE organizacion_id = ?1)
         || '|' || (SELECT COUNT(*) || ':' || COALESCE(MAX(id), 0) FROM almacenes WHERE organizacion_id = ?1) AS h`,
    )
    .bind(o)
    .first<string>('h');
  return f ?? '';
}

transferencias.get('/:id/transferencias', async (c) => {
  const { org } = await administrada(c);
  const { results } = await c.env.DB.prepare(
    `SELECT ${COLUMNAS} FROM ${DESDE} WHERE t.origen_id = ? ORDER BY t.id DESC LIMIT 100`,
  )
    .bind(org.id)
    .all<Omit<FilaT, 'propuesta_por_id'>>();
  return reply<'getOrganizacionesByIdTransferencias'>(c, results.map(leer));
});

/** Simular: calcula el manifiesto y deja la transferencia propuesta. No copia nada. */
transferencias.post('/:id/transferencias', async (c) => {
  const db = c.env.DB;
  const { org, filas } = await administrada(c);
  const b = await readOpBody<'postOrganizacionesByIdTransferencias'>(c);
  const destino = destinoDe(filas, org, Number(b.destino_id));
  const motivo = text(b.motivo, 'el motivo', 300);
  const abierta = await db
    .prepare("SELECT id FROM transferencias WHERE destino_id = ? AND estado = 'propuesta'")
    .bind(destino.id)
    .first<number>('id');
  if (abierta) fail(409, 'Ya hay una transferencia a ese entorno esperando aprobación');
  const manifiesto = await manifiestoAmpliacion(db, org.id, destino.id);
  if (!total(manifiesto)) fail(409, 'No hay nada nuevo que copiar: el entorno de prueba ya tiene todo');
  const [fila] = await db.batch([
    db
      .prepare(
        `INSERT INTO transferencias (origen_id, destino_id, estado, motivo, manifiesto, propuesta, propuesta_por)
         VALUES (?, ?, 'propuesta', ?, ?, ?, ?) RETURNING id`,
      )
      .bind(org.id, destino.id, motivo, JSON.stringify(manifiesto), nowStamp(), c.get('user').id),
    auditar(c, org, 'transferencia.propuesta', `Al entorno ${destino.id}: ${JSON.stringify(manifiesto)}`, motivo),
  ]);
  const id = (fila!.results[0] as { id: number }).id;
  return reply<'postOrganizacionesByIdTransferencias'>(c, { id, manifiesto }, 201);
});

/** Aprobar y hacer: otra persona, con lo mismo que se simuló. Después se concilia. */
transferencias.post('/:id/transferencias/:tid/aprobar', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const { org, filas } = await administrada(c);
  const t = await buscar(c, org);
  if (t.estado !== 'propuesta') fail(409, 'Esa transferencia ya no está esperando aprobación');
  if (t.propuesta_por_id === u.id)
    fail(403, 'La aprueba otra persona que administre la organización, no quien la propuso');
  const destino = destinoDe(filas, org, t.destino_id);
  const manifiesto = JSON.parse(t.manifiesto) as Copiado;
  if (!iguales(manifiesto, await manifiestoAmpliacion(db, org.id, destino.id)))
    fail(409, 'Desde la simulación ha cambiado lo que se copiaría: recházala y vuelve a simular');
  // Se marca antes de copiar: si dos personas aprueban a la vez, solo una pasa.
  const marcada = await db
    .prepare(
      "UPDATE transferencias SET estado = 'hecha', resuelta = ?, resuelta_por = ? WHERE id = ? AND estado = 'propuesta'",
    )
    .bind(nowStamp(), u.id, t.id)
    .run();
  if (!marcada.meta.changes) fail(409, 'Esa transferencia ya no está esperando aprobación');
  const antes = await huellaOrigen(db, org.id);
  let copiado: Copiado;
  try {
    copiado = await copiarAPrueba(db, org, destino, t.id);
  } catch (e) {
    await db
      .prepare("UPDATE transferencias SET estado = 'propuesta', resuelta = NULL, resuelta_por = NULL WHERE id = ?")
      .bind(t.id)
      .run();
    throw e;
  }
  const encontrado = await copiadoPor(db, destino.id, t.id);
  const origenIntacto = (await huellaOrigen(db, org.id)) === antes;
  const conciliacion = {
    coincide: iguales(manifiesto, encontrado) && origenIntacto,
    encontrado,
    origen_intacto: origenIntacto,
  };
  const resultado = { copiado, conciliacion };
  await db.batch([
    db.prepare('UPDATE transferencias SET resultado = ? WHERE id = ?').bind(JSON.stringify(resultado), t.id),
    auditar(
      c,
      org,
      'transferencia.hecha',
      `Al entorno ${destino.id}: ${JSON.stringify(copiado)}${conciliacion.coincide ? '' : '; no concilia'}`,
    ),
    auditar(c, destino, 'transferencia.hecha', `Desde la organización ${org.id}: ${JSON.stringify(copiado)}`),
  ]);
  return reply<'postOrganizacionesByIdTransferenciasByTidAprobar'>(c, resultado);
});

transferencias.post('/:id/transferencias/:tid/rechazar', async (c) => {
  const db = c.env.DB;
  const { org } = await administrada(c);
  const t = await buscar(c, org);
  const b = await readOpBody<'postOrganizacionesByIdTransferenciasByTidRechazar'>(c);
  const motivo = text(b.motivo, 'el motivo', 300);
  if (t.estado !== 'propuesta') fail(409, 'Esa transferencia ya no está esperando aprobación');
  await db.batch([
    db
      .prepare(
        "UPDATE transferencias SET estado = 'rechazada', resuelta = ?, resuelta_por = ?, motivo_cierre = ? WHERE id = ?",
      )
      .bind(nowStamp(), c.get('user').id, motivo, t.id),
    auditar(c, org, 'transferencia.rechazada', `Transferencia ${String(t.id)}`, motivo),
  ]);
  return reply<'postOrganizacionesByIdTransferenciasByTidRechazar'>(c, { ok: true });
});

/** Deshacer: borra del entorno de prueba lo que copió, si nadie ha trabajado con ello. */
transferencias.post('/:id/transferencias/:tid/deshacer', async (c) => {
  const db = c.env.DB;
  const { org, filas } = await administrada(c);
  const t = await buscar(c, org);
  const b = await readOpBody<'postOrganizacionesByIdTransferenciasByTidDeshacer'>(c);
  const motivo = text(b.motivo, 'el motivo', 300);
  if (t.estado !== 'hecha') fail(409, 'Solo se deshace una transferencia hecha');
  const destino = destinoDe(filas, org, t.destino_id);
  await deshacerAmpliacion(db, destino.id, t.id);
  await db.batch([
    db
      .prepare(
        "UPDATE transferencias SET estado = 'deshecha', deshecha = ?, deshecha_por = ?, motivo_cierre = ? WHERE id = ?",
      )
      .bind(nowStamp(), c.get('user').id, motivo, t.id),
    auditar(c, org, 'transferencia.deshecha', `Transferencia ${String(t.id)}`, motivo),
    auditar(c, destino, 'transferencia.deshecha', `Transferencia ${String(t.id)} desde ${org.id}`, motivo),
  ]);
  return reply<'postOrganizacionesByIdTransferenciasByTidDeshacer'>(c, { ok: true });
});
