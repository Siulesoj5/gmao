import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, filtroActivos, filtroOrg, orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, oneOf, optionalDate, optionalId, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { COLUMNAS_ACCION, comprobarPersona, DESDE_ACCION } from '../../mejora/infra/http.ts';
import { DE_ENTRADA, type Escala, falta, leerEscala, leerPuntos, npr, type Puntos, situacion } from '../domain/amfe.ts';

/** AMFE: qué puede fallar, qué pasaría y qué se hace antes. En /api/amfes. */
export const amfes = new Hono<AppEnv>();
amfes.use('*', conPermiso('ordenes.ver_todas'));

type Lista = OpResponse<'getAmfes'>;
type Ficha = OpResponse<'getAmfesById'>;
type Accion = Ficha['filas'][number]['acciones'][number];
interface Guardado {
  id: number;
  titulo: string;
  alcance: string;
  activo_id: number | null;
  activo_codigo: string | null;
  activo: string | null;
  clase_id: number | null;
  clase: string | null;
  responsable_id: number | null;
  responsable: string | null;
  revisar: string | null;
  retirado: number;
  aprobado: string | null;
  aprobado_por: string | null;
  alguna_vez: number;
  escala: string | null;
}
type Fila = Puntos &
  Omit<Ficha['filas'][number], 'npr' | 'situacion' | 'acciones' | 'veces' | 'averias'> & { amfe_id: number };

const COLUMNAS = `x.id, x.titulo, x.alcance, x.activo_id, a.codigo AS activo_codigo, a.nombre AS activo, x.clase_id,
  t.nombre AS clase, x.responsable_id, r.nombre AS responsable, x.revisar, x.retirado, x.aprobado, q.nombre AS aprobado_por,
  x.aprobado_por IS NOT NULL AS alguna_vez, e.escala`;
const DESDE = `amfes x LEFT JOIN activos a ON a.id = x.activo_id LEFT JOIN tax_clases t ON t.id = x.clase_id
  LEFT JOIN usuarios r ON r.id = x.responsable_id LEFT JOIN usuarios q ON q.id = x.aprobado_por
  LEFT JOIN amfe_escalas e ON e.id = x.escala_id`;
const COLUMNAS_FILA = `f.id, f.amfe_id, f.elemento_id, su.nombre || ' › ' || el.nombre AS elemento, f.funcion, f.fallo,
  f.efecto, f.causa, f.control, f.gravedad, f.frecuencia, f.deteccion, f.aceptado, f.valorada`;
const DESDE_FILA = `amfe_filas f JOIN amfes x ON x.id = f.amfe_id LEFT JOIN activos a ON a.id = x.activo_id
  LEFT JOIN tax_elementos el ON el.id = f.elemento_id LEFT JOIN tax_subunidades su ON su.id = el.subunidad_id`;

/** Los de su organización; quien solo ve algunas máquinas, los de esas y los que no son de ninguna. */
const visibles = (u: SessionUser) => `${filtroOrg(u, 'x')} AND (x.activo_id IS NULL OR (${filtroActivos(u)}))`;
const escalaDe = (x: { escala: string | null }): Escala => (x.escala ? (JSON.parse(x.escala) as Escala) : DE_ENTRADA);
const estadoDe = (x: Guardado): Lista[number]['estado'] =>
  x.retirado ? 'retirado' : x.aprobado ? 'aprobado' : x.alguna_vez ? 'con_cambios' : 'borrador';

