import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requireCatalogoComun, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type Cambio, diferencias } from '../../../shared/cambios.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { codigoMaestro, flag, optionalNumber, optionalText, simbolo, text } from '../../../shared/http.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { leerPreferencias } from '../../identidad/domain/reglas.ts';
import { ORGANIZACION_CENTRAL } from '../../usuarios/domain/roles.ts';
import { activoDe, type EstadoMaestro, NOMBRE_ESTADO } from '../domain/gobierno.ts';
import { consultaUsos, type Lista } from '../domain/listas.ts';
import { normalizar, repetido } from '../domain/normalizar.ts';
import {
  ambitoDe,
  codigoVisible,
  leerTabla,
  listaDe,
  puedeCambiar,
  requireCambiar,
  sentenciaFicha,
  validarMaestros,
  visibles,
} from './fichas.ts';

/**
 * Tablas maestras sencillas: especialidades, familias de repuestos, magnitudes, unidades y las listas de la
 * codificación de averías. Cualquiera con sesión las lee (son los desplegables). Cada código tiene un estado (ver
 * `domain/gobierno.ts`); el catálogo común lo cambia la organización central y cada organización puede añadir sus
 * propios códigos (extensiones locales), que solo ven ella y las de debajo. Se monta en /api/maestros.
 */
export const maestros = new Hono<AppEnv>();

/** El idioma que ha elegido la persona, si no es el español (que es el nombre propio de cada código). */
async function idiomaDe(db: D1Database, id: number): Promise<string | undefined> {
  const f = await db
    .prepare('SELECT preferencias FROM usuarios WHERE id = ?')
    .bind(id)
    .first<{ preferencias: string }>();
  const idioma = leerPreferencias(f?.preferencias).idioma;
  return idioma && idioma !== 'es' ? idioma : undefined;
}

maestros.get('/:lista', async (c) => {
  const l = listaDe(c);
  const u = c.get('user');
  // Sin pedir uno, el idioma de la persona. El código es siempre el mismo: solo cambia el nombre que se lee.
  const idioma = c.req.query('idioma') ?? (await idiomaDe(c.env.DB, u.id));
  const conArchivados = c.req.query('archivados') === '1';
  const [filas, ambito, validar] = await Promise.all([
    leerTabla(c.env.DB, l),
    ambitoDe(c.env.DB, u),
    validarMaestros(c.env.DB),
  ]);
  return reply<'getMaestrosByLista'>(c, {
    nombre: l.nombre,
    detalle: l.detalle?.nombre ?? null,
    numero: l.numero?.nombre ?? null,
    validar,
    puede_proponer: tiene(u, 'catalogos.gestionar') || tiene(u, 'organizaciones.gestionar'),
    puede_local: tiene(u, 'organizaciones.gestionar') && orgDe(u) > 0,
    filas: visibles(filas, ambito)
      .filter((f) => conArchivados || f.estado !== 'archivado')
      .map((f) => ({
        codigo: f.codigo,
        nombre: (idioma && f.traducciones[idioma]) || f.nombre,
        detalle: f.detalle,
        numero: f.numero,
        activo: f.activo ? 1 : 0,
        usos: f.usos,
        estado: f.estado,
        local: f.local,
        propuesto_por: f.propuesto_por,
        sustituido_por: f.sustituido_por,
        externos: f.externos,
        traducciones: f.traducciones,
        conversion: f.conversion,
        puede_cambiar: puedeCambiar(u, f),
      })),
  });
});

const detalleDe = (l: Lista, b: Record<string, unknown>): string | null =>
  !l.detalle
    ? null
    : l.detalle.opcional
      ? optionalText(b.detalle, 60)
      : simbolo(b.detalle, l.detalle.nombre.toLowerCase(), 60);

/** Las columnas de más de la tabla (el dato y el número) con lo que llega para ellas. */
export function extras(
  l: Lista,
  b: Record<string, unknown>,
  detalle: string | null,
): [string, string | number | null][] {
  const out: [string, string | number | null][] = [];
  if (l.detalle) out.push([l.detalle.columna, detalle]);
  // Si no llega el número, no se toca: quien solo cambia el nombre no lo borra.
  if (l.numero && b.numero !== undefined) {
    const n = optionalNumber(b.numero, l.numero.nombre, l.numero.min, l.numero.max);
    if (n !== null && !Number.isInteger(n)) fail(400, `${l.numero.nombre}: tiene que ser un número entero`);
    out.push([l.numero.columna, n]);
  }
  return out;
}

/** Dos unidades no comparten símbolo (con sus mayúsculas: «m» y «M» no son lo mismo). */
export function simboloLibre(
  l: Lista,
  detalle: string | null,
  otras: readonly { detalle: string | null; nombre: string }[],
): void {
  if (l.tabla !== 'unidades') return;
  const igual = otras.find((f) => f.detalle === detalle);
  if (igual) fail(409, `El símbolo «${detalle}» ya es de «${igual.nombre}»`);
}

