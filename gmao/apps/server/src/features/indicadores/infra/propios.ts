import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import {
  isoDate,
  nowStamp,
  oneOf,
  optionalId,
  optionalInteger,
  optionalText,
  param,
  text,
} from '../../../shared/http.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { rolesCon, sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import type { Modulo } from '../../organizaciones/domain/herencia.ts';
import { CATALOGO, type Definicion, NIVELES, type Nivel, SENTIDOS, type Sentido } from '../domain/catalogo.ts';
import { type Cifra, CIFRAS, cifra, type ClaveCifra, DEL_PROGRAMA } from '../domain/cifras.ts';
import { cifrasDe, leerFormula, legible, unidadDe } from '../domain/formula.ts';
import { medir } from './medir.ts';

/** Los indicadores que se hace cada organización: se escriben, se prueban y se publican. En /api/indicadores/propios. */
export const propios = new Hono<AppEnv>();

/** Cuántos puede tener una organización a la vez: se calculan todos juntos. */
const TOPE = 30;
export const codigoDe = (id: number): string => `propio${String(id)}`;

const veCifra = (u: SessionUser, k: ClaveCifra): boolean => {
  const c: Cifra = cifra(k);
  return (!c.permiso || tiene(u, c.permiso)) && (!c.modulo || u.modulos[c.modulo as Modulo]);
};
/** ¿Puede verlo esta persona? Hacen falta todas las cifras que usa o ha usado. */
export const vePropio = (u: SessionUser, d: Definicion): boolean => d.propia!.cifras.every((k) => veCifra(u, k));

interface FilaPublicada {
  id: number;
  nombre: string;
  para_que: string;
  sentido: Sentido;
  decimales: number;
  nivel: Nivel;
  version: number;
  formula: string;
  porcentaje: number;
  responsable: string | null;
}
type Ficha = Omit<FilaPublicada, 'porcentaje' | 'id'> & { id: number | null; porcentaje: boolean };

/** Una definición como las del catálogo, a partir de su cuenta. `antes`: las cifras de las cuentas que ha tenido. */
function definir(f: Ficha, antes: readonly ClaveCifra[] = []): Definicion {
  const arbol = leerFormula(f.formula);
  const suya = unidadDe(arbol);
  if (f.porcentaje && suya) fail(400, `En tanto por ciento no puede ser: la cuenta sale en ${suya}`);
  const usa = cifrasDe(arbol);
  const permisos = [...usa, ...antes].map((k) => cifra(k).permiso).filter((p) => p !== undefined);
  return {
    ...{ codigo: codigoDe(f.id ?? 0), version: f.version, nombre: f.nombre, familia: 'Propios', nivel: f.nivel },
    ...{ unidad: f.porcentaje ? '%' : suya, sentido: f.sentido, decimales: f.decimales, norma: '', modulo: null },
    cuenta: usa.every((k) => cifra(k).corte) ? 'corte' : 'periodo',
    formula: legible(f.formula, f.porcentaje),
    fuera: 'Lo mismo que no cuentan las cifras que usa',
    sin_datos: 'Se divide entre cero o falta algún dato',
    con_objetivo: true,
    por_maquina: usa.every((k) => !cifra(k).solo_todo),
    permiso: permisos.includes('costes.ver') ? 'costes.ver' : (permisos[0] ?? 'indicadores.ver'),
    propia: { arbol, porcentaje: f.porcentaje, cifras: [...new Set([...usa, ...antes])], responsable: f.responsable },
  };
}

/** Los publicados de una organización, con su última cuenta. Los retirados, solo si se piden. */
export async function definicionesPropias(db: D1Database, org: number, retirados = false): Promise<Definicion[]> {
  const { results } = await db
    .prepare(
      `SELECT p.id, p.nombre, p.para_que, p.sentido, p.decimales, p.nivel, f.version, f.formula, f.porcentaje,
         q.nombre AS responsable
       FROM indicadores_propios p JOIN indicador_formulas f ON f.indicador_id = p.id
         LEFT JOIN usuarios q ON q.id = p.responsable_id
       WHERE p.organizacion_id = ? AND f.estado = 'publicada' ${retirados ? '' : 'AND p.retirado IS NULL'}
       ORDER BY p.nombre, p.id, f.version DESC`,
    )
    .bind(org)
    .all<FilaPublicada>();
  return results
    .filter((x, i) => x.id !== results[i - 1]?.id)
    .map((ultima) =>
      definir(
        { ...ultima, porcentaje: ultima.porcentaje === 1 },
        results.filter((x) => x.id === ultima.id).flatMap((x) => cifrasDe(leerFormula(x.formula))),
      ),
    );
}

