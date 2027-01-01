import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { flag, optionalId, optionalText } from '../../../shared/http.ts';
import { comprobarPersona } from '../../mejora/infra/http.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { COMPROBACIONES } from '../domain/datos.ts';

/** Los datos que no cuadran, quién los mira y cuáles se dan por buenos (ADR 0122). Se monta en /api/indicadores/datos. */
export const datos = new Hono<AppEnv>();

/** Los que se enseñan de cada comprobación; el número total sí es de todos. */
const TOPE = 50;

datos.get('/', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  type R = OpResponse<'getIndicadoresDatos'>;
  type Fila = Omit<R['comprobaciones'][number]['lista'][number], 'buena'> & { buena: 0 | 1; total: number };
  const filas = await db.batch<Fila>(
    COMPROBACIONES.map((x) =>
      db
        .prepare(
          `SELECT d.objeto AS objeto_id, d.activo_id, d.activo, d.que, d.enlace, d.fecha, r.responsable_id,
             p.nombre AS responsable, COALESCE(r.buena, 0) AS buena, COALESCE(r.motivo, '') AS motivo,
             COUNT(*) OVER (PARTITION BY COALESCE(r.buena, 0)) AS total
           FROM (${x.sql(filtroActivos(u))}) d
           LEFT JOIN datos_revisados r ON r.organizacion_id = ? AND r.regla = ? AND r.objeto_id = d.objeto
           LEFT JOIN usuarios p ON p.id = r.responsable_id
           ORDER BY COALESCE(r.buena, 0), d.fecha DESC, d.objeto DESC LIMIT ${TOPE}`,
        )
        .bind(orgDe(u), x.clave),
    ),
  );
  return reply<'getIndicadoresDatos'>(c, {
    comprobaciones: COMPROBACIONES.map((x, i) => {
      const lista = filas[i]!.results;
      return {
        ...{ clave: x.clave, nombre: x.nombre, arreglo: x.arreglo, tipo: x.tipo },
        por_revisar: lista.find((f) => !f.buena)?.total ?? 0,
        lista: lista.map((f) => ({
          ...{ objeto_id: f.objeto_id, activo_id: f.activo_id, activo: f.activo, que: f.que, enlace: f.enlace },
          ...{ fecha: f.fecha, responsable_id: f.responsable_id, responsable: f.responsable },
          ...{ buena: f.buena === 1, motivo: f.motivo },
        })),
      };
    }),
    puede_revisar: tiene(u, 'ordenes.planificar'),
  });
});

/** Dice quién lo mira, o que se ha mirado y está bien así. No cambia el dato. */
datos.put('/', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const b = await readOpBody<'putIndicadoresDatos'>(c);
  const regla = COMPROBACIONES.find((x) => x.clave === b.regla) ?? fail(400, 'Esa comprobación no existe');
  const objeto = optionalId(b.objeto_id, 'Dato') ?? fail(400, 'Elige el dato');
  const responsable = optionalId(b.responsable_id, 'Quién lo mira');
  const buena = flag(b.buena, false);
  const motivo = optionalText(b.motivo, 500);
  if (buena && !motivo) fail(400, 'Explica por qué está bien así');
  await comprobarPersona(db, responsable, orgDe(u));
  const dato = await db
    .prepare(`SELECT d.activo, d.que FROM (${regla.sql(filtroActivos(u))}) d WHERE d.objeto = ?`)
    .bind(objeto)
    .first<{ activo: string; que: string }>();
  if (!dato) fail(409, 'Eso ya no sale: se ha corregido mientras tanto');
  const antes = await db
    .prepare('SELECT responsable_id FROM datos_revisados WHERE organizacion_id = ? AND regla = ? AND objeto_id = ?')
    .bind(orgDe(u), regla.clave, objeto)
    .first<{ responsable_id: number | null }>();
  await db.batch([
    db
      .prepare(
        `INSERT INTO datos_revisados (organizacion_id, regla, objeto_id, responsable_id, buena, motivo, usuario_id)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (organizacion_id, regla, objeto_id) DO UPDATE SET responsable_id = excluded.responsable_id,
           buena = excluded.buena, motivo = excluded.motivo, usuario_id = excluded.usuario_id, creado = datetime('now')`,
      )
      .bind(orgDe(u), regla.clave, objeto, responsable, buena ? 1 : 0, motivo, u.id),
    auditar(c, {
      accion: 'indicadores.dato',
      modulo: 'indicadores',
      objeto: `${regla.clave}:${objeto}`,
      detalle: `${regla.nombre}: ${dato.activo}. ${buena ? 'Está bien así' : responsable ? 'Alguien lo mira' : 'Por revisar'}`,
      motivo,
    }),
    ...(responsable && !buena && responsable !== antes?.responsable_id
      ? sentenciasNotificar(db, {
          ...{ para: [responsable], organizacion: orgDe(u), tipo: 'indicador', salvo: u.id },
          texto: `Mira este dato: ${regla.nombre.toLowerCase()} (${dato.activo})`.slice(0, 300),
          enlace: '/indicadores/datos',
        })
      : []),
  ]);
  return reply<'putIndicadoresDatos'>(c, { ok: true });
});
