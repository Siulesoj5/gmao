import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { requirePermiso } from '../../../shared/acceso.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, oneOf, optionalNumber, optionalText } from '../../../shared/http.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { alertaCopias, type Apunte, HORAS_POR_DEFECTO } from '../domain/estado.ts';

/**
 * Registro de las copias de seguridad (ADR 0061). El programa de copias (`npm run copia`) informa de cada copia,
 * comprobación y restauración con una cuenta técnica; aquí se ve el estado y, si una falla o hace demasiado que no se
 * hace ninguna, se avisa a quien gestiona los ajustes. Se monta en /api/copias.
 */
export const copias = new Hono<AppEnv>();

copias.post('/registro', async (c) => {
  const u = c.get('user');
  if (!u.tecnica) fail(403, 'Informa de las copias el programa de copias, con su cuenta técnica');
  requirePermiso(c, 'ajustes.gestionar');
  const b = await readOpBody<'postCopiasRegistro'>(c);
  const r = await c.env.DB.prepare(
    `INSERT INTO copias_registro (operacion, resultado, copia, origen, entorno, bytes, segundos, horas_copia, detalle, creado, cuenta_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
  )
    .bind(
      oneOf(b.operacion, ['crear', 'comprobar', 'restaurar'] as const, 'Operación'),
      oneOf(b.resultado, ['bien', 'mal'] as const, 'Resultado'),
      optionalText(b.copia, 200),
      optionalText(b.origen, 100),
      oneOf(b.entorno, ['produccion', 'prueba'] as const, 'Entorno'),
      optionalNumber(b.bytes, 'Tamaño', 0, 10_000_000_000),
      optionalNumber(b.segundos, 'Segundos', 0, 1_000_000),
      optionalNumber(b.horas_copia, 'Horas de la copia', 0, 1_000_000),
      optionalText(b.detalle, 500),
      nowStamp(),
      u.id,
    )
    .first<{ id: number }>();
  return reply<'postCopiasRegistro'>(c, { id: r!.id }, 201);
});

const ULTIMOS = `SELECT r.id, r.operacion, r.resultado, r.copia, r.origen, r.entorno, r.bytes, r.segundos, r.detalle, r.creado
  FROM copias_registro r ORDER BY r.id DESC LIMIT 50`;

copias.get('/', async (c) => {
  requirePermiso(c, 'ajustes.gestionar');
  const { results } = await c.env.DB.prepare(ULTIMOS).all<OpResponse<'getCopias'>['registro'][number]>();
  return reply<'getCopias'>(c, {
    registro: results,
    max_horas: HORAS_POR_DEFECTO,
    alerta: alertaCopias(results as Apunte[], new Date()),
  });
});

/**
 * Tarea programada: si hay algo que avisar, una notificación al día a quien gestiona los ajustes. Devuelve cuántas
 * notificaciones nuevas ha puesto.
 */
export async function revisarCopias(db: D1Database, ahora: Date): Promise<number> {
  const { results } = await db.prepare(ULTIMOS).all<Apunte>();
  const alerta = alertaCopias(results, ahora);
  if (!alerta) return 0;
  const lote = await db.batch(
    sentenciasNotificar(db, {
      tipo: 'copia',
      texto: `Copias de seguridad: ${alerta}`,
      enlace: '/configuracion',
      para: 'ajustes.gestionar',
      clave: `copias:${ahora.toISOString().slice(0, 10)}`,
    }),
  );
  return lote.reduce((n, r) => n + Number(r.meta.changes ?? 0), 0);
}