amfes.get('/', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const [xs, filas, acciones] = await Promise.all([
    db
      .prepare(`SELECT ${COLUMNAS} FROM ${DESDE} WHERE ${visibles(u)} ORDER BY x.retirado, x.titulo LIMIT 500`)
      .all<Guardado>(),
    db
      .prepare(`SELECT ${COLUMNAS_FILA} FROM ${DESDE_FILA} WHERE f.retirada = 0 AND ${visibles(u)} LIMIT 5000`)
      .all<Fila>(),
    db
      .prepare(
        `SELECT amfe_fila_id, estado, hecha FROM acciones
         WHERE organizacion_id = ? AND amfe_fila_id IS NOT NULL AND estado <> 'descartada'`,
      )
      .bind(orgDe(u))
      .all<{ amfe_fila_id: number; estado: string; hecha: string | null }>(),
  ]);
  return reply<'getAmfes'>(
    c,
    xs.results.map((x) => {
      const suyas = filas.results.filter((f) => f.amfe_id === x.id);
      const s = suyas.map((f) =>
        situacion({ ...f, acciones: acciones.results.filter((z) => z.amfe_fila_id === f.id) }, escalaDe(x)),
      );
      return {
        ...{ id: x.id, titulo: x.titulo, activo_id: x.activo_id, activo_codigo: x.activo_codigo, activo: x.activo },
        ...{ clase: x.clase, responsable: x.responsable, revisar: x.revisar, estado: estadoDe(x) },
        ...{ fallos: suyas.length, por_decidir: s.filter((z) => z === 'sin_decidir' || z === 'por_revalorar').length },
        peor: suyas.length ? Math.max(...suyas.map(npr)) : null,
      };
    }),
  );
});

// ── Con qué se puntúa ────────────────────────────────────────────────────────────────────────────────────────────

const ultimaEscala = (db: D1Database, org: number) =>
  db
    .prepare('SELECT id, numero, escala FROM amfe_escalas WHERE organizacion_id = ? ORDER BY numero DESC LIMIT 1')
    .bind(org)
    .first<{ id: number; numero: number; escala: string }>();

amfes.get('/escala', async (c) => {
  const x = await ultimaEscala(c.env.DB, orgDe(c.get('user')));
  return reply<'getAmfesEscala'>(c, {
    ...{ numero: x?.numero ?? 0, escala: x ? (JSON.parse(x.escala) as Escala) : DE_ENTRADA },
    puede: tiene(c.get('user'), 'catalogos.gestionar'),
  });
});

/** Otra versión. Los que ya están hechos siguen con la suya: si no, cambiarían de nota sin que nadie los mirara. */
amfes.post('/escala', async (c) => {
  requirePermiso(c, 'catalogos.gestionar');
  const u = c.get('user');
  const escala = leerEscala(await readOpBody<'postAmfesEscala'>(c));
  const numero = ((await ultimaEscala(c.env.DB, orgDe(u)))?.numero ?? 0) + 1;
  await c.env.DB.prepare('INSERT INTO amfe_escalas (organizacion_id, numero, escala, creado_por) VALUES (?, ?, ?, ?)')
    .bind(orgDe(u), numero, JSON.stringify(escala), u.id)
    .run();
  await auditar(c, {
    ...{ accion: 'amfe.escala', modulo: 'mejora', objeto: `amfe_escala:${numero}`, detalle: `Versión ${numero}` },
  }).run();
  return reply<'postAmfesEscala'>(c, { ok: true }, 201);
});

// ── Uno ──────────────────────────────────────────────────────────────────────────────────────────────────────────

const buscar = async (c: Context<AppEnv>): Promise<Guardado> =>
  (await c.env.DB.prepare(`SELECT ${COLUMNAS} FROM ${DESDE} WHERE x.id = ? AND ${visibles(c.get('user'))}`)
    .bind(param(c))
    .first<Guardado>()) ?? fail(404, 'Ese AMFE no existe');

async function filasDe(db: D1Database, x: Guardado) {
  const [filas, acciones] = await Promise.all([
    db
      .prepare(`SELECT ${COLUMNAS_FILA} FROM ${DESDE_FILA} WHERE f.amfe_id = ? AND f.retirada = 0`)
      .bind(x.id)
      .all<Fila>(),
    db
      .prepare(
        `SELECT ${COLUMNAS_ACCION} ${DESDE_ACCION}
         WHERE x.amfe_fila_id IN (SELECT id FROM amfe_filas WHERE amfe_id = ?) ORDER BY x.id`,
      )
      .bind(x.id)
      .all<Accion>(),
  ]);
  const escala = escalaDe(x);
  return filas.results.map((f) => {
    const suyas = acciones.results.filter((z) => z.amfe_fila_id === f.id);
    return {
      ...f,
      amfe_id: undefined,
      npr: npr(f),
      acciones: suyas,
      situacion: situacion({ ...f, acciones: suyas }, escala),
    };
  });
}