/** Los hace quien planifica, y solo si ve todas las máquinas: son de toda la organización. */
function requireCambiar(c: Context<AppEnv>): SessionUser {
  requirePermiso(c, 'ordenes.planificar');
  const u = c.get('user');
  if (u.activos) fail(403, 'Los indicadores propios son de todas las máquinas, y tú solo ves algunas');
  return u;
}

/** Quién puede publicar un indicador: se elige entre ellos a quien lo revisa. */
const personas = (db: D1Database, org: number) => {
  const roles = rolesCon('ordenes.planificar');
  return db
    .prepare(
      `SELECT DISTINCT u.id, u.nombre FROM relaciones r JOIN usuarios u ON u.id = r.usuario_id
       WHERE r.organizacion_id = ? AND r.estado = 'activa' AND (r.hasta IS NULL OR r.hasta > datetime('now'))
         AND u.activo = 1 AND r.rol IN (${roles.map(() => '?').join(', ')}) ORDER BY u.nombre`,
    )
    .bind(org, ...roles)
    .all<{ id: number; nombre: string }>();
};

type Lista = OpResponse<'getIndicadoresPropios'>;
propios.get('/', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const puede = tiene(u, 'ordenes.planificar') && !u.activos;
  const [{ results: fichas }, { results: formulas }, gente] = await Promise.all([
    db
      .prepare(
        `SELECT p.id, p.nombre, p.para_que, p.sentido, p.decimales, p.nivel, p.responsable_id, q.nombre AS responsable,
           p.revisor_id, v.nombre AS revisor, p.retirado, p.retirado_motivo
         FROM indicadores_propios p LEFT JOIN usuarios q ON q.id = p.responsable_id
           LEFT JOIN usuarios v ON v.id = p.revisor_id
         WHERE p.organizacion_id = ? ORDER BY p.retirado IS NOT NULL, p.nombre, p.id`,
      )
      .bind(orgDe(u))
      .all<Omit<Lista['lista'][number], 'codigo' | 'versiones'>>(),
    db
      .prepare(
        `SELECT f.indicador_id, f.version, f.formula, f.porcentaje, f.estado, f.motivo, f.creado, f.publicada,
           q.nombre AS usuario, v.nombre AS publicada_por
         FROM indicadores_propios p JOIN indicador_formulas f ON f.indicador_id = p.id
           LEFT JOIN usuarios q ON q.id = f.usuario_id LEFT JOIN usuarios v ON v.id = f.publicada_por_id
         WHERE p.organizacion_id = ? ORDER BY f.indicador_id, f.version DESC`,
      )
      .bind(orgDe(u))
      .all<
        Omit<Lista['lista'][number]['versiones'][number], 'porcentaje' | 'unidad' | 'legible'> & {
          indicador_id: number;
          porcentaje: number;
        }
      >(),
    puede ? personas(db, orgDe(u)) : null,
  ]);
  return reply<'getIndicadoresPropios'>(c, {
    puede_cambiar: puede,
    personas: gente?.results ?? [],
    cifras: (Object.keys(CIFRAS) as ClaveCifra[])
      .filter((k) => veCifra(u, k))
      .map((k) => ({ clave: k, nombre: cifra(k).nombre, unidad: cifra(k).en })),
    bases: CATALOGO.flatMap((d) => {
      const f = DEL_PROGRAMA[d.codigo];
      if (!f || !cifrasDe(leerFormula(f.formula)).every((k) => veCifra(u, k))) return [];
      return [
        {
          ...{ nombre: d.nombre, formula: f.formula, porcentaje: f.porcentaje ?? false },
          ...{ sentido: d.sentido, decimales: d.decimales, nivel: d.nivel },
        },
      ];
    }),
    lista: fichas.flatMap((x) => {
      const suyas = formulas.filter((f) => f.indicador_id === x.id);
      const versiones = suyas.filter((f) => puede || f.estado === 'publicada');
      const ve = suyas.every((f) => cifrasDe(leerFormula(f.formula)).every((k) => veCifra(u, k)));
      if (!versiones.length || !ve) return [];
      return [
        {
          ...x,
          codigo: codigoDe(x.id),
          versiones: versiones.map((f) => ({
            ...{ version: f.version, formula: f.formula, porcentaje: f.porcentaje === 1, estado: f.estado },
            ...{ motivo: f.motivo, usuario: f.usuario, creado: f.creado },
            ...{ publicada: f.publicada, publicada_por: f.publicada_por },
            legible: legible(f.formula, f.porcentaje === 1),
            unidad: f.porcentaje ? '%' : unidadDe(leerFormula(f.formula)),
          })),
        },
      ];
    }),
  });
});

