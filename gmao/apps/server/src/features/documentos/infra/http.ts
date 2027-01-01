import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, filtroActivos, orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import {
  codigoMaestro,
  flag,
  nowStamp,
  oneOf,
  optionalDate,
  optionalId,
  optionalText,
  param,
  text,
} from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { type Notificacion, sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import {
  comprobarFechas,
  type EstadoRevision,
  type Idioma,
  IDIOMAS,
  leerEnlace,
  type Procedencia,
  PROCEDENCIAS,
  situacion,
  type TipoDocumento,
  type TipoEvento,
  TIPOS,
  vale,
  valeHoy,
} from '../domain/documento.ts';
import { enTramo, leerTramo, type Tramo, valePara } from '../domain/aplica.ts';
import { filtroDocumentos, veTodo } from './acceso.ts';
import { ajustes, codigoNuevo, type Dato, datosDe, exigirDatos, leerDatos, sentenciasDatos } from './ajustes.ts';
import { atender } from './atender.ts';
import { coberturas } from './cobertura.ts';
import { distribucion, sentenciasLecturas } from './distribucion.ts';
import { aQuienToca, avisarVisto, leerRevisores, vistos, vistosDe } from './vistos.ts';

/** Documentos con revisiones, aprobación y vigencia. Se monta en /api/documentos. */
export const documentos = new Hono<AppEnv>();
documentos.use('*', conPermiso('documentos.ver'));
documentos.route('/', ajustes);
documentos.route('/', atender);
documentos.route('/', coberturas);
documentos.route('/', distribucion);
documentos.route('/', vistos);

const hoy = () => nowStamp().slice(0, 10);

interface Documento {
  id: number;
  codigo: string;
  titulo: string;
  tipo: TipoDocumento;
  procedencia: Procedencia;
  idioma: Idioma;
  fabricante: string;
  referencia: string;
  palabras: string;
  codigos_antes: string;
  general: 0 | 1;
  critico: 0 | 1;
  responsable_id: number | null;
  responsable: string | null;
  retirado: string | null;
  retirado_motivo: string;
  version: number;
}
interface Revision {
  id: number;
  documento_id: number;
  numero: number;
  estado: EstadoRevision;
  cambios: string;
  contenido: string;
  enlace: string;
  emision: string | null;
  vigor_desde: string | null;
  vigor_hasta: string | null;
  revisar: string | null;
  caduca: string | null;
  enlace_mirado: string | null;
  enlace_funciona: number | null;
  autor_id: number | null;
  autor: string | null;
  enviada_por: number | null;
  publicada: string | null;
  aprobada_por: string | null;
}

const COLUMNAS = `d.id, d.codigo, d.titulo, d.tipo, d.procedencia, d.idioma, d.fabricante, d.referencia, d.palabras, d.codigos_antes,
  d.general, d.critico, d.responsable_id, p.nombre AS responsable, d.retirado, d.retirado_motivo, d.version`;
const DESDE = 'documentos d LEFT JOIN usuarios p ON p.id = d.responsable_id';
const REVISION = `r.id, r.documento_id, r.numero, r.estado, r.cambios, r.contenido, r.enlace, r.emision, r.vigor_desde,
  r.vigor_hasta, r.revisar, r.caduca, r.enlace_mirado, r.enlace_funciona, r.autor_id, au.nombre AS autor, r.enviada_por, r.publicada, ap.nombre AS aprobada_por`;
const DESDE_REVISION = `documento_revisiones r LEFT JOIN usuarios au ON au.id = r.autor_id
  LEFT JOIN usuarios ap ON ap.id = r.aprobada_por`;

async function buscar(c: Context<AppEnv>): Promise<Documento> {
  const d = await c.env.DB.prepare(
    `SELECT ${COLUMNAS} FROM ${DESDE} WHERE d.id = ? AND ${filtroDocumentos(c.get('user'))}`,
  )
    .bind(param(c))
    .first<Documento>();
  return d ?? fail(404, 'Ese documento no existe');
}

const revisionesDe = async (db: D1Database, id: number): Promise<Revision[]> =>
  (
    await db
      .prepare(`SELECT ${REVISION} FROM ${DESDE_REVISION} WHERE r.documento_id = ? ORDER BY r.numero DESC`)
      .bind(id)
      .all<Revision>()
  ).results;

/** Lo que se cambia parte siempre de lo que se estaba viendo: si otra persona lo ha tocado, se avisa. */
function comprobarVersion(d: Documento, version: unknown): void {
  if (version !== d.version) fail(409, 'Otra persona ha cambiado este documento: ábrelo otra vez');
}

/** Las dos primeras sentencias de cada cambio: que nadie se haya adelantado y contar el cambio. */
const alCambiar = (db: D1Database, d: Documento): D1PreparedStatement[] => [
  exigir(db, '(SELECT version FROM documentos WHERE id = ?) = ?', d.id, d.version),
  db.prepare('UPDATE documentos SET version = version + 1 WHERE id = ?').bind(d.id),
];

const evento = (c: Context<AppEnv>, d: number, numero: number | null, tipo: TipoEvento, motivo = '') =>
  c.env.DB.prepare(
    'INSERT INTO documento_eventos (documento_id, numero, tipo, motivo, usuario_id) VALUES (?, ?, ?, ?, ?)',
  ).bind(d, numero, tipo, motivo, c.get('user').id);

const apunte = (c: Context<AppEnv>, d: Documento, accion: string, detalle: string, motivo = '') =>
  auditar(c, {
    accion: `documento.${accion}`,
    objeto: `documento:${d.id}`,
    detalle: `${d.codigo}: ${detalle}`,
    motivo,
  });

const avisar = (c: Context<AppEnv>, d: Documento, para: Notificacion['para'], texto: string) =>
  sentenciasNotificar(c.env.DB, {
    para,
    texto,
    tipo: 'documento',
    enlace: `/documentos/${d.id}`,
    salvo: c.get('user').id,
    organizacion: orgDe(c.get('user')),
  });

interface Ficha {
  valores: (string | number | null)[];
  activos: number[];
  clases: number[];
  modelos: (Tramo & { modelo_id: number })[];
  excluidas: number[];
  datos: Dato[] | null;
}
const CAMPOS = [
  ...['codigo', 'titulo', 'tipo', 'procedencia', 'idioma', 'fabricante', 'referencia', 'palabras'],
  ...['general', 'critico', 'responsable_id'],
];

function leerModelos(v: unknown): Ficha['modelos'] {
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.length > 50) return fail(400, 'Revisa los modelos');
  return (v as Record<string, unknown>[]).map((m) => ({
    modelo_id: optionalId(m.modelo_id, 'Modelo') ?? fail(400, 'Elige el modelo'),
    ...leerTramo(optionalText(m.serie_desde, 60), optionalText(m.serie_hasta, 60)),
  }));
}

