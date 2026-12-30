import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { optionalText } from '../../../shared/http.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { cadena } from '../../organizaciones/domain/arbol.ts';
import { esPermiso, type Permiso, PERMISOS_CENTRALES } from '../../usuarios/domain/roles.ts';
import {
  CAMPOS_RESTRINGIBLES,
  esCampo,
  limitesDe,
  type Limites,
  type Recurso,
  RECURSOS,
  type Restriccion,
  vigentes,
} from '../domain/reglas.ts';

/**
 * Restricciones por campo (ADR 0031): las pone quien administra la organización y valen en ella y en las de debajo.
 * Se montan en /api/restricciones; cada ruta que enseña o cambia un campo restringible las aplica con `limites`.
 */
export const restricciones = new Hono<AppEnv>();

async function leer(db: D1Database, org: number) {
  const [orgs, filas] = await db.batch([
    db.prepare('SELECT id, padre_id, nombre FROM organizaciones'),
    db.prepare('SELECT organizacion_id, recurso, campo, ver, cambiar, motivo, puesta FROM restricciones_campo'),
  ]);
  const todas = (orgs?.results ?? []) as { id: number; padre_id: number | null; nombre: string }[];
  const ids = cadena(todas, org).map((o) => o.id);
  const puestas = ((filas?.results ?? []) as (Restriccion & { motivo: string; puesta: string })[]).filter(
    (r) =>
      esCampo(r.recurso, r.campo) &&
      (r.ver === null || esPermiso(r.ver)) &&
      (r.cambiar === null || esPermiso(r.cambiar)),
  );
  return { todas, ids, vig: vigentes(puestas, ids) as (Restriccion & { motivo: string; puesta: string })[] };
}

/** Lo que la persona no puede ver ni cambiar de un recurso en la organización en la que trabaja. */
export async function limites(db: D1Database, u: SessionUser, recurso: Recurso): Promise<Limites> {
  const org = orgDe(u);
  if (!org) return { ocultos: [], fijos: [] };
  return limitesDe(recurso, (await leer(db, org)).vig, u.permisos);
}

/** Lo que no puede ver ni cambiar la persona, para que la pantalla lo diga. */
restricciones.get('/mias', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const vig = org ? (await leer(db, org)).vig : [];
  return reply<'getRestriccionesMias'>(
    c,
    Object.fromEntries(RECURSOS.map((r) => [r, limitesDe(r, vig, u.permisos)])) as Record<Recurso, Limites>,
  );
});

restricciones.get('/', async (c) => {
  requirePermiso(c, 'organizaciones.gestionar');
  const org = orgDe(c.get('user'));
  const { todas, vig } = await leer(c.env.DB, org);
  const nombre = (id: number) => todas.find((o) => o.id === id)?.nombre ?? '';
  return reply<'getRestricciones'>(c, {
    campos: RECURSOS.flatMap((recurso) =>
      Object.entries(CAMPOS_RESTRINGIBLES[recurso]).map(([campo, x]) => {
        const r = vig.find((v) => v.recurso === recurso && v.campo === campo);
        return {
          recurso,
          campo,
          nombre: x.nombre,
          ver: r?.ver ?? null,
          cambiar: r?.cambiar ?? null,
          motivo: r?.motivo ?? '',
          organizacion_id: r?.organizacion_id ?? null,
          organizacion: r ? nombre(r.organizacion_id) : null,
          heredada: Boolean(r && r.organizacion_id !== org),
        };
      }),
    ),
  });
});

const permisoO = (v: unknown, campo: string): Permiso | null => {
  if (v === null || v === undefined || v === '') return null;
  if (!esPermiso(v)) fail(400, `${campo}: permiso no válido`);
  if (PERMISOS_CENTRALES.includes(v)) fail(400, `${campo}: «${v}» solo vale desde la central; elige otro`);
  return v;
};

function campoDe(c: { req: { param: (k: string) => string } }): { recurso: Recurso; campo: string; nombre: string } {
  const recurso = c.req.param('recurso');
  const campo = c.req.param('campo');
  if (!esCampo(recurso, campo)) fail(404, 'Ese campo no se puede restringir');
  const nombre = (CAMPOS_RESTRINGIBLES[recurso as Recurso] as Record<string, { nombre: string }>)[campo]!.nombre;
  return { recurso: recurso as Recurso, campo, nombre };
}

const textoDe = (ver: Permiso | null, cambiar: Permiso | null) =>
  [ver ? `ver con ${ver}` : '', cambiar ? `cambiar con ${cambiar}` : ''].filter(Boolean).join(', ') ||
  'sin restricción';

restricciones.put('/:recurso/:campo', async (c) => {
  requirePermiso(c, 'organizaciones.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const { recurso, campo, nombre } = campoDe(c);
  const b = await readOpBody<'putRestriccionesByRecursoByCampo'>(c);
  const ver = permisoO(b.ver, 'Ver');
  const cambiar = permisoO(b.cambiar, 'Cambiar');
  if (!ver && !cambiar) fail(400, 'Di qué permiso hace falta para verlo o para cambiarlo (o quita la restricción)');
  const motivo = optionalText(b.motivo, 300);
  if (!motivo) fail(400, 'Di el motivo de la restricción');
  const antes = (await leer(db, org)).vig.find((r) => r.recurso === recurso && r.campo === campo);
  await db.batch([
    db
      .prepare(
        `INSERT INTO restricciones_campo (organizacion_id, recurso, campo, ver, cambiar, motivo, puesta_por)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (organizacion_id, recurso, campo) DO UPDATE SET ver = excluded.ver, cambiar = excluded.cambiar,
           motivo = excluded.motivo, puesta_por = excluded.puesta_por, puesta = datetime('now')`,
      )
      .bind(org, recurso, campo, ver, cambiar, motivo, u.id),
    auditar(c, {
      accion: 'restriccion.puesta',
      modulo: 'organizaciones',
      objeto: `campo:${recurso}.${campo}`,
      detalle: `${nombre}: ${antes ? textoDe(antes.ver, antes.cambiar) : 'sin restricción'} → ${textoDe(ver, cambiar)}`,
      motivo,
    }),
  ]);
  return reply<'putRestriccionesByRecursoByCampo'>(c, { ok: true });
});

restricciones.delete('/:recurso/:campo', async (c) => {
  requirePermiso(c, 'organizaciones.gestionar');
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const { recurso, campo, nombre } = campoDe(c);
  const r = await db
    .prepare(
      'DELETE FROM restricciones_campo WHERE organizacion_id = ? AND recurso = ? AND campo = ? RETURNING ver, cambiar',
    )
    .bind(org, recurso, campo)
    .first<{ ver: Permiso | null; cambiar: Permiso | null }>();
  if (!r) fail(404, 'Esta organización no tiene restricción en ese campo (si la hereda, se quita donde se puso)');
  await auditar(c, {
    accion: 'restriccion.quitada',
    modulo: 'organizaciones',
    objeto: `campo:${recurso}.${campo}`,
    detalle: `${nombre}: ${textoDe(r.ver, r.cambiar)} → sin restricción`,
  }).run();
  return reply<'deleteRestriccionesByRecursoByCampo'>(c, { ok: true });
});
