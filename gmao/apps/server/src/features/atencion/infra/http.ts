import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { oneOf, optionalInteger, text } from '../../../shared/http.ts';
import { comprobarEspecialidad } from '../../maestros/infra/http.ts';
import { MOTIVOS_ESPERA } from '../../ordenes/domain/trabajo.ts';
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
      tope_a: number | null;
      pausan: string;
      organizacion_id: number;
      organizacion: string;
      motivo: string;
      usuario: string | null;
      creada: string;
    }>();
  return p ?? null;
}

type Espera = (typeof MOTIVOS_ESPERA)[number];
/** Los motivos de espera que paran el plazo. */
export const pausan = (lista: string | undefined): Espera[] =>
  MOTIVOS_ESPERA.filter((m) => lista?.split(',').includes(m));

atencion.get('/', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const p = await politicaDe(db, orgDe(u));
  const { results } = await db
    .prepare(
      'SELECT especialidad, prioridad, hito, minutos / 60.0 AS horas, laboral FROM politica_plazos WHERE politica_id = ?',
    )
    .bind(p?.id ?? 0)
    .all<{ especialidad: string; prioridad: number; hito: Hito; horas: number; laboral: 0 | 1 }>();
  return reply<'getPlazosAtencion'>(c, {
    version: p?.id ?? 0,
    matriz: matrizANumeros(p?.matriz ?? MATRIZ_INICIAL),
    plazos: results.map((p) => ({ ...p, laboral: p.laboral === 1 })),
    tope_a: p?.tope_a ?? null,
    pausan: pausan(p?.pausan),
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
  for (const e of new Set(plazos.map((p) => p.especialidad))) if (e) await comprobarEspecialidad(db, e);
  const tope = optionalInteger(b.tope_a, 'La prioridad de las máquinas críticas', 1, 4);
  const paran = Array.isArray(b.pausan) ? b.pausan.map((m) => oneOf(m, MOTIVOS_ESPERA, 'Motivo de espera')) : [];
  const motivo = text(b.motivo, 'por qué se cambia', 300);
  if (plazos.some((p) => p.laboral) && !(await calendarioDe(db, org)))
    fail(409, 'Para contar solo el horario del taller, antes hay que ponerlo');
  const actual = (await politicaDe(db, org))?.id ?? 0;
  if (b.version !== actual) fail(409, 'Otra persona ha cambiado los plazos mientras tanto. Vuelve a abrir la página');
  await db.batch([
    exigir(db, '(SELECT COALESCE(MAX(id), 0) FROM politicas_atencion WHERE organizacion_id = ?) <= ?', org, actual),
    db
      .prepare(
        'INSERT INTO politicas_atencion (organizacion_id, matriz, motivo, usuario_id, tope_a, pausan) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .bind(org, matriz, motivo, c.get('user').id, tope, pausan(paran.join(',')).join(',')),
    ...plazos.map((p) =>
      db
        .prepare(
          `INSERT INTO politica_plazos (politica_id, especialidad, prioridad, hito, minutos, laboral)
           VALUES ((SELECT MAX(id) FROM politicas_atencion), ?, ?, ?, ?, ?)`,
        )
        .bind(p.especialidad, p.prioridad, p.hito, Math.round(p.horas * 60), p.laboral ? 1 : 0),
    ),
    auditar(c, { organizacion_id: org, accion: 'plazos.cambio', detalle: motivo }),
  ]);
  return reply<'putPlazosAtencion'>(c, { ok: true });
});