interface Cuenta {
  formula: string;
  porcentaje: boolean;
}
/** La cuenta que llega, comprobada: se entiende, no mezcla medidas y solo usa cifras que ve quien la escribe. */
function leerCuenta(
  u: SessionUser,
  b: { formula?: string; porcentaje?: boolean },
): Cuenta & { definicion: Definicion } {
  const cuenta = { formula: text(b.formula, 'la cuenta', 500), porcentaje: b.porcentaje === true };
  const definicion = definir({
    ...{ id: null, nombre: 'Prueba', para_que: '', sentido: 'sin', decimales: 2, nivel: 'tactico', version: 0 },
    responsable: null,
    ...cuenta,
  });
  const no = definicion.propia!.cifras.find((k) => !veCifra(u, k));
  if (no) fail(403, `No puedes usar «${cifra(no).nombre}»`);
  return { ...cuenta, definicion };
}

/** Lo que saldría, sin guardar nada. */
propios.post('/probar', async (c) => {
  const u = requireCambiar(c);
  const b = await readOpBody<'postIndicadoresPropiosProbar'>(c);
  const { definicion: d } = leerCuenta(u, b);
  const desde = isoDate(b.desde) ?? fail(400, 'Fecha «desde» no válida');
  const hasta = isoDate(b.hasta) ?? fail(400, 'Fecha «hasta» no válida');
  if (desde > hasta) fail(400, 'La fecha «desde» va antes que «hasta»');
  const r = await medir(c.env.DB, {
    ...{ desde, hasta, activo: null, organizacion: orgDe(u), definiciones: [d] },
    maquinas: filtroActivos(u),
  });
  return reply<'postIndicadoresPropiosProbar'>(c, { ...r.get(d.codigo)!, unidad: d.unidad, legible: d.formula });
});

async function leerDatos(c: Context<AppEnv>, b: Record<string, unknown>) {
  const u = c.get('user');
  const responsable = optionalId(b.responsable_id, 'Responsable');
  const revisor = optionalId(b.revisor_id, 'Quien lo revisa');
  if (responsable !== null || revisor !== null) {
    const { results } = await personas(c.env.DB, orgDe(u));
    for (const id of [responsable, revisor])
      if (id !== null && !results.some((p) => p.id === id)) fail(400, 'Esa persona no puede llevar indicadores');
  }
  return [
    ...[text(b.nombre, 'el nombre', 120), optionalText(b.para_que, 500), oneOf(b.sentido, SENTIDOS, 'Sentido')],
    ...[optionalInteger(b.decimales, 'Decimales', 0, 4) ?? 1, oneOf(b.nivel, NIVELES, 'Nivel'), responsable, revisor],
  ];
}

