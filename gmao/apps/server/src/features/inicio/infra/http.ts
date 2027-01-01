import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, orgDe } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { oneOf, optionalId, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { PERFILES } from '../../organizaciones/domain/interfaz.ts';
import { permisosDe, type Rol } from '../../usuarios/domain/roles.ts';
import {
  conFijos,
  deFabrica,
  laVe,
  leerPiezas,
  NOMBRES,
  type Pieza,
  piezasDe,
  plantillaPara,
} from '../domain/panel.ts';

/** Cuántos paneles propios puede tener una persona en cada organización. */
const MAXIMO = 10;

/** El panel de cada persona en «Mi resumen»: el de su organización o uno propio. Se monta en /api/mi-panel. */
export const miPanel = new Hono<AppEnv>();

interface Publicada {
  id: number;
  organizacion_id: number;
  nombre: string;
  perfil: string;
  bloques: string;
}
/** La plantilla que le toca a esta persona, de su organización o de las de arriba. */
async function plantillaDe(c: Context<AppEnv>): Promise<Publicada | null> {
  const u = c.get('user');
  const { results } = await c.env.DB.prepare(
    `WITH RECURSIVE c (id, padre_id, n) AS (
       SELECT id, padre_id, 0 FROM organizaciones WHERE id = ?
       UNION ALL SELECT o.id, o.padre_id, c.n + 1 FROM organizaciones o JOIN c ON o.id = c.padre_id)
     SELECT p.id, p.organizacion_id, p.nombre, p.perfil, v.bloques FROM c
     JOIN panel_plantillas p ON p.organizacion_id = c.id AND p.publicada IS NOT NULL
     JOIN panel_plantilla_versiones v ON v.plantilla_id = p.id AND v.numero = p.publicada ORDER BY c.n`,
  )
    .bind(orgDe(u))
    .all<Publicada>();
  return plantillaPara([...new Set(results.map((x) => x.organizacion_id))], results, u.rol_aqui);
}

miPanel.get('/', async (c) => {
  const u = c.get('user');
  const [plantilla, vistas] = await Promise.all([
    plantillaDe(c),
    c.env.DB.prepare(
      'SELECT id, nombre, bloques, elegida FROM panel_vistas WHERE usuario_id = ? AND organizacion_id = ? ORDER BY id',
    )
      .bind(u.id, orgDe(u))
      .all<{ id: number; nombre: string; bloques: string; elegida: number }>(),
  ]);
  const ve = (x: Pieza) => laVe(x.bloque, u.permisos, u.modulos);
  const base = (plantilla ? piezasDe(plantilla.bloques) : deFabrica(u.permisos)).filter(ve);
  return reply<'getMiPanel'>(c, {
    organizacion: plantilla?.nombre ?? null,
    base,
    vistas: vistas.results.map((v) => ({
      id: v.id,
      nombre: v.nombre,
      elegida: v.elegida === 1,
      bloques: conFijos(piezasDe(v.bloques).filter(ve), base),
    })),
    disponibles: NOMBRES.filter((b) => laVe(b, u.permisos, u.modulos)),
  });
});

/** Solo se guarda lo que la persona puede ver: lo demás no le hace nada. */
const leerVista = (c: Context<AppEnv>, b: { nombre?: unknown; bloques?: unknown }) => ({
  nombre: text(b.nombre, 'un nombre', 40),
  bloques: JSON.stringify(
    leerPiezas(b.bloques)
      .filter((x) => laVe(x.bloque, c.get('user').permisos, c.get('user').modulos))
      .map((x) => ({ ...x, fijo: false })),
  ),
});
const soltar = (c: Context<AppEnv>) =>
  c.env.DB.prepare(
    'UPDATE panel_vistas SET elegida = 0 WHERE usuario_id = ? AND organizacion_id = ? AND elegida = 1',
  ).bind(c.get('user').id, orgDe(c.get('user')));

miPanel.post('/vistas', async (c) => {
  const db = c.env.DB;
  const yo = c.get('user').id;
  const org = orgDe(c.get('user'));
  const v = leerVista(c, await readOpBody<'postMiPanelVistas'>(c));
  const hay = await db
    .prepare('SELECT COUNT(*) AS n FROM panel_vistas WHERE usuario_id = ? AND organizacion_id = ?')
    .bind(yo, org)
    .first<number>('n');
  if ((hay ?? 0) >= MAXIMO) fail(409, `Como mucho ${MAXIMO} paneles: borra alguno`);
  const r = await db.batch<{ id: number }>([
    soltar(c),
    db
      .prepare(
        'INSERT INTO panel_vistas (usuario_id, organizacion_id, nombre, bloques, elegida) VALUES (?, ?, ?, ?, 1) RETURNING id',
      )
      .bind(yo, org, v.nombre, v.bloques),
  ]);
  return reply<'postMiPanelVistas'>(c, { id: r[1]!.results[0]!.id }, 201);
});

async function mia(c: Context<AppEnv>, id: number): Promise<number> {
  const v = await c.env.DB.prepare(
    'SELECT id FROM panel_vistas WHERE id = ? AND usuario_id = ? AND organizacion_id = ?',
  )
    .bind(id, c.get('user').id, orgDe(c.get('user')))
    .first<{ id: number }>();
  return v?.id ?? fail(404, 'Ese panel ya no existe');
}

miPanel.put('/vistas/:id', async (c) => {
  const id = await mia(c, param(c));
  const v = leerVista(c, await readOpBody<'putMiPanelVistasById'>(c));
  await c.env.DB.prepare('UPDATE panel_vistas SET nombre = ?, bloques = ? WHERE id = ?')
    .bind(v.nombre, v.bloques, id)
    .run();
  return reply<'putMiPanelVistasById'>(c, { ok: true });
});

miPanel.delete('/vistas/:id', async (c) => {
  const id = await mia(c, param(c));
  await c.env.DB.prepare('DELETE FROM panel_vistas WHERE id = ?').bind(id).run();
  return reply<'deleteMiPanelVistasById'>(c, { ok: true });
});

/** Elegir cuál se abre: uno propio o, sin ninguno, el de la organización. */
miPanel.put('/', async (c) => {
  const vista = optionalId((await readOpBody<'putMiPanel'>(c)).vista_id, 'Panel');
  const id = vista === null ? null : await mia(c, vista);
  await c.env.DB.batch([
    soltar(c),
    ...(id === null ? [] : [c.env.DB.prepare('UPDATE panel_vistas SET elegida = 1 WHERE id = ?').bind(id)]),
  ]);
  return reply<'putMiPanel'>(c, { ok: true });
});

/** Los paneles que la organización prepara para los suyos. Se monta en /api/paneles. */
export const paneles = new Hono<AppEnv>();
paneles.use('*', conPermiso('organizaciones.gestionar'));

const perfilDe = (v: unknown) => oneOf(v ?? '', ['', ...PERFILES], 'Perfil');

paneles.get('/', async (c) => {
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const [plantillas, versiones] = await Promise.all([
    db
      .prepare(
        'SELECT id, nombre, perfil, publicada FROM panel_plantillas WHERE organizacion_id = ? ORDER BY perfil, nombre',
      )
      .bind(org)
      .all<{ id: number; nombre: string; perfil: '' | (typeof PERFILES)[number]; publicada: number | null }>(),
    db
      .prepare(
        `SELECT v.plantilla_id, v.numero, v.bloques, v.creado, u.nombre AS persona FROM panel_plantillas p
         JOIN panel_plantilla_versiones v ON v.plantilla_id = p.id LEFT JOIN usuarios u ON u.id = v.creado_por
         WHERE p.organizacion_id = ? ORDER BY v.numero DESC`,
      )
      .bind(org)
      .all<{ plantilla_id: number; numero: number; bloques: string; creado: string; persona: string | null }>(),
  ]);
  const modulos = c.get('user').modulos;
  return reply<'getPaneles'>(c, {
    plantillas: plantillas.results.map((p) => ({
      ...p,
      versiones: versiones.results
        .filter((v) => v.plantilla_id === p.id)
        .map(({ numero, bloques, creado, persona }) => ({ numero, creado, persona, bloques: piezasDe(bloques) })),
    })),
    bloques: [...NOMBRES],
    // Lo que puede ver cada perfil, para no poner en su panel algo que no le va a salir.
    perfiles: PERFILES.map((perfil) => ({
      perfil,
      ve: NOMBRES.filter((b) => laVe(b, permisosDe(perfil as Rol), modulos)),
    })),
  });
});

interface Plantilla {
  id: number;
  nombre: string;
  perfil: string;
  publicada: number | null;
  ultima: number;
}
async function plantilla(c: Context<AppEnv>): Promise<Plantilla> {
  const p = await c.env.DB.prepare(
    `SELECT p.id, p.nombre, p.perfil, p.publicada,
       (SELECT MAX(numero) FROM panel_plantilla_versiones v WHERE v.plantilla_id = p.id) AS ultima
     FROM panel_plantillas p WHERE p.id = ? AND p.organizacion_id = ?`,
  )
    .bind(param(c), orgDe(c.get('user')))
    .first<Plantilla>();
  return p ?? fail(404, 'Ese panel no existe');
}
const apunte = (c: Context<AppEnv>, nombre: string, detalle: string) =>
  auditar(c, { accion: 'organizacion.panel', objeto: 'panel_plantilla', detalle: `«${nombre}»: ${detalle}` });

paneles.post('/', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const b = await readOpBody<'postPaneles'>(c);
  const nombre = text(b.nombre, 'un nombre', 60);
  const perfil = perfilDe(b.perfil);
  const bloques = JSON.stringify(leerPiezas(b.bloques));
  const r = await db.batch<{ id: number }>([
    db
      .prepare(
        'INSERT INTO panel_plantillas (organizacion_id, nombre, perfil, creado_por) VALUES (?, ?, ?, ?) RETURNING id',
      )
      .bind(orgDe(u), nombre, perfil, u.id),
    db
      .prepare(
        `INSERT INTO panel_plantilla_versiones (plantilla_id, numero, bloques, creado_por)
         VALUES (last_insert_rowid(), 1, ?, ?)`,
      )
      .bind(bloques, u.id),
    apunte(c, nombre, 'creado'),
  ]);
  return reply<'postPaneles'>(c, { id: r[0]!.results[0]!.id }, 201);
});

