import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { ApiException, fail } from '../../../shared/errors.ts';
import { flag, oneOf, optionalText, text } from '../../../shared/http.ts';
import { leerFilas } from '../../importar/domain/filas.ts';
import {
  activoDe,
  comprobarConversion,
  comprobarExterno,
  comprobarIdioma,
  comprobarPaso,
  convertir,
  ESTADOS_MAESTRO,
  type EstadoMaestro,
  NOMBRE_ESTADO,
  posiblesDuplicados,
} from '../domain/gobierno.ts';
import { LISTAS } from '../domain/listas.ts';
import { normalizar } from '../domain/normalizar.ts';
import {
  ambitoDe,
  codigoVisible,
  type FilaMaestra,
  leerTabla,
  listaDe,
  nombreLibre,
  requireCambiar,
  sentenciaFicha,
  validarMaestros,
  visibles,
} from './fichas.ts';
import { apunteMaestro, avisarPropuesta, codigoNuevo, comoEntra, extras } from './http.ts';

/**
 * El gobierno de las tablas maestras: estados (con la validación por otra persona), consolidar duplicados, códigos
 * de otros sistemas, nombres en otros idiomas, carga desde una hoja de cálculo y conversión de unidades. Se monta en
 * /api/maestros, antes de las rutas de siempre.
 */
export const gobiernoMaestros = new Hono<AppEnv>();

const UNIDADES = { ...LISTAS.unidades, clave: 'unidades' as const };

/** Una unidad por su código o su símbolo (tal cual, o sin distinguir mayúsculas si no hay otra igual). */
function unidad(filas: readonly FilaMaestra[], v: string | undefined) {
  const u = (v ?? '').trim();
  const f =
    filas.find((x) => x.codigo === u || x.detalle === u) ??
    filas.find((x) => x.codigo.toLowerCase() === u.toLowerCase() || x.detalle?.toLowerCase() === u.toLowerCase());
  if (!f || !f.conversion) fail(400, `La unidad «${u}» no está en la tabla de unidades`);
  return {
    codigo: f.codigo,
    simbolo: f.detalle ?? f.codigo,
    dimension: f.conversion.dimension,
    factor: f.conversion.factor,
    desplazamiento: f.conversion.desplazamiento,
  };
}

/** Pasar un valor de una unidad a otra de la misma magnitud. */
gobiernoMaestros.get('/unidades/conversion', async (c) => {
  const filas = await leerTabla(c.env.DB, UNIDADES);
  const valor = Number(c.req.query('valor'));
  const desde = unidad(filas, c.req.query('desde'));
  const hasta = unidad(filas, c.req.query('hasta'));
  return reply<'getMaestrosUnidadesConversion'>(c, {
    valor,
    desde: desde.simbolo,
    hasta: hasta.simbolo,
    resultado: convertir(valor, desde, hasta),
  });
});

/** Cambiar la magnitud de una unidad y cómo se pasa a la unidad base. */
gobiernoMaestros.put('/unidades/:codigo/conversion', async (c) => {
  const db = c.env.DB;
  const codigo = c.req.param('codigo');
  const { f } = await codigoVisible(c, UNIDADES, codigo);
  requireCambiar(c, f);
  const b = await readOpBody<'putMaestrosUnidadesByCodigoConversion'>(c);
  const x = comprobarConversion(b.dimension, b.factor, b.desplazamiento);
  await db.batch([
    db
      .prepare('UPDATE unidades SET dimension = ?, factor = ?, desplazamiento = ? WHERE codigo = ?')
      .bind(x.dimension, x.factor, x.desplazamiento, codigo),
    apunteMaestro(
      c,
      UNIDADES,
      'conversion',
      codigo,
      `${f.conversion?.dimension} ×${f.conversion?.factor ?? '—'} → ${x.dimension} ×${x.factor ?? '—'}${x.desplazamiento ? ` +${x.desplazamiento}` : ''}`,
    ),
  ]);
  return reply<'putMaestrosUnidadesByCodigoConversion'>(c, { ok: true });
});

/** Parejas de códigos que pueden ser el mismo, para revisarlas. Nunca se juntan solas. */
gobiernoMaestros.get('/:lista/duplicados', async (c) => {
  const l = listaDe(c);
  const [filas, ambito] = await Promise.all([leerTabla(c.env.DB, l), ambitoDe(c.env.DB, c.get('user'))]);
  const vivas = visibles(filas, ambito).filter((f) => f.estado !== 'archivado' && f.estado !== 'obsoleto');
  const corto = (f: FilaMaestra) => ({
    codigo: f.codigo,
    nombre: f.nombre,
    estado: f.estado,
    usos: f.usos,
    local: f.local,
  });
  return reply<'getMaestrosByListaDuplicados'>(
    c,
    posiblesDuplicados(vivas).map((d) => ({ a: corto(d.a), b: corto(d.b), motivo: d.motivo })),
  );
});