propios.post('/', async (c) => {
  const u = requireCambiar(c);
  const b = await readOpBody<'postIndicadoresPropios'>(c);
  const datos = await leerDatos(c, b);
  const { formula, porcentaje } = leerCuenta(u, b);
  const db = c.env.DB;
  const hay = await db
    .prepare('SELECT COUNT(*) AS n FROM indicadores_propios WHERE organizacion_id = ? AND retirado IS NULL')
    .bind(orgDe(u))
    .first<{ n: number }>();
  if (hay!.n >= TOPE) fail(409, `Ya tienes ${TOPE} indicadores propios. Retira alguno antes`);
  const [alta] = await db.batch([
    db
      .prepare(
        `INSERT INTO indicadores_propios
           (nombre, para_que, sentido, decimales, nivel, responsable_id, revisor_id, organizacion_id, usuario_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(...datos, orgDe(u), u.id),
    db
      .prepare(
        `INSERT INTO indicador_formulas (indicador_id, version, formula, porcentaje, motivo, usuario_id)
         VALUES (last_insert_rowid(), 1, ?, ?, 'Primera cuenta', ?)`,
      )
      .bind(formula, Number(porcentaje), u.id),
    auditar(c, {
      ...{ accion: 'indicadores.propio', modulo: 'indicadores', objeto: 'indicador:propio' },
      detalle: `Nuevo: ${String(datos[0])}`,
    }),
  ]);
  return reply<'postIndicadoresPropios'>(c, { id: Number(alta!.meta.last_row_id) }, 201);
});

interface Actual {
  id: number;
  nombre: string;
  revisor_id: number | null;
  usuario_id: number | null;
  retirado: string | null;
  ultima: number;
  publicadas: number;
  abierta: number | null;
  abierta_estado: 'borrador' | 'en_revision' | null;
  preparo_id: number | null;
}
async function buscar(c: Context<AppEnv>): Promise<Actual> {
  const x = await c.env.DB.prepare(
    `SELECT p.id, p.nombre, p.revisor_id, p.usuario_id, p.retirado,
       (SELECT MAX(version) FROM indicador_formulas WHERE indicador_id = p.id) AS ultima,
       (SELECT COUNT(*) FROM indicador_formulas WHERE indicador_id = p.id AND estado = 'publicada') AS publicadas,
       f.id AS abierta, f.estado AS abierta_estado, f.usuario_id AS preparo_id
     FROM indicadores_propios p LEFT JOIN indicador_formulas f ON f.indicador_id = p.id AND f.estado <> 'publicada'
     WHERE p.id = ? AND p.organizacion_id = ?`,
  )
    .bind(param(c), orgDe(c.get('user')))
    .first<Actual>();
  return x ?? fail(404, 'Ese indicador no existe');
}
const anotar = (c: Context<AppEnv>, x: Actual, detalle: string, motivo = '') =>
  auditar(c, {
    ...{ accion: 'indicadores.propio', modulo: 'indicadores', objeto: `indicador:${codigoDe(x.id)}` },
    ...{ detalle: `${x.nombre}: ${detalle}`, motivo },
  });

/** Lo que no es la cuenta: el nombre, para qué sirve y quién lo lleva. */
propios.put('/:id', async (c) => {
  requireCambiar(c);
  const x = await buscar(c);
  const datos = await leerDatos(c, await readOpBody<'putIndicadoresPropiosById'>(c));
  await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE indicadores_propios SET nombre = ?, para_que = ?, sentido = ?, decimales = ?, nivel = ?,
         responsable_id = ?, revisor_id = ? WHERE id = ?`,
    ).bind(...datos, x.id),
    anotar(c, x, 'cambió la ficha'),
  ]);
  return reply<'putIndicadoresPropiosById'>(c, { ok: true });
});

/** Escribe la cuenta siguiente. La publicada sigue valiendo hasta que se publique esta. */
propios.put('/:id/formula', async (c) => {
  const u = requireCambiar(c);
  const x = await buscar(c);
  const b = await readOpBody<'putIndicadoresPropiosByIdFormula'>(c);
  const { formula, porcentaje } = leerCuenta(u, b);
  const motivo = text(b.motivo, 'qué cambia', 300);
  if (x.retirado) fail(409, 'Está retirado');
  const db = c.env.DB;
  await db.batch([
    x.abierta
      ? db
          .prepare(
            `UPDATE indicador_formulas SET formula = ?, porcentaje = ?, motivo = ?, usuario_id = ?, estado = 'borrador',
               creado = datetime('now') WHERE id = ? AND estado <> 'publicada'`,
          )
          .bind(formula, Number(porcentaje), motivo, u.id, x.abierta)
      : db
          .prepare(
            `INSERT INTO indicador_formulas (indicador_id, version, formula, porcentaje, motivo, usuario_id)
             VALUES (?, ?, ?, ?, ?, ?)`,
          )
          .bind(x.id, x.ultima + 1, formula, Number(porcentaje), motivo, u.id),
    anotar(c, x, 'escribió una cuenta', motivo),
  ]);
  return reply<'putIndicadoresPropiosByIdFormula'>(c, { ok: true });
});

