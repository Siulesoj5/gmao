import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import {
  isoDate,
  nowStamp,
  oneOf,
  optionalInteger,
  optionalNumber,
  optionalText,
  param,
  text,
} from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { calcularBase, cartas, type Dato, type Carta } from '../../calidad/domain/proceso.ts';
import { type Medida, repetir, sesgo } from '../domain/msa.ts';

/** Estudios para saber si uno se puede fiar de lo que mide un aparato. En /api/instrumentos/{id}/estudios. */
export const estudiosMedicion = new Hono<AppEnv>();

type Ficha = OpResponse<'getInstrumentosByIdEstudiosByEstudio'>;
type Guardado = Omit<Ficha, 'personas' | 'medidas' | 'repetir' | 'sesgo' | 'estabilidad' | 'puede'> & {
  personas: string;
};

const COLUMNAS = `x.id, x.instrumento_id, i.codigo AS instrumento, m.unidad, x.tipo, x.titulo, x.fecha, x.personas,
  x.piezas, x.repeticiones, x.referencia, x.tolerancia, x.diseno, x.supuestos, x.estado, x.decision, x.conclusion,
  x.cerrado, q.nombre AS cerrado_por`;
const DESDE = `msa_estudios x JOIN instrumentos i ON i.id = x.instrumento_id JOIN magnitudes m ON m.codigo = i.magnitud
  LEFT JOIN usuarios q ON q.id = x.cerrado_por`;

const aparato = async (c: Context<AppEnv>) =>
  (await c.env.DB.prepare('SELECT id, codigo, estado FROM instrumentos WHERE id = ? AND organizacion_id = ?')
    .bind(param(c), orgDe(c.get('user')))
    .first<{ id: number; codigo: string; estado: string }>()) ?? fail(404, 'Ese aparato no existe');

const buscar = async (c: Context<AppEnv>): Promise<Guardado> =>
  (await c.env.DB.prepare(
    `SELECT ${COLUMNAS} FROM ${DESDE} WHERE x.id = ? AND x.instrumento_id = ? AND i.organizacion_id = ?`,
  )
    .bind(param(c, 'estudio'), param(c), orgDe(c.get('user')))
    .first<Guardado>()) ?? fail(404, 'Ese estudio no existe');

const medidasDe = async (db: D1Database, id: number) =>
  (
    await db
      .prepare(
        `SELECT persona, pieza, repeticion, valor, fecha FROM msa_medidas WHERE estudio_id = ?
         ORDER BY pieza, persona, repeticion`,
      )
      .bind(id)
      .all<Ficha['medidas'][number]>()
  ).results;

const aCarta = (x: Carta) => ({
  centro: x.centro,
  puntos: x.puntos.map(({ subgrupo, excluido, ...p }) => ({ ...p, numero: subgrupo + 1, apartado: excluido })),
});

/** Lo que dicen las medidas. Se calcula cada vez; al cerrar el estudio ya no pueden cambiar. */
function resultado(x: Guardado, ms: readonly Medida[]): Pick<Ficha, 'repetir' | 'sesgo' | 'estabilidad'> {
  const nada = { repetir: null, sesgo: null, estabilidad: null };
  if (x.tipo === 'repetir') {
    const personas = (JSON.parse(x.personas) as string[]).length;
    return { ...nada, repetir: repetir(ms, { ...x, personas }, x.tolerancia) };
  }
  if (x.tipo === 'sesgo') {
    const completo = ms.length === x.repeticiones;
    return {
      ...nada,
      sesgo: completo
        ? sesgo(
            ms.map((m) => m.valor),
            x.referencia!,
          )
        : null,
    };
  }
  // Solo cuentan las veces en que se han hecho todas las repeticiones.
  const completas = (m: Medida) => ms.filter((z) => z.pieza === m.pieza).length === x.repeticiones;
  const datos: Dato[] = ms
    .filter(completas)
    .map((m) => ({ subgrupo: m.pieza, valor: m.valor, tamano: null, excluido: false }));
  const grafico = x.repeticiones === 1 ? 'x_mr' : 'x_r';
  const base = calcularBase(datos, grafico, x.repeticiones);
  if (!base) return nada;
  const d = cartas(datos, grafico, x.repeticiones, base, ['fuera', 'nueve', 'seis']);
  const puntos = [...d.principal.puntos, ...d.variacion!.puntos];
  return {
    ...nada,
    estabilidad: {
      ...{ principal: aCarta(d.principal), variacion: aCarta(d.variacion!) },
      ...{ veredicto: puntos.some((p) => p.senales.length) ? 'mal' : 'bien', pocos: d.principal.puntos.length < 20 },
    },
  };
}