/** El código propio que corresponde a uno de otro sistema. */
gobiernoMaestros.get('/:lista/correspondencia', async (c) => {
  const l = listaDe(c);
  const { sistema, codigo } = comprobarExterno(c.req.query('sistema'), c.req.query('codigo'));
  const r = await c.env.DB.prepare(
    'SELECT codigo FROM maestro_codigos_externos WHERE lista = ? AND sistema = ? AND codigo_externo = ?',
  )
    .bind(l.clave, sistema, codigo)
    .first<{ codigo: string }>();
  if (!r) fail(404, `No hay ningún código que corresponda a ${codigo} de ${sistema}`);
  return reply<'getMaestrosByListaCorrespondencia'>(c, { codigo: r.codigo });
});

/**
 * Cargar códigos desde una hoja de cálculo. Primero se comprueban todas las filas: errores (falta el nombre, código o
 * nombre repetido…) y avisos de posibles duplicados. Con algún error no se crea nada; con `validar`, solo se
 * comprueba. Los avisos no paran la carga, pero se enseñan antes para que una persona decida.
 */
gobiernoMaestros.post('/:lista/importar', async (c) => {
  const l = listaDe(c);
  const db = c.env.DB;
  const u = c.get('user');
  const b = await readOpBody<'postMaestrosByListaImportar'>(c);
  const entra = comoEntra(c, b.local === true, await validarMaestros(db));
  const filas = leerFilas(b.filas);
  const [todas, ambito] = await Promise.all([leerTabla(db, l), ambitoDe(db, u)]);
  const vistas = visibles(todas, ambito).filter((f) => f.estado !== 'archivado');
  const codigos = new Set(todas.map((f) => f.codigo.toLowerCase()));
  const nombres = new Map(vistas.flatMap((f) => [f.nombre, ...f.sinonimos].map((n) => [normalizar(n), f.codigo])));
  const simbolos = new Set(todas.map((f) => f.detalle));
  const errores: { fila: number; error: string }[] = [];
  const buenas: {
    fila: number;
    codigo: string;
    nombre: string;
    detalle: string | null;
    x: ReturnType<typeof extras>;
  }[] = [];
  filas.forEach((f, i) => {
    const fila = i + 2; // la 1 es la de los títulos
    try {
      const nombre = text(f.nombre, 'el nombre', 120);
      const codigo = codigoNuevo(l, f.codigo || codigoDe(nombre));
      if (codigos.has(codigo.toLowerCase())) throw new ApiException(409, `Ya existe el código ${codigo}`);
      const ya = nombres.get(normalizar(nombre));
      if (ya) throw new ApiException(409, `Ya existe «${nombre}» con el código ${ya}`);
      const detalle = l.detalle
        ? l.detalle.opcional
          ? optionalText(f.detalle, 60)
          : text(f.detalle, l.detalle.nombre.toLowerCase(), 60)
        : null;
      if (l.tabla === 'unidades' && simbolos.has(detalle))
        throw new ApiException(409, `El símbolo «${detalle}» ya existe`);
      const x = extras(l, f, detalle);
      codigos.add(codigo.toLowerCase());
      nombres.set(normalizar(nombre), codigo);
      simbolos.add(detalle);
      buenas.push({ fila, codigo, nombre, detalle, x });
    } catch (e) {
      if (!(e instanceof ApiException)) throw e;
      errores.push({ fila, error: e.message });
    }
  });
  // Posibles duplicados: de cada fila nueva con lo que ya hay y con las demás filas.
  const nuevas = buenas.map((x) => ({ codigo: x.codigo, nombre: x.nombre, fila: x.fila as number | null }));
  const avisos = posiblesDuplicados([
    ...vistas.map((f) => ({ codigo: f.codigo, nombre: f.nombre, fila: null })),
    ...nuevas,
  ])
    .filter((d) => d.a.fila !== null || d.b.fila !== null)
    .map((d) => {
      const nueva = d.b.fila !== null ? d.b : d.a;
      const otra = nueva === d.b ? d.a : d.b;
      return {
        fila: nueva.fila!,
        aviso: `${d.motivo} que «${otra.nombre}» (${otra.fila === null ? `código ${otra.codigo}` : `fila ${otra.fila}`}): revísalo antes de cargar`,
      };
    });
  const crear = !errores.length && b.validar !== true && buenas.length > 0;
  if (crear)
    await db.batch([
      ...buenas.flatMap((x) => [
        db
          .prepare(
            `INSERT INTO ${l.tabla} (codigo, nombre, activo${x.x.map(([k]) => `, ${k}`).join('')})
             VALUES (?, ?, ?${', ?'.repeat(x.x.length)})`,
          )
          .bind(x.codigo, x.nombre, activoDe(entra.estado), ...x.x.map(([, v]) => v)),
        sentenciaFicha(db, l.clave, x.codigo, { ...entra, propuesto_por: u.id }),
      ]),
      apunteMaestro(
        c,
        l,
        'importacion',
        '',
        `${buenas.length} códigos desde una hoja${entra.estado === 'pendiente' ? ', pendientes de validar' : ''}`,
      ),
      ...(entra.estado === 'pendiente' ? avisarPropuesta(c, l, `Se han propuesto ${buenas.length} códigos`) : []),
    ]);
  return reply<'postMaestrosByListaImportar'>(c, {
    total: filas.length,
    validas: buenas.length,
    creadas: crear ? buenas.length : 0,
    estado: entra.estado,
    errores,
    avisos,
  });
});