async function leerFicha(c: Context<AppEnv>, b: Partial<Record<string, unknown>>, propio: number): Promise<Ficha> {
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const tipo = oneOf(b.tipo, TIPOS, 'Tipo');
  // Sin código, el programa pone el siguiente si los de ese tipo los pone él.
  const suyo = !propio && !b.codigo ? await codigoNuevo(db, org, tipo) : null;
  const codigo = suyo ?? codigoMaestro(b.codigo);
  const general = flag(b.general, false);
  const ids = (v: unknown, que: string, siempre = false): number[] => {
    if ((general && !siempre) || v === undefined) return [];
    if (!Array.isArray(v) || v.length > 200 || !v.every((x) => Number.isInteger(x))) return fail(400, `Revisa ${que}`);
    return [...new Set(v as number[])];
  };
  const activos = ids(b.activos, 'las máquinas');
  const clases = ids(b.clases, 'las clases');
  const modelos = general ? [] : leerModelos(b.modelos);
  const excluidas = ids(b.excluidas, 'las máquinas para las que no vale', true);
  if (excluidas.some((x) => activos.includes(x)))
    fail(400, 'Una misma máquina no puede estar en las que sí y en las que no');
  if (!general && !activos.length && !clases.length && !modelos.length)
    fail(400, 'Di para qué máquinas vale, o que vale para todas');
  const responsable = optionalId(b.responsable_id, 'Responsable');
  const cuantas = async (sql: string, lista: number[]) =>
    lista.length
      ? ((
          await db
            .prepare(`SELECT COUNT(*) AS n FROM ${sql} IN (SELECT value FROM json_each(?))`)
            .bind(JSON.stringify(lista))
            .first<{ n: number }>()
        )?.n ?? 0)
      : 0;
  const maquinas = [...activos, ...excluidas];
  if ((await cuantas(`activos a WHERE ${filtroActivos(c.get('user'))} AND a.id`, maquinas)) !== maquinas.length)
    fail(400, 'Alguna de esas máquinas no existe');
  const deModelo = [...new Set(modelos.map((m) => m.modelo_id))];
  if ((await cuantas('modelos_maquina WHERE id', deModelo)) !== deModelo.length)
    fail(400, 'Alguno de esos modelos no existe');
  if ((await cuantas('tax_clases WHERE id', clases)) !== clases.length) fail(400, 'Alguna de esas clases no existe');
  if (
    responsable !== null &&
    !(await db
      .prepare(
        `SELECT 1 FROM usuarios u JOIN relaciones r ON r.usuario_id = u.id
         WHERE u.id = ? AND u.activo = 1 AND r.organizacion_id = ? AND r.estado = 'activa'
           AND (r.hasta IS NULL OR r.hasta > datetime('now'))`,
      )
      .bind(responsable, org)
      .first())
  )
    fail(400, 'Esa persona no está en la organización');
  const otro = await db
    .prepare('SELECT titulo FROM documentos WHERE organizacion_id = ? AND codigo = ? AND id <> ?')
    .bind(org, codigo, propio)
    .first<{ titulo: string }>();
  if (otro && !suyo) fail(409, `El código ${codigo} ya lo tiene «${otro.titulo}»`);
  return {
    ...{ activos, clases, modelos, excluidas, datos: await leerDatos(c, tipo, b.datos, propio) },
    valores: [
      codigo,
      text(b.titulo, 'el título'),
      tipo,
      oneOf(b.procedencia, PROCEDENCIAS, 'Procedencia'),
      oneOf(b.idioma ?? 'es', IDIOMAS, 'Idioma'),
      optionalText(b.fabricante, 100),
      optionalText(b.referencia, 100),
      optionalText(b.palabras, 300),
      general,
      flag(b.critico, false),
      responsable,
    ],
  };
}

