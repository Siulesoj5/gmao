import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { anotarCorreccion, diaEnTexto, enTexto } from '../../../shared/correcciones.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, optionalDate, optionalNumber, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { apuntarMarca, loQueMarca, ritmo } from '../domain/contadores.ts';
import { buscarActivo } from './d1-repo.ts';

/** Kilómetros, ciclos, piezas: lo que cuenta cada máquina además de sus horas (ADR 0145). Se monta en /api/activos. */
export const contadores = new Hono<AppEnv>();
contadores.use('*', conPermiso('activos.ver'));

type Contador = OpResponse<'getActivosByIdContadores'>[number];
interface Fila {
  id: number;
  nombre: string;
  unidad: string;
  valor: number;
  desfase: number;
}
const hoy = () => nowStamp().slice(0, 10);

/** Los contadores en uso de una máquina, con lo que marcan, sus últimas lecturas y a qué ritmo van. */
export async function contadoresDe(db: D1Database, activo: number): Promise<Contador[]> {
  const [filas, lecturas] = await Promise.all([
    db
      .prepare(
        'SELECT id, nombre, unidad, valor, desfase FROM contadores WHERE activo_id = ? AND retirado = 0 ORDER BY id',
      )
      .bind(activo)
      .all<Fila>(),
    db
      .prepare(
        `SELECT * FROM (SELECT l.id, l.contador_id, l.fecha, l.marca, l.valor, l.cambio, l.motivo, u.nombre AS usuario,
             row_number() OVER (PARTITION BY l.contador_id ORDER BY l.id DESC) AS n
           FROM contadores c JOIN contador_lecturas l ON l.contador_id = c.id LEFT JOIN usuarios u ON u.id = l.usuario_id
           WHERE c.activo_id = ? AND c.retirado = 0) WHERE n <= 20 ORDER BY id DESC`,
      )
      .bind(activo)
      .all<Contador['lecturas'][number] & { contador_id: number }>(),
  ]);
  return filas.results.map(({ desfase, ...x }) => {
    const suyas = lecturas.results.filter((l) => l.contador_id === x.id);
    return {
      ...x,
      marca: loQueMarca({ valor: x.valor, desfase }),
      al_dia: ritmo(suyas),
      lecturas: suyas.map(({ id, fecha, marca, valor, cambio, motivo, usuario }) => ({
        ...{ id, fecha, marca, valor, cambio, motivo, usuario },
      })),
    };
  });
}

async function buscar(c: Context<AppEnv>) {
  const db = c.env.DB;
  const a = await buscarActivo(db, param(c), c.get('user'));
  const x =
    (await db
      .prepare(
        `SELECT id, nombre, unidad, valor, desfase FROM contadores WHERE id = ? AND activo_id = ? AND retirado = 0`,
      )
      .bind(param(c, 'contador'), a.id)
      .first<Fila>()) ?? fail(404, 'Ese contador no existe');
  const ultima = await db
    .prepare(
      'SELECT id, fecha, marca, valor, cambio FROM contador_lecturas WHERE contador_id = ? ORDER BY id DESC LIMIT 2',
    )
    .bind(x.id)
    .all<{ id: number; fecha: string; marca: number; valor: number; cambio: 0 | 1 }>();
  return { a, x, lecturas: ultima.results };
}
/** Si dos personas apuntan a la vez, la segunda se entera. */
const sinCambios = (db: D1Database, x: Fila) =>
  exigir(
    db,
    'EXISTS (SELECT 1 FROM contadores WHERE id = ? AND valor = ? AND desfase = ?)',
    ...[x.id, x.valor, x.desfase],
  );
const marcaDe = (v: unknown) => optionalNumber(v, 'Lo que marca', 0, 1e9) ?? fail(400, 'Falta lo que marca');

contadores.get('/:id/contadores', async (c) => {
  const a = await buscarActivo(c.env.DB, param(c), c.get('user'));
  return reply<'getActivosByIdContadores'>(c, await contadoresDe(c.env.DB, a.id));
});

contadores.post('/:id/contadores', async (c) => {
  requirePermiso(c, 'activos.editar');
  const db = c.env.DB;
  const a = await buscarActivo(db, param(c), c.get('user'));
  const b = await readOpBody<'postActivosByIdContadores'>(c);
  const nombre = text(b.nombre, 'qué cuenta', 60);
  const unidad = text(b.unidad, 'en qué unidad', 20);
  const marca = marcaDe(b.marca);
  if (
    await db
      .prepare('SELECT 1 FROM contadores WHERE activo_id = ? AND retirado = 0 AND nombre = ? COLLATE NOCASE')
      .bind(a.id, nombre)
      .first()
  )
    fail(409, 'Esta máquina ya tiene uno con ese nombre');
  const { id } = (await db
    .prepare(
      'INSERT INTO contadores (activo_id, nombre, unidad, valor, creado_por) VALUES (?, ?, ?, ?, ?) RETURNING id',
    )
    .bind(a.id, nombre, unidad, marca, c.get('user').id)
    .first<{ id: number }>())!;
  await db.batch([
    db
      .prepare('INSERT INTO contador_lecturas (contador_id, fecha, marca, valor, usuario_id) VALUES (?, ?, ?, ?, ?)')
      .bind(id, hoy(), marca, marca, c.get('user').id),
    auditar(c, {
      ...{ accion: 'activo.contadores', objeto: `activo:${a.id}` },
      detalle: `${a.codigo}: nuevo, ${nombre} (${unidad})`,
    }),
  ]);
  return reply<'postActivosByIdContadores'>(c, { id }, 201);
});