/** Un código a partir del nombre: las palabras en mayúsculas, sin tildes, unidas por guiones. */
function codigoDe(nombre: string): string {
  return normalizar(nombre).replace(/ñ/g, 'n').toUpperCase().replace(/\s+/g, '-').slice(0, 20).replace(/-$/, '') || 'X';
}

/**
 * Cambiar el estado de un código. Validar uno pendiente lo hace otra persona que no lo propuso (y, en el catálogo
 * común, desde la organización central). Rechazar, suspender, dejar obsoleto o archivar piden motivo.
 */
gobiernoMaestros.post('/:lista/:codigo/estado', async (c) => {
  const l = listaDe(c);
  const db = c.env.DB;
  const u = c.get('user');
  const codigo = c.req.param('codigo');
  const { f } = await codigoVisible(c, l, codigo);
  requireCambiar(c, f);
  const b = await readOpBody<'postMaestrosByListaByCodigoEstado'>(c);
  const estado = oneOf(b.estado, ESTADOS_MAESTRO, 'el estado') as EstadoMaestro;
  comprobarPaso(f.estado, estado);
  const validar = f.estado === 'pendiente' && estado === 'activo';
  if (validar && f.propuesto_por_id === u.id) fail(409, 'Lo has propuesto tú: lo valida otra persona');
  if (estado !== 'activo' && l.fijos?.includes(codigo))
    fail(409, 'El programa usa este código: no se puede dejar de usar');
  const motivo = optionalText(b.motivo, 300);
  if (!motivo && estado !== 'activo' && estado !== 'pendiente')
    fail(400, `Para dejarlo ${NOMBRE_ESTADO[estado]}, di por qué`);
  await db.batch([
    db.prepare(`UPDATE ${l.tabla} SET activo = ? WHERE codigo = ?`).bind(activoDe(estado), codigo),
    sentenciaFicha(db, l.clave, codigo, {
      estado,
      organizacion_id: f.organizacion_id,
      validado_por: validar ? u.id : null,
      motivo,
    }),
    apunteMaestro(c, l, 'estado', codigo, `${NOMBRE_ESTADO[f.estado]} → ${NOMBRE_ESTADO[estado]}`, motivo),
  ]);
  return reply<'postMaestrosByListaByCodigoEstado'>(c, { ok: true });
});

/**
 * Consolidar un código con otro que es el mismo: queda obsoleto, apuntando al que se usa en su lugar. Lo que ya lo
 * usaba no cambia (es historia); lo nuevo se hace con el otro.
 */