const ambitos = (db: D1Database, f: Ficha, id: string, ...ref: (string | number)[]): D1PreparedStatement[] => [
  ...(['activo_id', 'clase_id'] as const).map((columna) =>
    db
      .prepare(`INSERT INTO documento_ambitos (documento_id, ${columna}) SELECT (${id}), value FROM json_each(?)`)
      .bind(...ref, JSON.stringify(columna === 'activo_id' ? f.activos : f.clases)),
  ),
  db
    .prepare(
      `INSERT INTO documento_modelos (documento_id, modelo_id, serie_desde, serie_hasta, prefijo, desde, hasta)
       SELECT (${id}), value ->> 'modelo_id', value ->> 'serie_desde', value ->> 'serie_hasta', value ->> 'prefijo',
         value ->> 'desde', value ->> 'hasta' FROM json_each(?)`,
    )
    .bind(...ref, JSON.stringify(f.modelos)),
  db
    .prepare(`INSERT INTO documento_exclusiones (documento_id, activo_id) SELECT (${id}), value FROM json_each(?)`)
    .bind(...ref, JSON.stringify(f.excluidas)),
];

documentos.get('/', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const activo = Number(c.req.query('activo_id')) || null;
  const deMaquina = activo
    ? `AND EXISTS (SELECT 1 FROM activos a WHERE a.id = ?1 AND ${filtroActivos(u)} AND ${valePara()})`
    : '';
  const { results: docs } = await db
    .prepare(
      `SELECT ${COLUMNAS}, (SELECT GROUP_CONCAT(COALESCE(a.codigo, k.nombre), ', ') FROM documento_ambitos x
         LEFT JOIN activos a ON a.id = x.activo_id AND ${filtroActivos(u)} LEFT JOIN tax_clases k ON k.id = x.clase_id
         WHERE x.documento_id = d.id) AS para,
         (SELECT GROUP_CONCAT(n.nombre, ', ') FROM (SELECT DISTINCT mm.nombre FROM documento_modelos dm
           JOIN modelos_maquina mm ON mm.id = dm.modelo_id WHERE dm.documento_id = d.id) n) AS para_modelos,
         (SELECT GROUP_CONCAT(x.valor, ' ') FROM documento_datos x WHERE x.documento_id = d.id) AS datos,
         EXISTS (SELECT 1 FROM documento_revisiones r JOIN documento_lecturas l ON l.revision_id = r.id
           WHERE r.documento_id = d.id AND l.usuario_id = ${Number(u.id)} AND l.leido IS NULL AND l.quitada IS NULL
             AND ${valeHoy('r')}) AS por_leer,
         EXISTS (SELECT 1 FROM documento_revisiones r JOIN documento_vistos v ON v.revision_id = r.id
           WHERE r.documento_id = d.id AND r.estado = 'en_revision' AND v.usuario_id = ${Number(u.id)} AND v.dado IS NULL
             AND NOT EXISTS (SELECT 1 FROM documento_vistos o WHERE o.revision_id = r.id AND o.dado IS NULL
               AND o.orden < v.orden)) AS por_mirar
       FROM ${DESDE} WHERE ${filtroDocumentos(u)} ${deMaquina} ORDER BY d.general, d.titulo`,
    )
    .bind(...(activo ? [activo] : []))
    .all<
      Documento & {
        para: string | null;
        para_modelos: string | null;
        datos: string | null;
        por_leer: number;
        por_mirar: number;
      }
    >();
  const { results: revs } = await db
    .prepare(
      `SELECT r.id, r.documento_id, r.numero, r.estado, r.vigor_desde, r.vigor_hasta, r.revisar, r.caduca
       FROM documento_revisiones r JOIN documentos d ON d.id = r.documento_id WHERE ${filtroDocumentos(u)}`,
    )
    .all<
      Pick<Revision, 'id' | 'documento_id' | 'numero' | 'estado' | 'vigor_desde' | 'vigor_hasta' | 'revisar' | 'caduca'>
    >();
  const porDocumento = new Map<number, typeof revs>();
  for (const r of revs) porDocumento.set(r.documento_id, [...(porDocumento.get(r.documento_id) ?? []), r]);
  const dia = hoy();
  return reply<'getDocumentos'>(
    c,
    docs.map((d) => {
      const suyas = porDocumento.get(d.id) ?? [];
      const actual = suyas.find((r) => vale(r, dia));
      const abierta = veTodo(u) ? suyas.find((r) => r.estado !== 'publicada') : undefined;
      return {
        id: d.id,
        codigo: d.codigo,
        titulo: d.titulo,
        tipo: d.tipo,
        fabricante: d.fabricante,
        referencia: d.referencia,
        palabras: d.palabras,
        datos: d.datos ?? '',
        codigos_antes: d.codigos_antes,
        general: d.general === 1,
        critico: d.critico === 1,
        responsable: d.responsable,
        para: [d.para, d.para_modelos].filter(Boolean).join(', '),
        situacion: situacion(d, suyas, dia),
        por_leer: d.por_leer === 1,
        por_mirar: d.por_mirar === 1,
        vigente: actual ? actual.numero : null,
        revisar: actual?.revisar ?? null,
        caduca: actual?.caduca ?? null,
        abierta: abierta && abierta.estado !== 'publicada' ? { numero: abierta.numero, estado: abierta.estado } : null,
      };
    }),
  );
});