/** Cada cambio es una versión nueva. Lo que ve la gente no cambia hasta que se publica. */
paneles.put('/:id', async (c) => {
  const db = c.env.DB;
  const p = await plantilla(c);
  const b = await readOpBody<'putPanelesById'>(c);
  const nombre = text(b.nombre, 'un nombre', 60);
  const perfil = perfilDe(b.perfil);
  if (perfil !== p.perfil && p.publicada !== null) fail(409, 'Deja de enseñarlo antes de cambiar para quién es');
  const bloques = JSON.stringify(leerPiezas(b.bloques));
  await db.batch([
    exigir(
      db,
      '(SELECT MAX(numero) FROM panel_plantilla_versiones WHERE plantilla_id = ?) = ?',
      p.id,
      b.version ?? p.ultima,
    ),
    db.prepare('UPDATE panel_plantillas SET nombre = ?, perfil = ? WHERE id = ?').bind(nombre, perfil, p.id),
    db
      .prepare('INSERT INTO panel_plantilla_versiones (plantilla_id, numero, bloques, creado_por) VALUES (?, ?, ?, ?)')
      .bind(p.id, p.ultima + 1, bloques, c.get('user').id),
    apunte(c, nombre, `versión ${p.ultima + 1}`),
  ]);
  return reply<'putPanelesById'>(c, { version: p.ultima + 1 });
});

/** Enseñar una versión a la gente, o dejar de enseñarlo (sin número). Solo se ve uno por perfil. */
paneles.post('/:id/publicar', async (c) => {
  const db = c.env.DB;
  const p = await plantilla(c);
  const version = optionalId((await readOpBody<'postPanelesByIdPublicar'>(c)).version, 'Versión');
  if (version !== null && version > p.ultima) fail(400, 'Esa versión no existe');
  await db.batch([
    ...(version === null
      ? []
      : [
          db
            .prepare(
              `UPDATE panel_plantillas SET publicada = NULL
               WHERE organizacion_id = ? AND perfil = ? AND publicada IS NOT NULL AND id <> ?`,
            )
            .bind(orgDe(c.get('user')), p.perfil, p.id),
        ]),
    db.prepare('UPDATE panel_plantillas SET publicada = ? WHERE id = ?').bind(version, p.id),
    apunte(c, p.nombre, version === null ? 'ya no se ve' : `se ve la versión ${version}`),
  ]);
  return reply<'postPanelesByIdPublicar'>(c, { ok: true });
});