gobiernoMaestros.post('/:lista/:codigo/consolidar', async (c) => {
  const l = listaDe(c);
  const db = c.env.DB;
  const codigo = c.req.param('codigo');
  const { f, filas, ambito } = await codigoVisible(c, l, codigo);
  requireCambiar(c, f);
  const b = await readOpBody<'postMaestrosByListaByCodigoConsolidar'>(c);
  const motivo = text(b.motivo, 'el motivo', 300);
  const destino = visibles(filas, ambito).find((x) => x.codigo === b.en);
  if (!destino || destino.codigo === codigo) fail(400, 'Elige otro código de la misma tabla para usar en su lugar');
  if (destino.estado !== 'activo') fail(409, `«${destino.nombre}» no está activo: actívalo antes`);
  // Un código común no se sustituye por uno local: las demás organizaciones no lo verían.
  if (f.organizacion_id === null && destino.organizacion_id !== null)
    fail(409, 'Un código del catálogo común no se sustituye por uno propio de una organización');
  if (l.fijos?.includes(codigo)) fail(409, 'El programa usa este código: no se puede sustituir');
  if (f.estado !== 'activo' && f.estado !== 'suspendido')
    fail(409, `Está ${NOMBRE_ESTADO[f.estado]}: solo se consolida un código activo o suspendido`);
  await db.batch([
    db.prepare(`UPDATE ${l.tabla} SET activo = 0 WHERE codigo = ?`).bind(codigo),
    // Quien lo busque por el nombre de antes, o por otro de los suyos, llega al que se usa ahora.
    ...[f.nombre, ...f.sinonimos]
      .filter((n) => normalizar(n) !== normalizar(destino.nombre))
      .map((n) => ponerSinonimo(db, l.clave, destino.codigo, n, c.get('user').id)),
    sentenciaFicha(db, l.clave, codigo, {
      estado: 'obsoleto',
      organizacion_id: f.organizacion_id,
      sustituido_por: destino.codigo,
      motivo,
    }),
    apunteMaestro(
      c,
      l,
      'consolidacion',
      codigo,
      `${f.nombre} → ${destino.nombre} (${destino.codigo}); lo que ya lo usaba no cambia`,
      motivo,
    ),
  ]);
  return reply<'postMaestrosByListaByCodigoConsolidar'>(c, { ok: true });
});

/** Los códigos de otros sistemas que corresponden a este. */
gobiernoMaestros.get('/:lista/:codigo/externos', async (c) => {
  const l = listaDe(c);
  const codigo = c.req.param('codigo');
  await codigoVisible(c, l, codigo);
  const { results } = await c.env.DB.prepare(
    `SELECT e.sistema, e.codigo_externo, p.nombre AS autor, e.creado FROM maestro_codigos_externos e
     LEFT JOIN usuarios p ON p.id = e.creado_por WHERE e.lista = ? AND e.codigo = ? ORDER BY e.sistema`,
  )
    .bind(l.clave, codigo)
    .all<{ sistema: string; codigo_externo: string; autor: string | null; creado: string }>();
  return reply<'getMaestrosByListaByCodigoExternos'>(c, results);
});