documentos.get('/:id', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const d = await buscar(c);
  const todas = await revisionesDe(db, d.id);
  const dia = hoy();
  const pedidos = await vistosDe(db, d.id);
  const meToca = (r: Revision) =>
    r.estado === 'en_revision' && pedidos.some((v) => v.revision_id === r.id && v.usuario_id === u.id);
  const revisiones = veTodo(u) ? todas : todas.filter((r) => vale(r, dia) || meToca(r));
  const [archivos, amb, eventos, modelos, excluidas, dudas] = await Promise.all([
    db
      .prepare(
        `SELECT a.id, a.entidad_id, a.nombre, a.tipo, a.huella FROM adjuntos a
         JOIN documento_revisiones r ON a.entidad = 'revision' AND r.id = a.entidad_id
         WHERE r.documento_id = ? ORDER BY a.id`,
      )
      .bind(d.id)
      .all<{ id: number; entidad_id: number; nombre: string; tipo: string; huella: string | null }>(),
    db
      .prepare(
        `SELECT a.id AS activo_id, a.codigo, a.nombre, k.id AS clase_id, k.nombre AS clase FROM documento_ambitos x
         LEFT JOIN activos a ON a.id = x.activo_id AND ${filtroActivos(u)} LEFT JOIN tax_clases k ON k.id = x.clase_id
         WHERE x.documento_id = ? ORDER BY k.nombre, a.codigo`,
      )
      .bind(d.id)
      .all<{
        activo_id: number | null;
        codigo: string | null;
        nombre: string | null;
        clase_id: number | null;
        clase: string | null;
      }>(),
    veTodo(u)
      ? db
          .prepare(
            `SELECT e.id, e.numero, e.tipo, e.motivo, e.creado, p.nombre AS persona FROM documento_eventos e
             LEFT JOIN usuarios p ON p.id = e.usuario_id WHERE e.documento_id = ? ORDER BY e.id DESC LIMIT 50`,
          )
          .bind(d.id)
          .all<{
            id: number;
            numero: number | null;
            tipo: TipoEvento;
            motivo: string;
            creado: string;
            persona: string | null;
          }>()
      : null,
    db
      .prepare(
        `SELECT x.modelo_id, m.fabricante || ' ' || m.nombre AS nombre, x.serie_desde, x.serie_hasta, x.prefijo, x.desde,
           x.hasta FROM documento_modelos x JOIN modelos_maquina m ON m.id = x.modelo_id WHERE x.documento_id = ? ORDER BY x.id`,
      )
      .bind(d.id)
      .all<Tramo & { modelo_id: number; nombre: string }>(),
    db
      .prepare(
        `SELECT a.id, a.codigo, a.nombre FROM documento_exclusiones x JOIN activos a ON a.id = x.activo_id
         WHERE x.documento_id = ? AND ${filtroActivos(u)} ORDER BY a.codigo`,
      )
      .bind(d.id)
      .all<{ id: number; codigo: string; nombre: string }>(),
    // Las de esos modelos para las que no vale: de ellas se separan las que no se sabe.
    db
      .prepare(
        `SELECT a.id, a.codigo, a.nombre, a.modelo_id, a.numero_serie FROM activos a JOIN documentos d ON d.id = ?1
         WHERE a.modelo_id IN (SELECT modelo_id FROM documento_modelos WHERE documento_id = ?1) AND a.estado <> 'baja'
           AND ${filtroActivos(u)} AND NOT ${valePara()}
           AND NOT EXISTS (SELECT 1 FROM documento_exclusiones e WHERE e.documento_id = ?1 AND e.activo_id = a.id)
         ORDER BY a.codigo`,
      )
      .bind(d.id)
      .all<{ id: number; codigo: string; nombre: string; modelo_id: number; numero_serie: string }>(),
  ]);
  const abierta = todas.find((r) => r.estado === 'en_revision');
  const suyos = pedidos.filter((v) => v.revision_id === abierta?.id);
  const toca = new Set(aQuienToca(suyos));
  return reply<'getDocumentosById'>(c, {
    ...d,
    general: d.general === 1,
    critico: d.critico === 1,
    situacion: situacion(d, todas, dia),
    activos: amb.results.flatMap((x) =>
      x.activo_id === null ? [] : [{ id: x.activo_id, codigo: x.codigo!, nombre: x.nombre! }],
    ),
    clases: amb.results.flatMap((x) => (x.clase_id === null ? [] : [{ id: x.clase_id, nombre: x.clase! }])),
    modelos: modelos.results.map(({ modelo_id, nombre, serie_desde, serie_hasta }) => ({
      ...{ modelo_id, nombre, serie_desde, serie_hasta },
    })),
    excluidas: excluidas.results,
    sin_saber: dudas.results
      .filter((a) => modelos.results.some((m) => m.modelo_id === a.modelo_id && enTramo(m, a.numero_serie) === null))
      .map(({ id, codigo, nombre }) => ({ id, codigo, nombre })),
    revisiones: revisiones.map((r) => ({
      id: r.id,
      numero: r.numero,
      estado: r.estado,
      cambios: r.cambios,
      contenido: r.contenido,
      enlace: r.enlace,
      enlace_mirado: r.enlace_mirado,
      enlace_funciona: r.enlace_funciona === null ? null : r.enlace_funciona === 1,
      emision: r.emision,
      vigor_desde: r.vigor_desde,
      vigor_hasta: r.vigor_hasta,
      revisar: r.revisar,
      caduca: r.caduca,
      autor: r.autor,
      publicada: r.publicada,
      aprobada_por: r.aprobada_por,
      vale: vale(r, dia),
      vistos: pedidos
        .filter((v) => v.revision_id === r.id)
        .map(({ id, usuario_id, persona, dado }) => ({ id, usuario_id, persona, dado })),
      archivos: archivos.results
        .filter((a) => a.entidad_id === r.id)
        .map(({ id, nombre, tipo, huella }) => ({ id, nombre, tipo, huella })),
    })),
    eventos: eventos?.results ?? [],
    datos: await datosDe(c, d.id),
    puede_editar: tiene(u, 'documentos.editar'),
    no_puede_aprobar: abierta ? (await porQueNoAprueba(c, d, abierta)) || faltanVistos(suyos) : '',
    mi_visto: [...toca].find((v) => v.usuario_id === u.id)?.id ?? null,
  });
});

