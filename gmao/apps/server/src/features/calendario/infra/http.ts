import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { type Calendario, leerCalendario } from '../domain/calendario.ts';

/** El horario del taller y sus días especiales. Se monta en /api/calendario. */
export const calendario = new Hono<AppEnv>();

interface Fila {
  id: number;
  organizacion_id: number;
  organizacion: string;
  motivo: string;
  usuario: string | null;
  creado: string;
}

/** El horario que vale en una organización: el último suyo o, si no tiene, el de la más cercana de arriba. */
export async function calendarioDe(db: D1Database, org: number): Promise<(Calendario & Fila) | null> {
  const f = await db
    .prepare(
      `WITH RECURSIVE cadena (id, padre, nombre, n) AS (
         SELECT id, padre_id, nombre, 0 FROM organizaciones WHERE id = ?
         UNION ALL SELECT g.id, g.padre_id, g.nombre, c.n + 1 FROM organizaciones g JOIN cadena c ON g.id = c.padre
           WHERE c.n < 50)
       SELECT k.*, c.nombre AS organizacion, u.nombre AS usuario FROM cadena c
         JOIN calendarios k ON k.id = (SELECT MAX(id) FROM calendarios WHERE organizacion_id = c.id)
         LEFT JOIN usuarios u ON u.id = k.usuario_id ORDER BY c.n LIMIT 1`,
    )
    .bind(org)
    .first<Fila & { zona: Calendario['zona']; semana: string; dias: string }>();
  if (!f) return null;
  return {
    ...f,
    semana: JSON.parse(f.semana) as Calendario['semana'],
    dias: JSON.parse(f.dias) as Calendario['dias'],
  };
}

/** Una versión concreta del horario: con la que se calculó un plazo. */
export async function calendarioPorId(db: D1Database, id: number): Promise<Calendario | null> {
  const f = await db
    .prepare('SELECT zona, semana, dias FROM calendarios WHERE id = ?')
    .bind(id)
    .first<{ zona: Calendario['zona']; semana: string; dias: string }>();
  return f && { zona: f.zona, semana: JSON.parse(f.semana), dias: JSON.parse(f.dias) };
}

calendario.get('/', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const u = c.get('user');
  const k = await calendarioDe(c.env.DB, orgDe(u));
  return reply<'getCalendario'>(c, {
    version: k?.id ?? 0,
    zona: k?.zona ?? 'Europe/Madrid',
    semana: k?.semana ?? Array.from({ length: 7 }, () => []),
    dias: k?.dias ?? [],
    heredado_de: k && k.organizacion_id !== orgDe(u) ? k.organizacion : null,
    cambiado: k?.creado ?? null,
    cambiado_por: k?.usuario ?? null,
    motivo: k?.motivo ?? '',
    puede_cambiar: tiene(u, 'usuarios.gestionar'),
  });
});

/** Guarda una versión nueva. Las averías que ya tienen plazos conservan los suyos. */
calendario.put('/', async (c) => {
  requirePermiso(c, 'usuarios.gestionar');
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const b = await readOpBody<'putCalendario'>(c);
  const k = leerCalendario(b);
  const motivo = text(b.motivo, 'por qué se cambia', 300);
  const actual = (await calendarioDe(db, org))?.id ?? 0;
  if (b.version !== actual) fail(409, 'Otra persona ha cambiado el horario mientras tanto. Vuelve a abrir la página');
  await db.batch([
    exigir(db, '(SELECT COALESCE(MAX(id), 0) FROM calendarios WHERE organizacion_id = ?) <= ?', org, actual),
    db
      .prepare(
        'INSERT INTO calendarios (organizacion_id, zona, semana, dias, motivo, usuario_id) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .bind(org, k.zona, JSON.stringify(k.semana), JSON.stringify(k.dias), motivo, c.get('user').id),
    auditar(c, { organizacion_id: org, accion: 'calendario.cambio', detalle: motivo }),
  ]);
  return reply<'putCalendario'>(c, { ok: true });
});