/** Queda en la auditoría quién añade, cambia o borra un código, y qué cambia. */
export const apunteMaestro = (
  c: Context<AppEnv>,
  l: Lista,
  que: string,
  codigo: string,
  detalle = '',
  motivo = '',
  cambios: readonly Cambio[] = [],
) =>
  auditar(c, {
    accion: `maestros.${que}`,
    objeto: `${l.tabla}:${codigo}`,
    detalle: `${l.nombre}. ${detalle}`.trim().slice(0, 500),
    ...(motivo ? { motivo } : {}),
    cambios,
  });

/** Los códigos de especialidades y tipologías van en minúsculas (los usa el programa: «general», «externo»…). */
export const codigoNuevo = (l: Lista, v: unknown): string =>
  l.tabla === 'especialidades' || l.tabla === 'tipologias_usuario' ? codigoMaestro(v).toLowerCase() : codigoMaestro(v);

/**
 * Cómo entra un código nuevo, según quién lo da de alta:
 * - una extensión local (`local`), quien administra la organización: activo, solo para ella y las de debajo;
 * - en el catálogo común, la organización central: activo, o pendiente si la instalación pide validarlo;
 * - en el catálogo común, quien administra otra organización: queda propuesto, pendiente de que la central lo valide.
 */
export function comoEntra(
  c: Context<AppEnv>,
  local: boolean,
  validar: boolean,
): { estado: EstadoMaestro; organizacion_id: number | null } {
  const u = c.get('user');
  if (local) {
    if (!tiene(u, 'organizaciones.gestionar') || !orgDe(u))
      fail(403, 'Los códigos propios de una organización los añade quien la administra');
    return { estado: 'activo', organizacion_id: orgDe(u) };
  }
  // Ni desde un entorno de prueba ni desde una organización de formación se toca (ni se propone) lo común.
  if (tiene(u, 'catalogos.gestionar') || tiene(u, 'organizaciones.gestionar')) requireCatalogoComun(c);
  if (tiene(u, 'catalogos.gestionar')) return { estado: validar ? 'pendiente' : 'activo', organizacion_id: null };
  if (tiene(u, 'organizaciones.gestionar')) return { estado: 'pendiente', organizacion_id: null };
  return fail(403, 'No tienes permiso para añadir códigos a las tablas maestras');
}

/** Avisa a quien valida el catálogo común de que hay códigos propuestos. */
export const avisarPropuesta = (c: Context<AppEnv>, l: Lista, texto: string) =>
  sentenciasNotificar(c.env.DB, {
    para: 'catalogos.gestionar',
    tipo: 'alarma',
    texto: `${texto} en «${l.nombre}»: falta validarlo`,
    enlace: '/maestros',
    organizacion: ORGANIZACION_CENTRAL,
    salvo: c.get('user').id,
  });

maestros.post('/:lista', async (c) => {
  const l = listaDe(c);
  const u = c.get('user');
  const db = c.env.DB;
  const b = await readOpBody<'postMaestrosByLista'>(c);
  const entra = comoEntra(c, b.local === true, await validarMaestros(db));
  const codigo = codigoNuevo(l, b.codigo);
  const nombre = text(b.nombre, 'el nombre', 120);
  const [todas, ambito] = await Promise.all([leerTabla(db, l), ambitoDe(db, u)]);
  if (todas.some((f) => f.codigo.toLowerCase() === codigo.toLowerCase())) fail(409, `Ya existe el código ${codigo}`);
  // El nombre no se repite en lo que se ve desde aquí; otra organización puede tener el suyo igual.
  const vistas = visibles(todas, ambito).filter((f) => f.estado !== 'archivado');
  const igual = repetido(nombre, vistas);
  if (igual) fail(409, `Ya existe «${igual.nombre}» con el código ${igual.codigo}`);
  const detalle = detalleDe(l, b);
  simboloLibre(l, detalle, todas);
  const x = extras(l, b, detalle);
  await db.batch([
    db
      .prepare(
        `INSERT INTO ${l.tabla} (codigo, nombre, activo${x.map(([k]) => `, ${k}`).join('')})
         VALUES (?, ?, ?${', ?'.repeat(x.length)})`,
      )
      .bind(codigo, nombre, activoDe(entra.estado), ...x.map(([, v]) => v)),
    sentenciaFicha(db, l.clave, codigo, { ...entra, propuesto_por: u.id }),
    apunteMaestro(
      c,
      l,
      'alta',
      codigo,
      `${nombre}${entra.organizacion_id ? ' (propio de la organización)' : ''}${entra.estado === 'pendiente' ? ' (pendiente de validar)' : ''}`,
    ),
    ...(entra.estado === 'pendiente' ? avisarPropuesta(c, l, `Se ha propuesto «${nombre}»`) : []),
  ]);
  return reply<'postMaestrosByLista'>(c, { ok: true, estado: entra.estado }, 201);
});