/** Da de alta la ficha y su primera revisión. */
async function crear(c: Context<AppEnv>, f: Ficha): Promise<number> {
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const suyo = 'SELECT id FROM documentos WHERE organizacion_id = ? AND codigo = ?';
  const codigo = f.valores[0] as string;
  const [alta] = await db.batch<{ id: number }>([
    db
      .prepare(
        `INSERT INTO documentos (${CAMPOS.join(', ')}, organizacion_id)
         VALUES (${CAMPOS.map(() => '?').join(', ')}, ?) RETURNING id`,
      )
      .bind(...f.valores, org),
    ...ambitos(db, f, suyo, org, codigo),
    ...sentenciasDatos(db, f.datos, suyo, org, codigo),
    db
      .prepare(
        `INSERT INTO documento_revisiones (documento_id, numero, cambios, autor_id) SELECT (${suyo}), 1, 'Primera', ?`,
      )
      .bind(org, codigo, c.get('user').id),
  ]);
  return alta!.results[0]!.id;
}

documentos.post('/', async (c) => {
  requirePermiso(c, 'documentos.editar');
  const b = await readOpBody<'postDocumentos'>(c);
  const f = await leerFicha(c, b, 0);
  for (let intento = 1; ; intento++)
    try {
      return reply<'postDocumentos'>(c, { id: await crear(c, f), codigo: f.valores[0] as string }, 201);
    } catch (e) {
      // Otra persona ha cogido el mismo número a la vez: se pide el siguiente.
      if (b.codigo || intento === 5 || !String(e).includes('UNIQUE')) throw e;
      f.valores[0] = await codigoNuevo(c.env.DB, orgDe(c.get('user')), f.valores[2] as TipoDocumento);
    }
});

documentos.put('/:id', async (c) => {
  requirePermiso(c, 'documentos.editar');
  const db = c.env.DB;
  const d = await buscar(c);
  const b = await readOpBody<'putDocumentosById'>(c);
  comprobarVersion(d, b.version);
  // Quitarle lo de crítico permitiría aprobar lo propio: lo hace quien aprueba.
  if (d.critico && !flag(b.critico, true) && !tiene(c.get('user'), 'documentos.aprobar'))
    fail(403, 'Que deje de ser de seguridad lo decide quien aprueba los documentos');
  const f = await leerFicha(c, { critico: d.critico, ...b }, d.id);
  await db.batch([
    ...alCambiar(db, d),
    db
      .prepare(`UPDATE documentos SET ${CAMPOS.map((x) => `${x} = ?`).join(', ')} WHERE id = ?`)
      .bind(...f.valores, d.id),
    // El código de antes puede estar escrito en un papel o en una orden: se sigue encontrando por él.
    ...(f.valores[0] === d.codigo
      ? []
      : [
          db
            .prepare('UPDATE documentos SET codigos_antes = substr(trim(? || ? || codigos_antes), 1, 300) WHERE id = ?')
            .bind(d.codigo, ' ', d.id),
        ]),
    // Las máquinas que esta persona no ve se quedan como estaban.
    db
      .prepare(
        `DELETE FROM documento_ambitos WHERE documento_id = ? AND (clase_id IS NOT NULL
           OR activo_id IN (SELECT a.id FROM activos a WHERE ${filtroActivos(c.get('user'))}))`,
      )
      .bind(d.id),
    db.prepare('DELETE FROM documento_modelos WHERE documento_id = ?').bind(d.id),
    db
      .prepare(
        `DELETE FROM documento_exclusiones WHERE documento_id = ?
           AND activo_id IN (SELECT a.id FROM activos a WHERE ${filtroActivos(c.get('user'))})`,
      )
      .bind(d.id),
    ...ambitos(db, f, '?', d.id),
    ...sentenciasDatos(db, f.datos, '?', d.id),
    apunte(c, d, 'ficha', 'cambios en la ficha'),
  ]);
  return reply<'putDocumentosById'>(c, { ok: true });
});

