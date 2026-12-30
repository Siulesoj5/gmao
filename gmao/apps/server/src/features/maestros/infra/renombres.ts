import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requireCatalogoComun, tiene } from '../../../shared/acceso.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, oneOf, optionalText, text } from '../../../shared/http.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { ORGANIZACION_CENTRAL } from '../../usuarios/domain/roles.ts';
import { repetido } from '../domain/normalizar.ts';
import {
  ambitoDe,
  codigoVisible,
  type FilaMaestra,
  leerTabla,
  listaDe,
  type ListaElegida,
  puedeCambiar,
  requireCambiar,
  visibles,
} from './fichas.ts';
import { apunteMaestro } from './http.ts';

/**
 * Proponer el cambio de nombre de un código. El código no cambia; el nombre, si el código ya se usa y la instalación
 * pide validar los maestros, no se cambia directamente: se propone y lo acepta otra persona que pueda cambiarlo.
 * Quien administra una organización también puede proponer un nombre para un código del catálogo común. Se monta en
 * /api/maestros, antes de las demás rutas.
 */
export const renombresMaestros = new Hono<AppEnv>();

interface FilaRenombre {
  id: number;
  lista: string;
  codigo: string;
  nombre_antes: string;
  nombre_nuevo: string;
  motivo: string;
  propuesto_por_id: number | null;
  propuesto_por: string | null;
  propuesto: string;
}

/** Comprueba que un nombre nuevo vale para el código: distinto, sin repetir lo que se ve y, si es un EPI usado, nada. */
function comprobarNombre(
  l: ListaElegida,
  f: FilaMaestra,
  nombre: string,
  todas: FilaMaestra[],
  ambito: Parameters<typeof visibles>[1],
) {
  if (nombre === f.nombre) fail(400, 'Es el mismo nombre que ya tiene');
  // Las máquinas guardan el nombre del EPI: si se usa, no se cambia.
  if (f.usos && l.tabla === 'epis')
    fail(409, `«${f.nombre}» ya se usa y no se puede cambiar de nombre: añade otro EPI y da este de baja`);
  const otras = visibles(todas, ambito).filter((x) => x.codigo !== f.codigo && x.estado !== 'archivado');
  const igual = repetido(nombre, otras);
  if (igual) fail(409, `Ya existe «${igual.nombre}» con el código ${igual.codigo}`);
}

/** Avisa a quien puede aceptar la propuesta: la central para el catálogo común, o quien administra la organización. */
const avisar = (db: D1Database, l: ListaElegida, f: FilaMaestra, texto: string, salvo: number) =>
  sentenciasNotificar(db, {
    para: f.organizacion_id === null ? 'catalogos.gestionar' : 'organizaciones.gestionar',
    tipo: 'alarma',
    texto: `${texto} en «${l.nombre}»: falta aceptarlo`,
    enlace: '/maestros',
    organizacion: f.organizacion_id ?? ORGANIZACION_CENTRAL,
    salvo,
  });

renombresMaestros.get('/:lista/renombres', async (c) => {
  const l = listaDe(c);
  const db = c.env.DB;
  const u = c.get('user');
  const [filas, ambito, { results }] = await Promise.all([
    leerTabla(db, l),
    ambitoDe(db, u),
    db
      .prepare(
        `SELECT r.id, r.lista, r.codigo, r.nombre_antes, r.nombre_nuevo, r.motivo, r.propuesto_por AS propuesto_por_id,
           p.nombre AS propuesto_por, r.propuesto
         FROM maestro_renombres r LEFT JOIN usuarios p ON p.id = r.propuesto_por
         WHERE r.lista = ? AND r.estado = 'pendiente' ORDER BY r.id`,
      )
      .bind(l.clave)
      .all<FilaRenombre>(),
  ]);
  const vistas = visibles(filas, ambito);
  const out = [];
  for (const r of results) {
    const f = vistas.find((x) => x.codigo === r.codigo);
    if (!f) continue;
    const mia = r.propuesto_por_id === u.id;
    out.push({
      id: r.id,
      codigo: r.codigo,
      nombre_antes: r.nombre_antes,
      nombre_nuevo: r.nombre_nuevo,
      motivo: r.motivo,
      propuesto_por: r.propuesto_por,
      propuesto: r.propuesto,
      usos: f.usos,
      puede_aceptar: !mia && puedeCambiar(u, f),
      puede_retirar: mia,
    });
  }
  return reply<'getMaestrosByListaRenombres'>(c, out);
});