/**
 * El código no cambia (lo guardan las órdenes y las averías); el nombre y el dato de más, sí. `activo` da de baja
 * (suspendido) o vuelve a poner en uso un código activo o suspendido; los demás pasos van por «estado».
 */
maestros.put('/:lista/:codigo', async (c) => {
  const l = listaDe(c);
  const db = c.env.DB;
  const codigo = c.req.param('codigo');
  const { f: actual, filas: todas, ambito } = await codigoVisible(c, l, codigo);
  requireCambiar(c, actual);
  const b = await readOpBody<'putMaestrosByListaByCodigo'>(c);
  const nombre = text(b.nombre, 'el nombre', 120);
  const otras = visibles(todas, ambito).filter((f) => f.codigo !== codigo && f.estado !== 'archivado');
  const igual = repetido(nombre, otras);
  if (igual) fail(409, `Ya existe «${igual.nombre}» con el código ${igual.codigo}`);
  // Un código que ya se usa, si la instalación pide validar los maestros, no cambia de nombre sin que otra persona lo acepte.
  if (nombre !== actual.nombre && actual.usos && (await validarMaestros(db)))
    fail(
      409,
      'Este código ya se usa y la instalación pide validar los cambios: propón el nombre nuevo y lo acepta otra persona',
    );
  const detalle = detalleDe(l, b);
  simboloLibre(
    l,
    detalle,
    todas.filter((f) => f.codigo !== codigo),
  );
  // Los repuestos guardan el símbolo de la unidad y las máquinas el nombre del EPI: si se usan, no se cambian.
  if (actual.usos && l.tabla === 'unidades' && detalle !== actual.detalle)
    fail(409, `El símbolo «${actual.detalle}» ya se usa y no se puede cambiar: añade otra unidad`);
  if (actual.usos && l.tabla === 'epis' && nombre !== actual.nombre)
    fail(409, `«${actual.nombre}» ya se usa y no se puede cambiar de nombre: añade otro EPI y da este de baja`);
  const activo = b.activo === undefined ? actual.activo : flag(b.activo, true);
  let estado = actual.estado;
  if (activo !== actual.activo) {
    if (actual.estado !== 'activo' && actual.estado !== 'suspendido')
      fail(409, `Está ${NOMBRE_ESTADO[actual.estado]}: cambia su estado en lugar de darlo de alta o de baja`);
    if (!activo && l.fijos?.includes(codigo))
      fail(409, 'El programa usa este código: se le puede cambiar el nombre, pero no darlo de baja');
    estado = activo ? 'activo' : 'suspendido';
  }
  const x = extras(l, b, detalle);
  const cambios = [
    ...(nombre !== actual.nombre ? [`nombre: ${actual.nombre} → ${nombre}`] : []),
    ...(l.detalle && detalle !== actual.detalle
      ? [`${l.detalle.nombre.toLowerCase()}: ${actual.detalle || '—'} → ${detalle || '—'}`]
      : []),
    ...(l.numero && b.numero !== undefined && x.at(-1)![1] !== actual.numero
      ? [`${l.numero.nombre.toLowerCase()}: ${actual.numero ?? '—'} → ${x.at(-1)![1] ?? '—'}`]
      : []),
    ...(estado !== actual.estado ? [activo ? 'vuelve a estar en uso' : 'dado de baja'] : []),
  ];
  await db.batch([
    db
      .prepare(`UPDATE ${l.tabla} SET nombre = ?, activo = ?${x.map(([k]) => `, ${k} = ?`).join('')} WHERE codigo = ?`)
      .bind(nombre, activo, ...x.map(([, v]) => v), codigo),
    ...(estado !== actual.estado
      ? [sentenciaFicha(db, l.clave, codigo, { estado, organizacion_id: actual.organizacion_id })]
      : []),
    ...(cambios.length
      ? [
          apunteMaestro(
            c,
            l,
            'cambio',
            codigo,
            cambios.join('; '),
            '',
            diferencias(
              {
                nombre: actual.nombre,
                detalle: actual.detalle,
                numero: actual.numero,
                estado: NOMBRE_ESTADO[actual.estado],
              },
              {
                nombre,
                detalle: l.detalle ? detalle : undefined,
                numero: l.numero ? x.at(-1)![1] : undefined,
                estado: NOMBRE_ESTADO[estado],
              },
              {
                nombre: 'Nombre',
                detalle: l.detalle?.nombre ?? 'Dato',
                numero: l.numero?.nombre ?? 'Número',
                estado: 'Estado',
              },
            ),
          ),
        ]
      : []),
  ]);
  return reply<'putMaestrosByListaByCodigo'>(c, { ok: true });
});