const ACCIONES = ['enviar', 'devolver', 'publicar', 'descartar', 'retirar', 'recuperar'] as const;
propios.post('/:id/estado', async (c) => {
  const u = requireCambiar(c);
  const x = await buscar(c);
  const b = await readOpBody<'postIndicadoresPropiosByIdEstado'>(c);
  const accion = oneOf(b.accion, ACCIONES, 'Acción');
  const db = c.env.DB;
  const org = orgDe(u);
  const motivo =
    accion === 'devolver' || accion === 'retirar' ? text(b.motivo, 'el motivo', 300) : optionalText(b.motivo, 300);
  const abierta = () => x.abierta ?? fail(409, 'No hay ninguna cuenta sin publicar');
  const pasar = (estado: string) =>
    db
      .prepare(`UPDATE indicador_formulas SET estado = '${estado}' WHERE id = ? AND estado <> 'publicada'`)
      .bind(abierta());
  const avisar = (para: number | null, texto: string) =>
    para === null
      ? []
      : sentenciasNotificar(db, {
          ...{ para: [para], tipo: 'indicador', organizacion: org, salvo: u.id },
          ...{ texto, enlace: '/indicadores/propios' },
        });
  const esRevisor = () => {
    if (x.revisor_id !== null && x.revisor_id !== u.id) fail(403, 'Lo publica quien lo revisa');
  };
  const hacer = {
    enviar: () => {
      if (x.revisor_id === null) fail(409, 'No tiene quien lo revise: publícalo');
      return [pasar('en_revision'), ...avisar(x.revisor_id, `El indicador «${x.nombre}» espera tu visto bueno`)];
    },
    devolver: () => {
      if (x.abierta_estado !== 'en_revision') fail(409, 'No está esperando revisión');
      esRevisor();
      return [pasar('borrador'), ...avisar(x.preparo_id, `El indicador «${x.nombre}» ha vuelto: ${motivo}`)];
    },
    publicar: () => {
      if (x.retirado) fail(409, 'Está retirado');
      const id = abierta();
      esRevisor();
      return [
        db
          .prepare(
            `UPDATE indicador_formulas SET estado = 'publicada', publicada = ?, publicada_por_id = ?
             WHERE id = ? AND estado <> 'publicada'`,
          )
          .bind(nowStamp(), u.id, id),
        ...avisar(x.preparo_id, `El indicador «${x.nombre}» ya está publicado`),
      ];
    },
    // Si nunca se ha publicado, se va entero.
    descartar: () => [
      x.publicadas
        ? db.prepare(`DELETE FROM indicador_formulas WHERE id = ? AND estado <> 'publicada'`).bind(abierta())
        : db.prepare('DELETE FROM indicadores_propios WHERE id = ?').bind(x.id),
    ],
    retirar: () => {
      if (x.retirado) fail(409, 'Ya está retirado');
      return [
        db
          .prepare('UPDATE indicadores_propios SET retirado = ?, retirado_motivo = ? WHERE id = ?')
          .bind(nowStamp(), motivo, x.id),
        // Ya no se calcula: su alerta no volvería a cerrarse.
        db
          .prepare(
            `UPDATE indicador_alertas SET hasta_mes = ? WHERE organizacion_id = ? AND indicador = ? AND hasta_mes IS NULL`,
          )
          .bind(nowStamp().slice(0, 7), org, codigoDe(x.id)),
      ];
    },
    recuperar: () => {
      if (!x.retirado) fail(409, 'No está retirado');
      return [
        db.prepare("UPDATE indicadores_propios SET retirado = NULL, retirado_motivo = '' WHERE id = ?").bind(x.id),
      ];
    },
  }[accion]();
  const dicho = {
    ...{ enviar: 'mandó a revisar la cuenta', devolver: 'devolvió la cuenta', publicar: 'publicó la cuenta' },
    ...{ descartar: 'descartó la cuenta sin publicar', retirar: 'lo retiró', recuperar: 'lo recuperó' },
  }[accion];
  await db.batch([...hacer, anotar(c, x, dicho, motivo)]);
  return reply<'postIndicadoresPropiosByIdEstado'>(c, { ok: true });
});
