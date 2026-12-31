import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import {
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
import { leerEnlace } from '../../documentos/domain/documento.ts';
import { filtroDocumentos } from '../../documentos/infra/acceso.ts';
import { comprobarPersona } from '../../mejora/infra/http.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { laQueVale, ORIGENES, type Origen, situacion, tocaMirar } from '../domain/norma.ts';
import { aQueAfecta } from './consultas.ts';

/**
 * Leyes, normas y requisitos que se aplican: qué edición vale, a qué afecta y cuándo se miró por última vez. Una versión
 * nueva no vale hasta que una persona la aprueba con su fecha (ADR 0094). Se monta en /api/normas.
 */
export const normas = new Hono<AppEnv>();

const hoy = () => nowStamp().slice(0, 10);
type Ficha = OpResponse<'getNormasById'>;
type FilaVersion = Ficha['versiones'][number];

interface Fila {
  id: number;
  origen: Origen;
  codigo: string;
  titulo: string;
  ambito: string;
  aplica: string;
  responsable_id: number | null;
  responsable: string | null;
  cada_meses: number;
  retirada: string | null;
  retirada_motivo: string;
  creado: string;
  mirada: string | null;
}
const FILA = `SELECT n.id, n.origen, n.codigo, n.titulo, n.ambito, n.aplica, n.responsable_id, u.nombre AS responsable,
    n.cada_meses, n.retirada, n.retirada_motivo, n.creado,
    (SELECT MAX(m.fecha) FROM norma_comprobaciones m WHERE m.norma_id = n.id) AS mirada
  FROM normas n LEFT JOIN usuarios u ON u.id = n.responsable_id`;

const buscar = async (c: Context<AppEnv>): Promise<Fila> =>
  (await c.env.DB.prepare(`${FILA} WHERE n.id = ? AND n.organizacion_id = ?`)
    .bind(param(c), orgDe(c.get('user')))
    .first<Fila>()) ?? fail(404, 'Esa norma no existe');

const apuntar = (c: Context<AppEnv>, accion: string, id: number | string, detalle: string, motivo = '') =>
  auditar(c, { organizacion_id: orgDe(c.get('user')), accion, objeto: `norma:${id}`, detalle, motivo });

normas.get('/', async (c) => {
  requirePermiso(c, 'documentos.ver');
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const [ns, vs] = await db.batch<Record<string, unknown>>([
    db.prepare(`${FILA} WHERE n.organizacion_id = ? ORDER BY n.codigo LIMIT 1000`).bind(org),
    db
      .prepare(
        `SELECT v.id, v.norma_id, v.edicion, v.desde, v.aprobada FROM norma_versiones v JOIN normas n ON n.id = v.norma_id
         WHERE n.organizacion_id = ?`,
      )
      .bind(org),
  ]);
  const versiones = vs!.results as unknown as (Pick<FilaVersion, 'id' | 'edicion' | 'desde' | 'aprobada'> & {
    norma_id: number;
  })[];
  const dia = hoy();
  return reply<'getNormas'>(
    c,
    (ns!.results as unknown as Fila[]).map((n) => {
      const suyas = versiones.filter((v) => v.norma_id === n.id);
      return {
        ...{ id: n.id, origen: n.origen, codigo: n.codigo, titulo: n.titulo, ambito: n.ambito },
        ...{ responsable: n.responsable, mirada: n.mirada, toca: tocaMirar(n.mirada, n.creado, n.cada_meses) },
        edicion: laQueVale(suyas, dia)?.edicion ?? null,
        situacion: situacion(n.retirada, suyas, dia),
        por_aprobar: suyas.some((v) => v.aprobada === null),
      };
    }),
  );
});

/** Por qué esta persona no puede aprobar la versión, o ''. En una ley no vale aprobar lo que ha preparado una misma. */
const porQueNo = (origen: Origen, preparada: number | null, yo: number): string =>
  origen === 'ley' && preparada === yo ? 'La has preparado tú: en una ley la aprueba otra persona' : '';

normas.get('/:id', async (c) => {
  requirePermiso(c, 'documentos.ver');
  const db = c.env.DB;
  const u = c.get('user');
  const n = await buscar(c);
  const [vs, ms, al] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `SELECT v.id, v.edicion, v.enlace, v.apartados, v.cambios, v.impacto, v.desde,
           p.nombre AS preparada_por, v.aprobada, q.nombre AS aprobada_por
         FROM norma_versiones v LEFT JOIN usuarios p ON p.id = v.preparada_por LEFT JOIN usuarios q ON q.id = v.aprobada_por
         WHERE v.norma_id = ? ORDER BY v.aprobada IS NOT NULL, v.desde DESC, v.id DESC LIMIT 200`,
      )
      .bind(n.id),
    db
      .prepare(
        `SELECT m.id, m.fecha, m.nota, p.nombre AS quien FROM norma_comprobaciones m
         LEFT JOIN usuarios p ON p.id = m.usuario_id WHERE m.norma_id = ? ORDER BY m.fecha DESC, m.id DESC LIMIT 100`,
      )
      .bind(n.id),
    db
      .prepare(
        'SELECT activo_id, clase_id, documento_id, habilitacion, inspeccion FROM norma_alcances WHERE norma_id = ?',
      )
      .bind(n.id),
  ]);
  const versiones = vs!.results as unknown as FilaVersion[];
  const abierta = await abiertaDe(db, n.id);
  const de = <T>(k: string) => al!.results.flatMap((x) => (x[k] === null ? [] : [x[k] as T]));
  return reply<'getNormasById'>(c, {
    ...n,
    toca: tocaMirar(n.mirada, n.creado, n.cada_meses),
    situacion: situacion(n.retirada, versiones, hoy()),
    vale: laQueVale(versiones, hoy())?.id ?? null,
    no_puede_aprobar: abierta ? porQueNo(n.origen, abierta.preparada_por, u.id) : '',
    versiones,
    comprobaciones: ms!.results as unknown as Ficha['comprobaciones'],
    alcance: {
      ...{ activos: de<number>('activo_id'), clases: de<number>('clase_id'), documentos: de<number>('documento_id') },
      ...{ habilitaciones: de<string>('habilitacion'), inspecciones: de<string>('inspeccion') },
    },
    afecta: await aQueAfecta(db, u, n.id),
  });
});