/** Se borra un código que no se ha usado nunca; si se usa, se da de baja o se deja obsoleto. */
maestros.delete('/:lista/:codigo', async (c) => {
  const l = listaDe(c);
  const db = c.env.DB;
  const codigo = c.req.param('codigo');
  const { f } = await codigoVisible(c, l, codigo);
  requireCambiar(c, f);
  if (l.fijos?.includes(codigo)) fail(409, 'El programa usa este código y no se puede borrar');
  const usos = await db
    .prepare(consultaUsos(l))
    .bind(...l.usos.map(() => codigo))
    .first<{ n: number }>();
  if (usos!.n > 0) fail(409, `Ese código se usa ${usos!.n} veces: dalo de baja en lugar de borrarlo`);
  const sustituye = await db
    .prepare('SELECT codigo FROM maestro_fichas WHERE lista = ? AND sustituido_por = ? LIMIT 1')
    .bind(l.clave, codigo)
    .first<{ codigo: string }>();
  if (sustituye) fail(409, `Sustituye a ${sustituye.codigo}: no se puede borrar`);
  await db.batch([
    db.prepare(`DELETE FROM ${l.tabla} WHERE codigo = ?`).bind(codigo),
    db.prepare('DELETE FROM maestro_fichas WHERE lista = ? AND codigo = ?').bind(l.clave, codigo),
    db.prepare('DELETE FROM maestro_codigos_externos WHERE lista = ? AND codigo = ?').bind(l.clave, codigo),
    db.prepare('DELETE FROM maestro_traducciones WHERE lista = ? AND codigo = ?').bind(l.clave, codigo),
    apunteMaestro(c, l, 'borrado', codigo),
  ]);
  return reply<'deleteMaestrosByListaByCodigo'>(c, { ok: true });
});

/**
 * Comprueba que una especialidad existe y está activa. '' (ninguna) siempre vale, y también la que ya tenía el
 * registro (`actual`) aunque se haya dado de baja: si no, no se podría guardar ningún otro cambio.
 */
export async function comprobarEspecialidad(db: D1Database, v: unknown, actual?: string | null): Promise<string> {
  const e = optionalText(v, 40);
  if (
    e &&
    e !== actual &&
    !(await db.prepare('SELECT 1 FROM especialidades WHERE codigo = ? AND activo = 1').bind(e).first())
  ) {
    fail(400, 'Especialidad no válida');
  }
  return e;
}

/**
 * El símbolo de una unidad de la tabla maestra. Admite que llegue escrita de otra forma («UD», «Unidad»), como en las
 * hojas de cálculo. `actuales` son las que ya tenía el registro: se respetan aunque no estén
 * en la lista.
 */
export async function unidadDeLista(db: D1Database, v: unknown, actuales: readonly string[] = []): Promise<string> {
  const u = optionalText(v, 20);
  if (!u || actuales.includes(u)) return u;
  return elegirUnidad(await leerUnidades(db), u);
}

export type Unidad = { codigo: string; nombre: string; simbolo: string };

/** Las unidades activas, para comprobar muchas filas con una sola consulta (ver `elegirUnidad`). */
export async function leerUnidades(db: D1Database): Promise<Unidad[]> {
  const { results } = await db.prepare('SELECT codigo, nombre, simbolo FROM unidades WHERE activo = 1').all<Unidad>();
  return results;
}

/** Lo mismo que `unidadDeLista`, con las unidades ya leídas. */
export function elegirUnidad(unidades: readonly Unidad[], v: unknown, actuales: readonly string[] = []): string {
  const u = optionalText(v, 20);
  if (!u || actuales.includes(u)) return u;
  const n = u.toLowerCase();
  const fila =
    unidades.find((r) => r.simbolo === u) ??
    unidades.find((r) => [r.simbolo, r.codigo, r.nombre].some((x) => x.toLowerCase() === n));
  return fila?.simbolo ?? fail(400, `La unidad «${u}» no está en la tabla de unidades`);
}

/** Los EPI de una máquina: nombres de la tabla maestra separados por comas. Los que ya tenía (`actual`) se respetan. */
export async function episDeLista(db: D1Database, v: unknown, actual: string): Promise<string> {
  const partes = (t: string) =>
    t
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);
  const pedidos = partes(optionalText(v, 1000));
  if (!pedidos.length) return '';
  const { results } = await db.prepare('SELECT nombre FROM epis WHERE activo = 1').all<{ nombre: string }>();
  const validos = [...results.map((r) => r.nombre), ...partes(actual)];
  const nombres = pedidos.map(
    (p) =>
      validos.find((x) => normalizar(x) === normalizar(p)) ??
      fail(400, `«${p}» no está en la tabla de equipos de protección`),
  );
  return [...new Set(nombres)].join(', ');
}