/** La revisión que se está preparando, si está en el estado que hace falta. */
async function abiertaEn(db: D1Database, d: Documento, estado: 'borrador' | 'en_revision'): Promise<Revision> {
  const r = (await revisionesDe(db, d.id)).find((x) => x.estado !== 'publicada');
  if (!r) return fail(409, 'No hay ninguna revisión preparándose');
  if (r.estado !== estado)
    fail(409, estado === 'borrador' ? 'Está pendiente de aprobar: no se puede cambiar' : 'Todavía no se ha enviado');
  return r;
}

/** Empezar otra revisión, en blanco o con el texto y los archivos de la última publicada. */
documentos.post('/:id/revisiones', async (c) => {
  requirePermiso(c, 'documentos.editar');
  const db = c.env.DB;
  const yo = c.get('user').id;
  const d = await buscar(c);
  const b = await readOpBody<'postDocumentosByIdRevisiones'>(c);
  comprobarVersion(d, b.version);
  const cambios = text(b.cambios, 'qué cambia', 500);
  const todas = await revisionesDe(db, d.id);
  if (todas.some((r) => r.estado !== 'publicada')) fail(409, 'Ya hay una revisión preparándose');
  const ultima = todas[0]!;
  const nueva = '(SELECT id FROM documento_revisiones WHERE documento_id = ? AND numero = ?)';
  await db.batch([
    ...alCambiar(db, d),
    db
      .prepare(
        `INSERT INTO documento_revisiones (documento_id, numero, cambios, contenido, enlace, autor_id)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(d.id, ultima.numero + 1, cambios, b.copiar ? ultima.contenido : '', b.copiar ? ultima.enlace : '', yo),
    ...(b.copiar
      ? [
          db
            .prepare(
              `INSERT INTO adjuntos (entidad, entidad_id, nombre, tipo, tamano, datos, subido_por, huella, retenido,
                 liberado, liberado_por, liberado_motivo)
               SELECT entidad, ${nueva}, nombre, tipo, tamano, datos, ?, huella, retenido, liberado, liberado_por,
                 liberado_motivo FROM adjuntos WHERE entidad = 'revision' AND entidad_id = ?`,
            )
            .bind(d.id, ultima.numero + 1, yo, ultima.id),
        ]
      : []),
  ]);
  return reply<'postDocumentosByIdRevisiones'>(c, { ok: true }, 201);
});

documentos.put('/:id/borrador', async (c) => {
  requirePermiso(c, 'documentos.editar');
  const db = c.env.DB;
  const d = await buscar(c);
  const b = await readOpBody<'putDocumentosByIdBorrador'>(c);
  comprobarVersion(d, b.version);
  const r = await abiertaEn(db, d, 'borrador');
  await db.batch([
    ...alCambiar(db, d),
    db
      .prepare(
        'UPDATE documento_revisiones SET cambios = ?, contenido = ?, enlace = ?, emision = ?, autor_id = ? WHERE id = ?',
      )
      .bind(
        text(b.cambios, 'qué cambia', 500),
        optionalText(b.contenido, 20_000),
        leerEnlace(b.enlace),
        optionalDate(b.emision, 'Fecha del documento'),
        c.get('user').id,
        r.id,
      ),
  ]);
  return reply<'putDocumentosByIdBorrador'>(c, { ok: true });
});

/** Descartar lo que se está preparando. Si nunca se publicó nada, se borra el documento entero. */
documentos.delete('/:id/borrador', async (c) => {
  requirePermiso(c, 'documentos.editar');
  const db = c.env.DB;
  const d = await buscar(c);
  const r = await abiertaEn(db, d, 'borrador');
  const entero = r.numero === 1;
  await db.batch([
    ...alCambiar(db, d),
    db.prepare("DELETE FROM adjuntos WHERE entidad = 'revision' AND entidad_id = ?").bind(r.id),
    entero
      ? db.prepare('DELETE FROM documentos WHERE id = ?').bind(d.id)
      : db.prepare('DELETE FROM documento_revisiones WHERE id = ?').bind(r.id),
    ...(entero ? [] : [evento(c, d.id, r.numero, 'descartada', r.cambios)]),
    apunte(c, d, 'descartado', `revisión ${r.numero}, sin publicar`),
  ]);
  return reply<'deleteDocumentosByIdBorrador'>(c, { borrado: entero });
});

documentos.post('/:id/enviar', async (c) => {
  requirePermiso(c, 'documentos.editar');
  const db = c.env.DB;
  const yo = c.get('user').id;
  const d = await buscar(c);
  const b = await readOpBody<'postDocumentosByIdEnviar'>(c);
  comprobarVersion(d, b.version);
  const r = await abiertaEn(db, d, 'borrador');
  const { results } = await db
    .prepare(
      "SELECT nombre, COALESCE(retenido, '') <> '' AND liberado IS NULL AS retenido FROM adjuntos WHERE entidad = 'revision' AND entidad_id = ?",
    )
    .bind(r.id)
    .all<{ nombre: string; retenido: number }>();
  if (!results.length && !r.contenido && !r.enlace) fail(409, 'Está vacío: añade un archivo, un texto o un enlace');
  const malo = results.find((a) => a.retenido);
  if (malo) fail(409, `«${malo.nombre}» está retenido: permite abrirlo o quítalo antes de enviarlo`);
  await exigirDatos(db, orgDe(c.get('user')), d);
  const revisores = await leerRevisores(c, b.revisores);
  const primeros = b.en_orden ? revisores.slice(0, 1) : revisores;
  await db.batch([
    ...alCambiar(db, d),
    ...revisores.map((p, i) =>
      db
        .prepare('INSERT INTO documento_vistos (revision_id, usuario_id, orden) VALUES (?, ?, ?)')
        .bind(r.id, p, b.en_orden ? i + 1 : 1),
    ),
    db
      .prepare("UPDATE documento_revisiones SET estado = 'en_revision', enviada = ?, enviada_por = ? WHERE id = ?")
      .bind(nowStamp(), yo, r.id),
    evento(c, d.id, r.numero, 'enviada', r.cambios),
    ...(revisores.length
      ? avisarVisto(db, d, r.numero, primeros)
      : avisar(c, d, 'documentos.aprobar', `Hay que aprobar ${d.codigo} «${d.titulo}», revisión ${r.numero}`)),
  ]);
  return reply<'postDocumentosByIdEnviar'>(c, { ok: true });
});

documentos.post('/:id/devolver', async (c) => {
  requirePermiso(c, 'documentos.aprobar');
  const db = c.env.DB;
  const d = await buscar(c);
  const b = await readOpBody<'postDocumentosByIdDevolver'>(c);
  comprobarVersion(d, b.version);
  const motivo = text(b.motivo, 'qué hay que corregir', 500);
  const r = await abiertaEn(db, d, 'en_revision');
  await db.batch([
    ...alCambiar(db, d),
    db.prepare("UPDATE documento_revisiones SET estado = 'borrador' WHERE id = ?").bind(r.id),
    db.prepare('DELETE FROM documento_vistos WHERE revision_id = ?').bind(r.id),
    evento(c, d.id, r.numero, 'devuelta', motivo),
    ...avisar(c, d, r.enviada_por ? [r.enviada_por] : [], `Hay que corregir ${d.codigo} «${d.titulo}»: ${motivo}`),
  ]);
  return reply<'postDocumentosByIdDevolver'>(c, { ok: true });
});

const faltanVistos = (suyos: { persona: string; dado: string | null }[]): string => {
  const quien = suyos.filter((v) => !v.dado).map((v) => v.persona);
  return quien.length ? `Falta el visto bueno de ${quien.join(', ')}` : '';
};

/** Por qué esta persona no puede aprobar la revisión, o ''. En un documento de seguridad no vale aprobar lo propio. */
async function porQueNoAprueba(c: Context<AppEnv>, d: Documento, r: Revision): Promise<string> {
  const yo = c.get('user').id;
  if (!tiene(c.get('user'), 'documentos.aprobar')) return 'La aprueba quien tiene permiso para ello';
  if (!d.critico) return '';
  const suyo =
    r.autor_id === yo ||
    r.enviada_por === yo ||
    (await c.env.DB.prepare(
      "SELECT 1 FROM adjuntos WHERE entidad = 'revision' AND entidad_id = ? AND subido_por = ? LIMIT 1",
    )
      .bind(r.id, yo)
      .first());
  return suyo ? 'Es un documento de seguridad y lo has preparado tú: lo tiene que aprobar otra persona' : '';
}

/** Aprobar y publicar. Desde ese momento la revisión no cambia, y la de antes deja de valer cuando empieza esta. */
documentos.post('/:id/aprobar', async (c) => {
  requirePermiso(c, 'documentos.aprobar');
  const db = c.env.DB;
  const d = await buscar(c);
  const b = await readOpBody<'postDocumentosByIdAprobar'>(c);
  comprobarVersion(d, b.version);
  const r = await abiertaEn(db, d, 'en_revision');
  const no = await porQueNoAprueba(c, d, r);
  if (no) fail(403, no);
  const faltan = faltanVistos((await vistosDe(db, d.id)).filter((v) => v.revision_id === r.id));
  if (faltan) fail(409, faltan);
  const fechas = {
    vigor_desde: optionalDate(b.vigor_desde, 'Desde cuándo vale') ?? hoy(),
    revisar: optionalDate(b.revisar, 'Próxima revisión'),
    caduca: optionalDate(b.caduca, 'Caducidad'),
  };
  const ultima = (await revisionesDe(db, d.id)).find((x) => x.estado === 'publicada' && x.vigor_hasta === null);
  comprobarFechas(fechas, ultima ? { numero: ultima.numero, vigor_desde: ultima.vigor_desde! } : null, hoy());
  await db.batch([
    ...alCambiar(db, d),
    db
      .prepare(
        "UPDATE documento_revisiones SET vigor_hasta = ? WHERE documento_id = ? AND estado = 'publicada' AND vigor_hasta IS NULL",
      )
      .bind(fechas.vigor_desde, d.id),
    db
      .prepare(
        `UPDATE documento_revisiones SET estado = 'publicada', publicada = ?, aprobada_por = ?, vigor_desde = ?, revisar = ?,
           caduca = ?, manifiesto = (SELECT COALESCE(json_group_array(json_object('nombre', nombre, 'huella', huella)), '[]')
             FROM adjuntos WHERE entidad = 'revision' AND entidad_id = ?) WHERE id = ?`,
      )
      .bind(nowStamp(), c.get('user').id, fechas.vigor_desde, fechas.revisar, fechas.caduca, r.id, r.id),
    db.prepare("UPDATE documentos SET retirado = NULL, retirado_motivo = '' WHERE id = ?").bind(d.id),
    evento(c, d.id, r.numero, 'publicada'),
    apunte(c, d, 'aprobado', `revisión ${r.numero}, vale desde el ${fechas.vigor_desde}`),
    ...avisar(c, d, r.enviada_por ? [r.enviada_por] : [], `Aprobado ${d.codigo} «${d.titulo}», revisión ${r.numero}`),
    ...sentenciasLecturas(db, d.id),
  ]);
  return reply<'postDocumentosByIdAprobar'>(c, { ok: true });
});

/** Dejar de usarlo ya. Si es por un riesgo, se avisa a quien tiene trabajos abiertos en sus máquinas. */
documentos.post('/:id/retirar', async (c) => {
  requirePermiso(c, 'documentos.aprobar');
  const db = c.env.DB;
  const d = await buscar(c);
  const b = await readOpBody<'postDocumentosByIdRetirar'>(c);
  comprobarVersion(d, b.version);
  const motivo = text(b.motivo, 'el motivo', 300);
  const dia = hoy();
  const enUso = (await revisionesDe(db, d.id)).filter(
    (r) => r.estado === 'publicada' && (r.vigor_hasta === null || r.vigor_hasta > dia),
  );
  if (!enUso.length) fail(409, 'No tiene ninguna revisión que valga');
  const { results: trabajos } = b.riesgo
    ? await db
        .prepare(
          `SELECT DISTINCT o.asignado_id AS id FROM ordenes o JOIN activos a ON a.id = o.activo_id
             JOIN documentos d ON d.id = ?2
           WHERE a.organizacion_id = ?1 AND o.asignado_id IS NOT NULL
             AND o.estado IN ('asignada', 'en_curso', 'en_espera') AND ${valePara()}`,
        )
        .bind(orgDe(c.get('user')), d.id)
        .all<{ id: number }>()
    : { results: [] };
  const aviso = `NO USAR ${d.codigo} «${d.titulo}», retirado por riesgo: ${motivo}`;
  await db.batch([
    ...alCambiar(db, d),
    db
      .prepare(
        `UPDATE documento_revisiones SET vigor_hasta = MAX(vigor_desde, ?) WHERE documento_id = ? AND estado = 'publicada'
           AND (vigor_hasta IS NULL OR vigor_hasta > ?)`,
      )
      .bind(dia, d.id, dia),
    db.prepare('UPDATE documentos SET retirado = ?, retirado_motivo = ? WHERE id = ?').bind(nowStamp(), motivo, d.id),
    evento(c, d.id, enUso.at(-1)!.numero, 'retirado', b.riesgo ? `Por riesgo: ${motivo}` : motivo),
    apunte(c, d, 'retirado', b.riesgo ? 'por riesgo' : 'ya no se usa', motivo),
    ...(b.riesgo
      ? [
          ...avisar(c, d, 'ordenes.planificar', aviso),
          ...sentenciasNotificar(db, {
            para: trabajos.map((t) => t.id),
            texto: aviso,
            tipo: 'documento',
            enlace: '/ordenes?mias=1',
            salvo: c.get('user').id,
          }),
        ]
      : []),
  ]);
  return reply<'postDocumentosByIdRetirar'>(c, { ok: true, avisados: trabajos.length });
});