amfes.get('/:id', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const x = await buscar(c);
  const [filas, veces, averias] = await Promise.all([
    filasDe(db, x),
    db
      .prepare(
        `SELECT v.fila_id, v.gravedad, v.frecuencia, v.deteccion, v.motivo, u.nombre AS usuario, v.creado
         FROM amfe_valoraciones v JOIN amfe_filas f ON f.id = v.fila_id LEFT JOIN usuarios u ON u.id = v.usuario_id
         WHERE f.amfe_id = ? AND f.retirada = 0 ORDER BY v.id DESC LIMIT 2000`,
      )
      .bind(x.id)
      .all<Omit<Ficha['filas'][number]['veces'][number], 'npr'> & { fila_id: number }>(),
    // Lo que de verdad ha pasado en un año, para no puntuar de memoria.
    x.activo_id || x.clase_id
      ? db
          .prepare(
            `SELECT o.elemento_id, COUNT(*) AS n FROM ordenes o JOIN activos a ON a.id = o.activo_id
             WHERE o.tipo = 'correctiva' AND o.sigue_a IS NULL AND o.parte_de IS NULL AND o.estado <> 'cancelada' AND o.elemento_id IS NOT NULL
               AND o.creada >= datetime('now', '-365 days') AND ${filtroActivos(u)}
               AND (a.id = ?1 OR a.clase_id = ?2) GROUP BY o.elemento_id`,
          )
          .bind(x.activo_id, x.clase_id)
          .all<{ elemento_id: number; n: number }>()
      : null,
  ]);
  return reply<'getAmfesById'>(c, {
    ...{ id: x.id, titulo: x.titulo, alcance: x.alcance, activo_id: x.activo_id, activo_codigo: x.activo_codigo },
    ...{ activo: x.activo, clase_id: x.clase_id, clase: x.clase, responsable_id: x.responsable_id },
    ...{ responsable: x.responsable, revisar: x.revisar, estado: estadoDe(x), escala: escalaDe(x) },
    ...{ aprobado: x.aprobado, aprobado_por: x.aprobado ? x.aprobado_por : null },
    filas: filas
      .map((f) => ({
        ...f,
        averias:
          averias && f.elemento_id ? (averias.results.find((n) => n.elemento_id === f.elemento_id)?.n ?? 0) : null,
        veces: veces.results.filter((v) => v.fila_id === f.id).map((v) => ({ ...v, fila_id: undefined, npr: npr(v) })),
      }))
      .sort((a, b) => b.npr - a.npr || b.gravedad - a.gravedad || a.id - b.id),
    falta: x.retirado ? [] : falta(filas.map((f) => f.situacion)),
    puede_cambiar: !x.retirado && tiene(u, 'ordenes.planificar'),
    puede_planificar: tiene(u, 'ordenes.planificar'),
  });
});

async function campos(c: Context<AppEnv>, antes?: Guardado) {
  const db = c.env.DB;
  const u = c.get('user');
  const b = await readOpBody<'postAmfes'>(c);
  const activo_id = optionalId(b.activo_id, 'Máquina');
  const clase_id = optionalId(b.clase_id, 'Clase de máquina');
  if (activo_id !== null && clase_id !== null) fail(400, 'Elige una máquina o una clase, no las dos');
  if (
    activo_id !== null &&
    activo_id !== antes?.activo_id &&
    !(await db
      .prepare(`SELECT 1 FROM activos a WHERE a.id = ? AND ${filtroActivos(u)}`)
      .bind(activo_id)
      .first())
  )
    fail(400, 'Esa máquina no existe');
  if (clase_id !== null && !(await db.prepare('SELECT 1 FROM tax_clases WHERE id = ?').bind(clase_id).first()))
    fail(400, 'Esa clase no existe');
  const responsable_id = optionalId(b.responsable_id, 'Responsable');
  if (responsable_id !== antes?.responsable_id) await comprobarPersona(db, responsable_id, orgDe(u));
  return {
    ...{ titulo: text(b.titulo, 'el título', 160), alcance: optionalText(b.alcance, 1000) },
    ...{ activo_id, clase_id, responsable_id, revisar: optionalDate(b.revisar, 'Cuándo toca revisarlo') },
  };
}