/** Apuntar el código de otro sistema. En cada sistema, un código externo es de un solo código propio. */
gobiernoMaestros.post('/:lista/:codigo/externos', async (c) => {
  const l = listaDe(c);
  const db = c.env.DB;
  const codigo = c.req.param('codigo');
  const { f } = await codigoVisible(c, l, codigo);
  requireCambiar(c, f);
  const b = await readOpBody<'postMaestrosByListaByCodigoExternos'>(c);
  const x = comprobarExterno(b.sistema, b.codigo_externo);
  const ya = await db
    .prepare(
      `SELECT codigo, codigo_externo, sistema FROM maestro_codigos_externos
       WHERE lista = ? AND ((sistema = ? AND codigo_externo = ?) OR (codigo = ? AND sistema = ?))`,
    )
    .bind(l.clave, x.sistema, x.codigo, codigo, x.sistema)
    .first<{ codigo: string; codigo_externo: string }>();
  if (ya?.codigo === codigo) fail(409, `Ya tiene el código ${ya.codigo_externo} de ${x.sistema}: quítalo antes`);
  if (ya) fail(409, `En ${x.sistema}, ${x.codigo} ya corresponde a ${ya.codigo}`);
  await db.batch([
    db
      .prepare(
        'INSERT INTO maestro_codigos_externos (lista, codigo, sistema, codigo_externo, creado_por) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(l.clave, codigo, x.sistema, x.codigo, c.get('user').id),
    apunteMaestro(c, l, 'externo', codigo, `${x.sistema}: ${x.codigo}`),
  ]);
  return reply<'postMaestrosByListaByCodigoExternos'>(c, { ok: true }, 201);
});

gobiernoMaestros.delete('/:lista/:codigo/externos/:sistema', async (c) => {
  const l = listaDe(c);
  const db = c.env.DB;
  const codigo = c.req.param('codigo');
  const sistema = c.req.param('sistema');
  const { f } = await codigoVisible(c, l, codigo);
  requireCambiar(c, f);
  const r = await db
    .prepare('DELETE FROM maestro_codigos_externos WHERE lista = ? AND codigo = ? AND sistema = ?')
    .bind(l.clave, codigo, sistema)
    .run();
  if (!r.meta.changes) fail(404, `No tiene ningún código de ${sistema}`);
  await apunteMaestro(c, l, 'externo', codigo, `Quitado el de ${sistema}`).run();
  return reply<'deleteMaestrosByListaByCodigoExternosBySistema'>(c, { ok: true });
});

/** El nombre del código en otro idioma; vacío, lo quita. El código no cambia. */
gobiernoMaestros.put('/:lista/:codigo/traducciones/:idioma', async (c) => {
  const l = listaDe(c);
  const db = c.env.DB;
  const codigo = c.req.param('codigo');
  const idioma = comprobarIdioma(c.req.param('idioma'));
  const { f } = await codigoVisible(c, l, codigo);
  requireCambiar(c, f);
  const b = await readOpBody<'putMaestrosByListaByCodigoTraduccionesByIdioma'>(c);
  const nombre = optionalText(b.nombre, 120);
  await db.batch([
    nombre
      ? db
          .prepare(
            `INSERT INTO maestro_traducciones (lista, codigo, idioma, nombre) VALUES (?, ?, ?, ?)
             ON CONFLICT (lista, codigo, idioma) DO UPDATE SET nombre = excluded.nombre`,
          )
          .bind(l.clave, codigo, idioma, nombre)
      : db
          .prepare('DELETE FROM maestro_traducciones WHERE lista = ? AND codigo = ? AND idioma = ?')
          .bind(l.clave, codigo, idioma),
    apunteMaestro(c, l, 'traduccion', codigo, `${idioma}: ${nombre || '(quitado)'}`),
  ]);
  return reply<'putMaestrosByListaByCodigoTraduccionesByIdioma'>(c, { ok: true });
});

const ponerSinonimo = (db: D1Database, lista: string, codigo: string, nombre: string, quien: number) =>
  db
    .prepare(
      'INSERT OR IGNORE INTO maestro_sinonimos (lista, codigo, nombre, normal, creado_por) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(lista, codigo, nombre, normalizar(nombre), quien);

/** Las otras formas de llamarlo, todas de una vez (sustituyen a las que había). */
gobiernoMaestros.put('/:lista/:codigo/sinonimos', async (c) => {
  const l = listaDe(c);
  const db = c.env.DB;
  const codigo = c.req.param('codigo');
  const { f, filas, ambito } = await codigoVisible(c, l, codigo);
  requireCambiar(c, f);
  const b = await readOpBody<'putMaestrosByListaByCodigoSinonimos'>(c);
  if (!Array.isArray(b.sinonimos) || b.sinonimos.length > 20) fail(400, 'Como mucho, veinte nombres');
  const nombres = b.sinonimos.map((x) => text(x, 'el nombre', 120));
  // Los que se juntaron con este sí pueden llamarse igual: ya no se usan.
  const otras = visibles(filas, ambito).filter(
    (x) => x.codigo !== codigo && x.estado !== 'archivado' && x.sustituido_por !== codigo,
  );
  const puestos = new Set([normalizar(f.nombre)]);
  const quedan = nombres.filter((n) => {
    const k = normalizar(n);
    if (!k) fail(400, `«${n}» no tiene letras ni números`);
    nombreLibre(n, otras);
    return puestos.has(k) ? false : Boolean(puestos.add(k));
  });
  await db.batch([
    db.prepare('DELETE FROM maestro_sinonimos WHERE lista = ? AND codigo = ?').bind(l.clave, codigo),
    ...quedan.map((n) => ponerSinonimo(db, l.clave, codigo, n, c.get('user').id)),
    apunteMaestro(c, l, 'sinonimos', codigo, quedan.join(', ') || '(ninguno)'),
  ]);
  return reply<'putMaestrosByListaByCodigoSinonimos'>(c, { ok: true });
});

/** La política de la instalación: si los códigos nuevos del catálogo común los valida otra persona. */
export function guardarPolitica(db: D1Database, validar: unknown): D1PreparedStatement {
  return db
    .prepare(
      "INSERT INTO ajustes (clave, valor) VALUES ('validar_maestros', ?) ON CONFLICT (clave) DO UPDATE SET valor = excluded.valor",
    )
    .bind(flag(validar, false) ? '1' : '0');
}