/** Apuntar lo que marca. Con `cambio`, es lo que marca uno nuevo o el mismo después de volver a cero. */
contadores.post('/:id/contadores/:contador/lecturas', async (c) => {
  requirePermiso(c, 'uso.registrar');
  const db = c.env.DB;
  const { a, x, lecturas } = await buscar(c);
  const b = await readOpBody<'postActivosByIdContadoresByContadorLecturas'>(c);
  const cambio = b.cambio === true;
  if (cambio) requirePermiso(c, 'activos.editar');
  const marca = marcaDe(b.marca);
  const motivo = cambio ? text(b.motivo, 'por qué ha cambiado', 300) : optionalText(b.motivo, 300);
  const fecha = optionalDate(b.fecha, 'Fecha') ?? hoy();
  if (fecha > hoy()) fail(400, 'La fecha no puede ser futura');
  if (lecturas[0] && fecha < lecturas[0].fecha)
    fail(400, `La última lectura es del ${diaEnTexto(lecturas[0].fecha)}: esta no puede ser de antes`);
  const n = apuntarMarca(x, marca, cambio);
  await db.batch([
    sinCambios(db, x),
    db
      .prepare(
        `INSERT INTO contador_lecturas (contador_id, fecha, marca, valor, cambio, motivo, usuario_id)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(x.id, fecha, marca, n.valor, cambio ? 1 : 0, motivo, c.get('user').id),
    db.prepare('UPDATE contadores SET valor = ?, desfase = ? WHERE id = ?').bind(n.valor, n.desfase, x.id),
    ...(cambio
      ? [
          auditar(c, {
            ...{ accion: 'activo.contadores', objeto: `activo:${a.id}`, motivo },
            detalle: `${a.codigo}, ${x.nombre}: marcaba ${enTexto(loQueMarca(x))} y ahora ${enTexto(marca)}`,
          }),
        ]
      : []),
  ]);
  return reply<'postActivosByIdContadoresByContadorLecturas'>(c, { valor: n.valor }, 201);
});

/** Corregir la última lectura, que es la que manda. Queda lo que ponía y por qué. */
contadores.put('/:id/contadores/:contador/lecturas/:lectura', async (c) => {
  requirePermiso(c, 'activos.editar');
  const db = c.env.DB;
  const { a, x, lecturas } = await buscar(c);
  const [ultima, anterior] = lecturas;
  if (ultima?.id !== param(c, 'lectura')) fail(409, 'Solo se corrige la última lectura');
  if (ultima.cambio) fail(409, 'Ese día cambió el contador: apunta otra lectura o vuelve a decir que ha cambiado');
  const b = await readOpBody<'putActivosByIdContadoresByContadorLecturasByLectura'>(c);
  const marca = marcaDe(b.marca);
  const motivo = text(b.motivo, 'por qué se corrige', 300);
  if (marca === ultima.marca) fail(400, 'Es lo que ya ponía');
  const n = apuntarMarca({ valor: anterior?.valor ?? x.desfase, desfase: x.desfase }, marca, false);
  const dice = (m: number) => `${enTexto(m)} ${x.unidad} el ${diaEnTexto(ultima.fecha)} (${x.nombre})`;
  await db.batch([
    sinCambios(db, x),
    anotarCorreccion(db, {
      ...{ tipo: 'medida', activo_id: a.id, antes: dice(ultima.marca), despues: dice(marca) },
      ...{ motivo, usuario_id: c.get('user').id },
    }),
    db.prepare('UPDATE contador_lecturas SET marca = ?, valor = ? WHERE id = ?').bind(marca, n.valor, ultima.id),
    db.prepare('UPDATE contadores SET valor = ? WHERE id = ?').bind(n.valor, x.id),
  ]);
  return reply<'putActivosByIdContadoresByContadorLecturasByLectura'>(c, { valor: n.valor });
});

/** Dejar de llevarlo. Sus lecturas se quedan. */
contadores.post('/:id/contadores/:contador/retirar', async (c) => {
  requirePermiso(c, 'activos.editar');
  const db = c.env.DB;
  const { a, x } = await buscar(c);
  const plan = await db
    .prepare('SELECT p.titulo FROM plan_contadores k JOIN planes p ON p.id = k.plan_id WHERE k.contador_id = ? LIMIT 1')
    .bind(x.id)
    .first<{ titulo: string }>();
  if (plan) fail(409, `Lo usa el plan «${plan.titulo}»: quítaselo antes`);
  await db.batch([
    db.prepare('UPDATE contadores SET retirado = 1 WHERE id = ?').bind(x.id),
    auditar(c, {
      ...{
        accion: 'activo.contadores',
        objeto: `activo:${a.id}`,
        detalle: `${a.codigo}: se deja de llevar ${x.nombre}`,
      },
    }),
  ]);
  return reply<'postActivosByIdContadoresByContadorRetirar'>(c, { ok: true });
});
