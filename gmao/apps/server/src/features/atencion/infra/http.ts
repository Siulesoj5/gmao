import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { text } from '../../../shared/http.ts';
import { calendarioDe } from '../../calendario/infra/http.ts';
import { type Hito, leerMatriz, leerPlazos, MATRIZ_INICIAL, matrizANumeros } from '../domain/politica.ts';
import { POLITICA } from './plazos.ts';

/** Cómo sale la prioridad de una avería y en cuánto tiempo se atiende. Se monta en /api/plazos-atencion. */
export const atencion = new Hono<AppEnv>();

export async function politicaDe(db: D1Database, org: number) {
  const p = await db
    .prepare(
      `${POLITICA('?1')} SELECT v.*, g.nombre AS organizacion, u.nombre AS usuario FROM vale v
       JOIN organizaciones g ON g.id = v.organizacion_id LEFT JOIN usuarios u ON u.id = v.usuario_id`,
    )
    .bind(org)
    .first<{
      id: number;
      matriz: string;
      organizacion_id: number;
      organizacion: string;
      motivo: string;
      usuario: string | null;
      creada: string;
    }>();
  return p ?? null;
}

atencion.get('/', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const p = await politicaDe(db, orgDe(u));
  const { results } = await db
    .prepare('SELECT prioridad, hito, minutos / 60.0 AS horas, laboral FROM politica_plazos WHERE politica_id = ?')
    .bind(p?.id ?? 0)
    .all<{ prioridad: number; hito: Hito; horas: number; laboral: 0 | 1 }>();
  return reply<'getPlazosAtencion'>(c, {
    version: p?.id ?? 0,
    matriz: matrizANumeros(p?.matriz ?? MATRIZ_INICIAL),
    plazos: results.map((p) => ({ ...p, laboral: p.laboral === 1 })),
    con_horario: (await calendarioDe(db, orgDe(u))) !== null,
    heredada_de: p && p.organizacion_id !== orgDe(u) ? p.organizacion : null,
    cambiada: p?.creada ?? null,
    cambiada_por: p?.usuario ?? null,
    motivo: p?.motivo ?? '',
    puede_cambiar: tiene(u, 'usuarios.gestionar'),
  });
});

/** Guarda una versión nueva. Las averías que ya tienen plazos conservan los suyos. */
atencion.put('/', async (c) => {
  requirePermiso(c, 'usuarios.gestionar');
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const b = await readOpBody<'putPlazosAtencion'>(c);
  const matriz = leerMatriz(b.matriz);
  const plazos = leerPlazos(b.plazos);
  const motivo = text(b.motivo, 'por qué se cambia', 300);
  if (plazos.some((p) => p.laboral) && !(await calendarioDe(db, org)))
    fail(409, 'Para contar solo el horario del taller, antes hay que ponerlo');
  const actual = (await politicaDe(db, org))?.id ?? 0;
  if (b.version !== actual) fail(409, 'Otra persona ha cambiado los plazos mientras tanto. Vuelve a abrir la página');
  await db.batch([
    exigir(db, '(SELECT COALESCE(MAX(id), 0) FROM politicas_atencion WHERE organizacion_id = ?) <= ?', org, actual),
    db
      .prepare('INSERT INTO politicas_atencion (organizacion_id, matriz, motivo, usuario_id) VALUES (?, ?, ?, ?)')
      .bind(org, matriz, motivo, c.get('user').id),
    ...plazos.map((p) =>
      db
        .prepare(
          `INSERT INTO politica_plazos (politica_id, prioridad, hito, minutos, laboral)
           VALUES ((SELECT MAX(id) FROM politicas_atencion), ?, ?, ?, ?)`,
        )
        .bind(p.prioridad, p.hito, Math.round(p.horas * 60), p.laboral ? 1 : 0),
    ),
    auditar(c, { organizacion_id: org, accion: 'plazos.cambio', detalle: motivo }),
  ]);
  return reply<'putPlazosAtencion'>(c, { ok: true });
});