amfes.post('/', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const u = c.get('user');
  const f = await campos(c);
  const escala = await ultimaEscala(c.env.DB, orgDe(u));
  const { meta } = await c.env.DB.prepare(
    `INSERT INTO amfes (titulo, alcance, activo_id, clase_id, responsable_id, revisar, organizacion_id, escala_id, creado_por)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(...Object.values(f), orgDe(u), escala?.id ?? null, u.id)
    .run();
  return reply<'postAmfes'>(c, { id: meta.last_row_id }, 201);
});

const abierto = (x: Guardado) => {
  if (x.retirado) fail(409, 'Está retirado: si hace falta, recupéralo');
};
/** Cambiar algo de lo aprobado deja sin aprobar el conjunto. */
const conCambios = (db: D1Database, id: number) => db.prepare('UPDATE amfes SET aprobado = NULL WHERE id = ?').bind(id);

amfes.put('/:id', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const x = await buscar(c);
  abierto(x);
  const f = await campos(c, x);
  // De qué es y qué abarca se aprueba; quién lo lleva y cuándo toca, no.
  const otro = f.alcance !== x.alcance || f.activo_id !== x.activo_id || f.clase_id !== x.clase_id;
  await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE amfes SET titulo = ?, alcance = ?, activo_id = ?, clase_id = ?, responsable_id = ?, revisar = ? WHERE id = ?`,
    ).bind(...Object.values(f), x.id),
    ...(otro ? [conCambios(c.env.DB, x.id)] : []),
  ]);
  return reply<'putAmfesById'>(c, { ok: true });
});

amfes.post('/:id/estado', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const x = await buscar(c);
  const b = await readOpBody<'postAmfesByIdEstado'>(c);
  const accion = oneOf(b.accion, ['aprobar', 'retirar', 'recuperar'] as const, 'Qué se hace');
  if (accion === 'aprobar') {
    abierto(x);
    const f = falta((await filasDe(db, x)).map((z) => z.situacion));
    if (f.length) fail(409, `Antes hay que ${f.join(' y ')}`);
    const revisar = optionalDate(b.revisar, 'Cuándo toca revisarlo') ?? fail(400, 'Di cuándo toca revisarlo otra vez');
    if (revisar <= nowStamp().slice(0, 10)) fail(400, 'Ese día ya ha pasado');
    await db
      .prepare('UPDATE amfes SET aprobado = ?, aprobado_por = ?, revisar = ? WHERE id = ?')
      .bind(nowStamp(), u.id, revisar, x.id)
      .run();
  } else
    await db
      .prepare('UPDATE amfes SET retirado = ? WHERE id = ?')
      .bind(accion === 'retirar' ? 1 : 0, x.id)
      .run();
  await auditar(c, { ...{ accion: 'amfe.estado', modulo: 'mejora', objeto: `amfe:${x.id}`, detalle: accion } }).run();
  return reply<'postAmfesByIdEstado'>(c, { ok: true });
});

// ── Sus fallos ───────────────────────────────────────────────────────────────────────────────────────────────────

async function camposFila(c: Context<AppEnv>, b: Record<string, unknown>) {
  const elemento_id = optionalId(b.elemento_id, 'Pieza');
  if (
    elemento_id !== null &&
    !(await c.env.DB.prepare('SELECT 1 FROM tax_elementos WHERE id = ?').bind(elemento_id).first())
  )
    fail(400, 'Esa pieza no existe');
  return {
    elemento_id,
    funcion: text(b.funcion, 'para qué sirve', 300),
    fallo: text(b.fallo, 'cómo falla', 300),
    efecto: text(b.efecto, 'qué pasaría', 500),
    causa: optionalText(b.causa, 500),
    control: optionalText(b.control, 500),
  };
}