estudiosMedicion.get('/', async (c) => {
  const a = await aparato(c);
  const { results } = await c.env.DB.prepare(
    `SELECT x.id, x.tipo, x.titulo, x.fecha, x.estado, x.decision FROM msa_estudios x WHERE x.instrumento_id = ?
     ORDER BY x.fecha DESC, x.id DESC LIMIT 100`,
  )
    .bind(a.id)
    .all<OpResponse<'getInstrumentosByIdEstudios'>[number]>();
  return reply<'getInstrumentosByIdEstudios'>(c, results);
});

estudiosMedicion.post('/', async (c) => {
  requirePermiso(c, 'preventivo.gestionar');
  const a = await aparato(c);
  if (a.estado === 'retirado') fail(409, 'Está retirado');
  const b = await readOpBody<'postInstrumentosByIdEstudios'>(c);
  const tipo = oneOf(b.tipo, ['repetir', 'sesgo', 'estabilidad'] as const, 'Qué se quiere saber');
  const personas = tipo === 'repetir' ? (b.personas ?? []).map((p) => text(p, 'quién mide', 60)) : [];
  if (tipo === 'repetir' && (personas.length < 2 || personas.length > 6))
    fail(400, 'Tienen que medir de 2 a 6 personas');
  if (new Set(personas).size !== personas.length) fail(400, 'Hay dos personas con el mismo nombre');
  const entero = (v: unknown, que: string, min: number, max: number) =>
    optionalInteger(v, que, min, max) ?? fail(400, `Di ${que.toLowerCase()}`);
  const piezas = { repetir: () => entero(b.piezas, 'Cuántas piezas', 2, 30), sesgo: () => 1, estabilidad: () => 60 }[
    tipo
  ]();
  const [min, max] = { repetir: [2, 5], sesgo: [10, 50], estabilidad: [1, 10] }[tipo] as [number, number];
  const repeticiones = entero(b.repeticiones, 'Cuántas veces se mide', min, max);
  const referencia = tipo === 'sesgo' ? optionalNumber(b.referencia, 'Lo que mide de verdad', -1e9, 1e9) : null;
  if (tipo === 'sesgo' && referencia === null) fail(400, 'Di cuánto mide de verdad');
  const tolerancia = tipo === 'repetir' ? optionalNumber(b.tolerancia, 'Tolerancia', 0, 1e9) || null : null;
  const fecha = isoDate(b.fecha) ?? fail(400, 'Falta la fecha');
  const f = {
    ...{ instrumento_id: a.id, tipo, titulo: text(b.titulo, 'el título', 120), fecha },
    ...{ personas: JSON.stringify(personas), piezas, repeticiones, referencia, tolerancia },
    ...{ diseno: text(b.diseno, 'cómo se hace', 2000), supuestos: optionalText(b.supuestos, 2000) },
    creado_por: c.get('user').id,
  };
  const { meta } = await c.env.DB.prepare(
    `INSERT INTO msa_estudios (instrumento_id, tipo, titulo, fecha, personas, piezas, repeticiones, referencia, tolerancia,
       diseno, supuestos, creado_por) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(...Object.values(f))
    .run();
  return reply<'postInstrumentosByIdEstudios'>(c, { id: meta.last_row_id }, 201);
});

estudiosMedicion.get('/:estudio', async (c) => {
  const x = await buscar(c);
  const medidas = await medidasDe(c.env.DB, x.id);
  return reply<'getInstrumentosByIdEstudiosByEstudio'>(c, {
    ...{ ...x, personas: JSON.parse(x.personas) as string[], medidas, ...resultado(x, medidas) },
    puede: tiene(c.get('user'), 'preventivo.gestionar'),
  });
});

const abierto = `(SELECT estado FROM msa_estudios WHERE id = ?) = 'abierto'`;

/** Guarda todas las medidas de una vez, aunque falten. */
estudiosMedicion.put('/:estudio/medidas', async (c) => {
  requirePermiso(c, 'preventivo.gestionar');
  const db = c.env.DB;
  const x = await buscar(c);
  if (x.estado !== 'abierto') fail(409, 'Ya está cerrado');
  const medidas =
    (await readOpBody<'putInstrumentosByIdEstudiosByEstudioMedidas'>(c)).medidas ?? fail(400, 'Faltan las medidas');
  const personas = Math.max(1, (JSON.parse(x.personas) as string[]).length);
  const sitio = (v: unknown, cuantos: number) =>
    typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < cuantos ? v : fail(400, 'Sobra alguna medida');
  if (medidas.length > personas * x.piezas * x.repeticiones) fail(400, 'Sobra alguna medida');
  const filas = medidas.map((m) => [
    ...[sitio(m.persona, personas), sitio(m.pieza, x.piezas), sitio(m.repeticion, x.repeticiones)],
    optionalNumber(m.valor, 'Medida', -1e9, 1e9) ?? fail(400, 'Falta una medida'),
    x.tipo === 'estabilidad' ? (isoDate(m.fecha) ?? fail(400, 'Falta el día de una medida')) : null,
  ]);
  if (new Set(filas.map((f) => f.slice(0, 3).join())).size !== filas.length) fail(400, 'Hay una medida repetida');
  await db.batch([
    exigir(db, abierto, x.id),
    db.prepare('DELETE FROM msa_medidas WHERE estudio_id = ?').bind(x.id),
    db
      .prepare(
        `INSERT INTO msa_medidas (estudio_id, persona, pieza, repeticion, valor, fecha)
         SELECT ?, value ->> 0, value ->> 1, value ->> 2, value ->> 3, value ->> 4 FROM json_each(?)`,
      )
      .bind(x.id, JSON.stringify(filas)),
  ]);
  return reply<'putInstrumentosByIdEstudiosByEstudioMedidas'>(c, { ok: true });
});

/** Cerrarlo diciendo si el aparato sirve, o anularlo. La decisión es de una persona: el cálculo solo ayuda. */
estudiosMedicion.post('/:estudio/estado', async (c) => {
  requirePermiso(c, 'preventivo.gestionar');
  const db = c.env.DB;
  const x = await buscar(c);
  const b = await readOpBody<'postInstrumentosByIdEstudiosByEstudioEstado'>(c);
  const accion = oneOf(b.accion, ['cerrar', 'anular'] as const, 'Qué se hace');
  if (x.estado === 'anulado' || (accion === 'cerrar' && x.estado !== 'abierto')) fail(409, 'Ya está cerrado');
  const conclusion = text(b.conclusion, 'por qué', 2000);
  const decision =
    accion === 'cerrar' ? oneOf(b.decision, ['sirve', 'con_limites', 'no_sirve'] as const, 'Si sirve') : x.decision;
  if (accion === 'cerrar') {
    const r = resultado(x, await medidasDe(db, x.id));
    if (!r.repetir && !r.sesgo && !r.estabilidad) fail(409, 'Faltan medidas');
  }
  const estado = accion === 'cerrar' ? 'cerrado' : 'anulado';
  await db.batch([
    exigir(db, '(SELECT estado FROM msa_estudios WHERE id = ?) = ?', x.id, x.estado),
    db
      .prepare(
        `UPDATE msa_estudios SET estado = ?1, decision = ?2, conclusion = CASE WHEN conclusion = '' THEN ?3
           ELSE conclusion || char(10) || 'Anulado: ' || ?3 END, cerrado = ?4, cerrado_por = ?5 WHERE id = ?6`,
      )
      .bind(estado, decision, conclusion, nowStamp(), c.get('user').id, x.id),
    auditar(c, {
      ...{ accion: 'instrumentos.estudio', modulo: 'mejora', objeto: `instrumento:${x.instrumento_id}` },
      ...{ detalle: `${x.titulo}: ${decision && accion === 'cerrar' ? decision : estado}`, motivo: conclusion },
    }),
  ]);
  return reply<'postInstrumentosByIdEstudiosByEstudioEstado'>(c, { ok: true });
});