async function campos(c: Context<AppEnv>, propia = 0) {
  const b = await readOpBody<'postNormas'>(c);
  const org = orgDe(c.get('user'));
  const responsable = optionalId(b.responsable_id, 'Responsable');
  if (responsable !== null) await comprobarPersona(c.env.DB, responsable, org);
  const codigo = text(b.codigo, 'cómo se cita', 80);
  if (
    await c.env.DB.prepare('SELECT 1 FROM normas WHERE organizacion_id = ? AND codigo = ? AND id <> ?')
      .bind(org, codigo, propia)
      .first()
  )
    fail(409, `Ya está «${codigo}»`);
  return [
    ...[oneOf(b.origen, ORIGENES, 'De dónde sale'), codigo, text(b.titulo, 'de qué trata', 300)],
    ...[optionalText(b.ambito, 80), optionalText(b.aplica, 1000), responsable],
    optionalInteger(b.cada_meses, 'Cada cuántos meses se mira', 1, 60) ?? 12,
  ] as const;
}

normas.post('/', async (c) => {
  requirePermiso(c, 'documentos.editar');
  const db = c.env.DB;
  const f = await campos(c);
  const [r] = await db.batch<{ id: number }>([
    db
      .prepare(
        `INSERT INTO normas (organizacion_id, origen, codigo, titulo, ambito, aplica, responsable_id, cada_meses)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      )
      .bind(orgDe(c.get('user')), ...f),
    apuntar(c, 'norma.alta', f[1], f[2]),
  ]);
  return reply<'postNormas'>(c, { id: r!.results[0]!.id }, 201);
});

normas.put('/:id', async (c) => {
  requirePermiso(c, 'documentos.editar');
  const db = c.env.DB;
  const n = await buscar(c);
  const f = await campos(c, n.id);
  // Dejar de ser una ley permitiría aprobar lo propio.
  if (f[0] !== 'ley' && porQueNo(n.origen, (await abiertaDe(db, n.id))?.preparada_por ?? null, c.get('user').id))
    fail(409, 'Hay una versión tuya sin aprobar: mientras tanto sigue siendo una ley');
  await db.batch([
    db
      .prepare(
        `UPDATE normas SET origen = ?, codigo = ?, titulo = ?, ambito = ?, aplica = ?, responsable_id = ?, cada_meses = ?
         WHERE id = ?`,
      )
      .bind(...f, n.id),
    apuntar(c, 'norma.cambio', n.id, f[1]),
  ]);
  return reply<'putNormasById'>(c, { ok: true });
});

/** A qué afecta: sustituye a lo que había. Lo que no ve quien lo cambia se queda como estaba. */
normas.put('/:id/alcance', async (c) => {
  requirePermiso(c, 'documentos.editar');
  const db = c.env.DB;
  const u = c.get('user');
  const n = await buscar(c);
  const b = await readOpBody<'putNormasByIdAlcance'>(c);
  const unicos = (v: unknown): string => {
    if (!Array.isArray(v) || v.length > 500) fail(400, 'Falta a qué afecta');
    return JSON.stringify([...new Set(v)]);
  };
  const VISIBLES = `SELECT a.id FROM activos a WHERE ${filtroActivos(u)}`;
  const DOCS = `SELECT d.id FROM documentos d WHERE ${filtroDocumentos(u)}`;
  const partes = [
    ['activo_id', unicos(b.activos), VISIBLES, 'máquina'],
    ['clase_id', unicos(b.clases), 'SELECT id FROM tax_clases', 'clase de máquina'],
    ['documento_id', unicos(b.documentos), DOCS, 'documento'],
    ['habilitacion', unicos(b.habilitaciones), 'SELECT codigo FROM tipos_habilitacion', 'habilitación'],
    ['inspeccion', unicos(b.inspecciones), 'SELECT codigo FROM tipos_inspeccion', 'inspección'],
  ] as const;
  const malas = await db.batch<{ n: number }>(
    partes.map(([, lista, donde]) =>
      db.prepare(`SELECT COUNT(*) AS n FROM json_each(?) WHERE value NOT IN (${donde})`).bind(lista),
    ),
  );
  partes.forEach(([, , , que], i) => {
    if (malas[i]!.results[0]!.n) fail(400, `Has elegido algo que no existe (${que})`);
  });
  await db.batch([
    ...partes.flatMap(([columna, lista, donde]) => [
      db.prepare(`DELETE FROM norma_alcances WHERE norma_id = ? AND ${columna} IN (${donde})`).bind(n.id),
      db
        .prepare(`INSERT INTO norma_alcances (norma_id, ${columna}) SELECT ?, value FROM json_each(?)`)
        .bind(n.id, lista),
    ]),
    apuntar(c, 'norma.alcance', n.id, n.codigo),
  ]);
  return reply<'putNormasByIdAlcance'>(c, { ok: true });
});

const ABIERTA = 'EXISTS (SELECT 1 FROM norma_versiones WHERE norma_id = ? AND aprobada IS NULL)';
const abiertaDe = (db: D1Database, norma: number) =>
  db
    .prepare(
      'SELECT id, edicion, impacto, desde, preparada_por FROM norma_versiones WHERE norma_id = ? AND aprobada IS NULL',
    )
    .bind(norma)
    .first<{ id: number; edicion: string; impacto: string; desde: string; preparada_por: number | null }>();

/** Preparar una versión o cambiar la que se está preparando. Mientras no se aprueba, no vale. */
normas.put('/:id/version', async (c) => {
  requirePermiso(c, 'documentos.editar');
  const db = c.env.DB;
  const u = c.get('user');
  const n = await buscar(c);
  if (n.retirada) fail(409, 'Ya no se aplica');
  const b = await readOpBody<'putNormasByIdVersion'>(c);
  const edicion = text(b.edicion, 'la edición o la fecha del texto', 120);
  const desde = isoDate(b.desde) ?? fail(400, 'Pon desde cuándo se aplica');
  const valores = [
    ...[edicion, leerEnlace(b.enlace), optionalText(b.apartados, 500), optionalText(b.cambios, 2000)],
    ...[optionalText(b.impacto, 2000), desde, u.id],
  ];
  const abierta = await abiertaDe(db, n.id);
  await db.batch([
    exigir(db, `${ABIERTA} = ?`, n.id, abierta ? 1 : 0),
    abierta
      ? db
          .prepare(
            `UPDATE norma_versiones SET edicion = ?, enlace = ?, apartados = ?, cambios = ?, impacto = ?, desde = ?,
               preparada_por = ? WHERE id = ?`,
          )
          .bind(...valores, abierta.id)
      : db
          .prepare(
            `INSERT INTO norma_versiones (edicion, enlace, apartados, cambios, impacto, desde, preparada_por, norma_id)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(...valores, n.id),
    ...(abierta
      ? []
      : sentenciasNotificar(db, {
          ...{ para: 'documentos.aprobar', organizacion: orgDe(u), salvo: u.id, tipo: 'documento' },
          ...{ texto: `Hay que aprobar ${n.codigo}, ${edicion}`.slice(0, 300), enlace: `/normas/${n.id}` },
        })),
    apuntar(c, 'norma.version', n.id, `${n.codigo}: ${edicion}`),
  ]);
  return reply<'putNormasByIdVersion'>(c, { ok: true });
});

normas.delete('/:id/version', async (c) => {
  requirePermiso(c, 'documentos.editar');
  const db = c.env.DB;
  const n = await buscar(c);
  const v = (await abiertaDe(db, n.id)) ?? fail(409, 'No hay ninguna versión sin aprobar');
  await db.batch([
    db.prepare('DELETE FROM norma_versiones WHERE id = ? AND aprobada IS NULL').bind(v.id),
    apuntar(c, 'norma.version', n.id, `${n.codigo}: se descarta ${v.edicion}`),
  ]);
  return reply<'deleteNormasByIdVersion'>(c, { ok: true });
});

/** Aprobar la versión preparada. Pide haber escrito qué hay que hacer, aunque sea «nada». */
normas.post('/:id/aprobar', async (c) => {
  requirePermiso(c, 'documentos.aprobar');
  const db = c.env.DB;
  const u = c.get('user');
  const n = await buscar(c);
  const v = (await abiertaDe(db, n.id)) ?? fail(409, 'No hay ninguna versión sin aprobar');
  const no = porQueNo(n.origen, v.preparada_por, u.id);
  if (no) fail(403, no);
  const b = await readOpBody<'postNormasByIdAprobar'>(c);
  if (b.version !== v.id || b.desde !== v.desde || b.impacto !== v.impacto)
    fail(409, 'Alguien ha cambiado esta versión: vuelve a leerla antes de aprobarla');
  if (!v.impacto) fail(409, 'Falta escribir qué hay que hacer por este cambio');
  const para = n.responsable_id === null ? ('documentos.editar' as const) : [n.responsable_id];
  await db.batch([
    exigir(
      db,
      `EXISTS (SELECT 1 FROM norma_versiones WHERE id = ? AND aprobada IS NULL AND desde = ? AND impacto = ?)`,
      ...[v.id, v.desde, v.impacto],
    ),
    db.prepare('UPDATE norma_versiones SET aprobada = ?, aprobada_por = ? WHERE id = ?').bind(nowStamp(), u.id, v.id),
    // Quien la prepara ha tenido que leerla en su fuente.
    db
      .prepare('INSERT INTO norma_comprobaciones (norma_id, fecha, nota, usuario_id) VALUES (?, ?, ?, ?)')
      .bind(n.id, hoy(), `Se aprueba ${v.edicion}`, u.id),
    ...sentenciasNotificar(db, {
      ...{ para, organizacion: orgDe(u), salvo: u.id, tipo: 'documento', enlace: `/normas/${n.id}` },
      texto: `${n.codigo}, ${v.edicion}: se aplica desde el ${v.desde}`.slice(0, 300),
    }),
    apuntar(c, 'norma.aprobada', n.id, `${n.codigo}: ${v.edicion}, desde el ${v.desde}`),
  ]);
  return reply<'postNormasByIdAprobar'>(c, { ok: true });
});

/** Apuntar que se ha mirado en la fuente si sigue igual. */
normas.post('/:id/comprobaciones', async (c) => {
  requirePermiso(c, 'documentos.editar');
  const db = c.env.DB;
  const n = await buscar(c);
  if (n.retirada) fail(409, 'Ya no se aplica');
  const nota = text(
    (await readOpBody<'postNormasByIdComprobaciones'>(c)).nota,
    'dónde lo has mirado y qué has visto',
    500,
  );
  await db.batch([
    db
      .prepare('INSERT INTO norma_comprobaciones (norma_id, fecha, nota, usuario_id) VALUES (?, ?, ?, ?)')
      .bind(n.id, hoy(), nota, c.get('user').id),
    apuntar(c, 'norma.comprobada', n.id, n.codigo),
  ]);
  return reply<'postNormasByIdComprobaciones'>(c, { ok: true }, 201);
});

/** Dejar de aplicarla desde un día, con su motivo. No se borra. */
normas.post('/:id/retirar', async (c) => {
  requirePermiso(c, 'documentos.aprobar');
  const db = c.env.DB;
  const n = await buscar(c);
  if (n.retirada) fail(409, 'Ya no se aplica');
  const b = await readOpBody<'postNormasByIdRetirar'>(c);
  const motivo = text(b.motivo, 'por qué deja de aplicarse', 300);
  const desde = optionalDate(b.desde, 'Desde cuándo') ?? hoy();
  await db.batch([
    exigir(db, 'EXISTS (SELECT 1 FROM normas WHERE id = ? AND retirada IS NULL)', n.id),
    db.prepare('UPDATE normas SET retirada = ?, retirada_motivo = ? WHERE id = ?').bind(desde, motivo, n.id),
    apuntar(c, 'norma.retirada', n.id, `${n.codigo}, desde el ${desde}`, motivo),
  ]);
  return reply<'postNormasByIdRetirar'>(c, { ok: true });
});