amfes.post('/:id/filas', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const x = await buscar(c);
  abierto(x);
  const b = await readOpBody<'postAmfesByIdFilas'>(c);
  const f = await camposFila(c, b);
  const p = leerPuntos(b, escalaDe(x));
  const cuantas = await db
    .prepare('SELECT COUNT(*) AS n FROM amfe_filas WHERE amfe_id = ? AND retirada = 0')
    .bind(x.id)
    .first<number>('n');
  if (cuantas! >= 200) fail(400, 'Como mucho, 200 fallos en cada uno: hazlo por partes');
  const [r] = await db.batch([
    db
      .prepare(
        `INSERT INTO amfe_filas (amfe_id, elemento_id, funcion, fallo, efecto, causa, control, gravedad, frecuencia, deteccion)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(x.id, ...Object.values(f), p.gravedad, p.frecuencia, p.deteccion),
    db
      .prepare(
        `INSERT INTO amfe_valoraciones (fila_id, gravedad, frecuencia, deteccion, usuario_id)
         VALUES ((SELECT MAX(id) FROM amfe_filas), ?, ?, ?, ?)`,
      )
      .bind(p.gravedad, p.frecuencia, p.deteccion, c.get('user').id),
    conCambios(db, x.id),
  ]);
  return reply<'postAmfesByIdFilas'>(c, { id: r!.meta.last_row_id }, 201);
});

const filaDe = async (c: Context<AppEnv>, x: Guardado) =>
  (await c.env.DB.prepare('SELECT id, valorada FROM amfe_filas WHERE id = ? AND amfe_id = ? AND retirada = 0')
    .bind(param(c, 'fila'), x.id)
    .first<{ id: number; valorada: string }>()) ?? fail(404, 'Ese fallo no existe');

amfes.put('/:id/filas/:fila', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const x = await buscar(c);
  abierto(x);
  const { id } = await filaDe(c, x);
  const f = await camposFila(c, await readOpBody<'putAmfesByIdFilasByFila'>(c));
  await db.batch([
    db
      .prepare(
        'UPDATE amfe_filas SET elemento_id = ?, funcion = ?, fallo = ?, efecto = ?, causa = ?, control = ? WHERE id = ?',
      )
      .bind(...Object.values(f), id),
    conCambios(db, x.id),
  ]);
  return reply<'putAmfesByIdFilasByFila'>(c, { ok: true });
});

/** Volver a puntuarlo, dejarlo como está diciendo por qué, o quitarlo. */
amfes.post('/:id/filas/:fila/decidir', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const x = await buscar(c);
  abierto(x);
  const f = await filaDe(c, x);
  const b = await readOpBody<'postAmfesByIdFilasByFilaDecidir'>(c);
  const que = oneOf(b.que, ['puntuar', 'aceptar', 'quitar'] as const, 'Qué se hace');
  const motivo = text(b.motivo, 'por qué', 500);
  const cambio: D1PreparedStatement[] = [];
  if (que === 'puntuar') {
    const p = leerPuntos(b, escalaDe(x));
    cambio.push(
      // Lo que se aceptó con otra nota ya no vale para esta. El segundo de más es para que una acción terminada justo
      // antes cuente como ya mirada.
      db
        .prepare(
          `UPDATE amfe_filas SET gravedad = ?, frecuencia = ?, deteccion = ?, aceptado = '',
             valorada = strftime('%Y-%m-%d %H:%M:%S', 'now', '+1 second') WHERE id = ?`,
        )
        .bind(p.gravedad, p.frecuencia, p.deteccion, f.id),
      db
        .prepare(
          `INSERT INTO amfe_valoraciones (fila_id, gravedad, frecuencia, deteccion, motivo, usuario_id)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(f.id, p.gravedad, p.frecuencia, p.deteccion, motivo, c.get('user').id),
    );
  } else if (que === 'aceptar')
    cambio.push(db.prepare('UPDATE amfe_filas SET aceptado = ? WHERE id = ?').bind(motivo, f.id));
  else
    cambio.push(
      db.prepare('UPDATE amfe_filas SET retirada = 1 WHERE id = ?').bind(f.id),
      db
        .prepare(
          `UPDATE acciones SET estado = 'descartada' WHERE amfe_fila_id = ? AND estado IN ('pendiente', 'en_curso')`,
        )
        .bind(f.id),
    );
  await db.batch([
    exigir(db, '(SELECT valorada FROM amfe_filas WHERE id = ? AND retirada = 0) = ?', f.id, f.valorada),
    ...cambio,
    conCambios(db, x.id),
  ]);
  await auditar(c, {
    ...{ accion: 'amfe.fallo', modulo: 'mejora', objeto: `amfe_fila:${f.id}`, detalle: que, motivo },
  }).run();
  return reply<'postAmfesByIdFilasByFilaDecidir'>(c, { ok: true });
});