renombresMaestros.post('/:lista/:codigo/renombre', async (c) => {
  const l = listaDe(c);
  const db = c.env.DB;
  const u = c.get('user');
  const codigo = c.req.param('codigo');
  const { f, filas, ambito } = await codigoVisible(c, l, codigo);
  // Lo propone quien puede cambiar el código, o quien administra una organización (para el catálogo común).
  if (!puedeCambiar(u, f)) {
    if (f.organizacion_id !== null || !tiene(u, 'organizaciones.gestionar') || !orgDe(u)) requireCambiar(c, f);
  }
  if (f.organizacion_id === null) requireCatalogoComun(c);
  const b = await readOpBody<'postMaestrosByListaByCodigoRenombre'>(c);
  const nombre = text(b.nombre, 'el nombre nuevo', 120);
  const motivo = text(b.motivo, 'por qué se cambia', 300);
  comprobarNombre(l, f, nombre, filas, ambito);
  const ya = await db
    .prepare("SELECT 1 FROM maestro_renombres WHERE lista = ? AND codigo = ? AND estado = 'pendiente'")
    .bind(l.clave, codigo)
    .first();
  if (ya) fail(409, 'Ya hay un cambio de nombre propuesto para este código: que se resuelva antes');
  const [alta] = await db.batch<{ id: number }>([
    db
      .prepare(
        `INSERT INTO maestro_renombres (lista, codigo, nombre_antes, nombre_nuevo, motivo, propuesto_por)
         VALUES (?, ?, ?, ?, ?, ?) RETURNING id`,
      )
      .bind(l.clave, codigo, f.nombre, nombre, motivo, u.id),
    apunteMaestro(c, l, 'renombre_propuesto', codigo, `${f.nombre} → ${nombre}`, motivo),
    ...avisar(db, l, f, `Se ha propuesto llamar «${nombre}» a «${f.nombre}»`, u.id),
  ]);
  return reply<'postMaestrosByListaByCodigoRenombre'>(c, { id: alta!.results[0]!.id }, 201);
});

/**
 * Resolver una propuesta: aceptarla o rechazarla (otra persona que pueda cambiar el código; rechazar pide motivo), o
 * retirarla (quien la propuso). Al aceptar, si el nombre ha cambiado desde que se propuso, no se aplica.
 */
renombresMaestros.post('/:lista/renombres/:id/resolver', async (c) => {
  const l = listaDe(c);
  const db = c.env.DB;
  const u = c.get('user');
  const id = Number(c.req.param('id'));
  const r = Number.isInteger(id)
    ? await db
        .prepare("SELECT * FROM maestro_renombres WHERE id = ? AND lista = ? AND estado = 'pendiente'")
        .bind(id, l.clave)
        .first<{ codigo: string; nombre_antes: string; nombre_nuevo: string; propuesto_por: number | null }>()
    : null;
  if (!r) fail(404, 'No hay ninguna propuesta pendiente con ese número');
  const { f, filas, ambito } = await codigoVisible(c, l, r.codigo);
  const b = await readOpBody<'postMaestrosByListaRenombresByIdResolver'>(c);
  const decision = oneOf(b.decision, ['aceptar', 'rechazar', 'retirar'] as const, 'la decisión');
  const motivo = optionalText(b.motivo, 300) ?? '';
  const mia = r.propuesto_por === u.id;
  if (decision === 'retirar') {
    if (!mia) fail(403, 'Una propuesta la retira quien la hizo');
  } else {
    requireCambiar(c, f);
    if (mia) fail(409, 'Lo has propuesto tú: lo acepta o lo rechaza otra persona');
    if (decision === 'rechazar' && !motivo) fail(400, 'Para rechazarla, di por qué');
  }
  const estado = { aceptar: 'aceptado', rechazar: 'rechazado', retirar: 'retirado' }[decision];
  const cerrar = db
    .prepare(
      `UPDATE maestro_renombres SET estado = ?, resuelto_por = ?, resuelto = ?, motivo_resolucion = ?
       WHERE id = ? AND estado = 'pendiente'`,
    )
    .bind(estado, u.id, nowStamp(), motivo, id);
  const aviso = (texto: string) =>
    r.propuesto_por && !mia
      ? sentenciasNotificar(db, { para: [r.propuesto_por], tipo: 'alarma', texto, enlace: '/maestros' })
      : [];
  if (decision !== 'aceptar') {
    await db.batch([
      cerrar,
      apunteMaestro(c, l, `renombre_${estado}`, r.codigo, `${r.nombre_antes} → ${r.nombre_nuevo}`, motivo),
      ...aviso(`No se ha aceptado llamar «${r.nombre_nuevo}» a «${r.nombre_antes}»${motivo ? `: ${motivo}` : ''}`),
    ]);
    return reply<'postMaestrosByListaRenombresByIdResolver'>(c, { ok: true });
  }
  if (f.nombre !== r.nombre_antes)
    fail(409, `Desde que se propuso, el nombre ha cambiado a «${f.nombre}»: rechaza esta propuesta y haz otra`);
  comprobarNombre(l, f, r.nombre_nuevo, filas, ambito);
  // Se cambia solo si la propuesta sigue pendiente y el nombre es el de entonces (otra persona pudo resolverla a la vez).
  const [cambio] = await db.batch([
    db
      .prepare(
        `UPDATE ${l.tabla} SET nombre = ? WHERE codigo = ? AND nombre = ?
           AND EXISTS (SELECT 1 FROM maestro_renombres WHERE id = ? AND estado = 'pendiente')`,
      )
      .bind(r.nombre_nuevo, r.codigo, r.nombre_antes, id),
    cerrar,
    apunteMaestro(
      c,
      l,
      'cambio',
      r.codigo,
      `nombre: ${r.nombre_antes} → ${r.nombre_nuevo} (propuesta aceptada)`,
      motivo,
    ),
    ...aviso(`Se ha aceptado: «${r.nombre_antes}» se llama ahora «${r.nombre_nuevo}»`),
  ]);
  if (!cambio!.meta.changes) fail(409, 'Otra persona la ha resuelto a la vez: vuelve a cargar la lista');
  return reply<'postMaestrosByListaRenombresByIdResolver'>(c, { ok: true });
});
