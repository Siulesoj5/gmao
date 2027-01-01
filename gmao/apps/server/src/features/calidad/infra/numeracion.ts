import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { codigoMaestro, flag, nowStamp, oneOf } from '../../../shared/http.ts';
import { comienzo, type Patron } from '../../documentos/domain/codigos.ts';

/** Cómo numera la organización sus no conformidades, auditorías y controles. Se monta en /api/numeracion-calidad. */
export const numeracionCalidad = new Hono<AppEnv>();
numeracionCalidad.use('*', conPermiso('ordenes.ver_todas'));

const CLASES = ['no_conformidad', 'auditoria', 'control'] as const;
type Clase = (typeof CLASES)[number];
/** Sin decir nada: 1, 2, 3… */
const CORRIENTE: Patron = { prefijo: '', con_anio: false, cifras: 1 };

numeracionCalidad.get('/', async (c) => {
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const [puestas, series] = await Promise.all([
    db
      .prepare('SELECT clase, prefijo, con_anio, cifras FROM numeraciones WHERE organizacion_id = ?')
      .bind(org)
      .all<{ clase: Clase; prefijo: string; con_anio: number; cifras: number }>(),
    db
      .prepare('SELECT clase, serie, ultimo FROM numeracion_series WHERE organizacion_id = ?')
      .bind(org)
      .all<{ clase: Clase; serie: string; ultimo: number }>(),
  ]);
  return reply<'getNumeracionCalidad'>(
    c,
    CLASES.map((clase) => {
      const x = puestas.results.find((p) => p.clase === clase);
      const p = x ? { prefijo: x.prefijo, con_anio: x.con_anio === 1, cifras: x.cifras } : CORRIENTE;
      const serie = comienzo(p, nowStamp().slice(0, 4));
      const ultimo = series.results.find((s) => s.clase === clase && s.serie === serie)?.ultimo ?? 0;
      return { clase, ...p, siguiente: `${serie}${String(ultimo + 1).padStart(p.cifras, '0')}` };
    }),
  );
});

numeracionCalidad.put('/', async (c) => {
  requirePermiso(c, 'maestros.gestionar');
  const db = c.env.DB;
  const b = await readOpBody<'putNumeracionCalidad'>(c);
  const clase = oneOf(b.clase, CLASES, 'Qué se numera');
  const prefijo = b.prefijo ? codigoMaestro(b.prefijo, 10) : '';
  // Con un número pegado a otro, dos series distintas podrían dar lo mismo.
  if (/\d$/.test(prefijo)) fail(400, 'El principio no puede acabar en un número: añádele un guion');
  const cifras = b.cifras ?? 3;
  if (!Number.isInteger(cifras) || cifras < 1 || cifras > 5) fail(400, 'El número lleva entre 1 y 5 cifras');
  const con_anio = flag(b.con_anio, false);
  await db.batch([
    db
      .prepare(
        `INSERT INTO numeraciones (organizacion_id, clase, prefijo, con_anio, cifras) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (organizacion_id, clase) DO UPDATE
           SET prefijo = excluded.prefijo, con_anio = excluded.con_anio, cifras = excluded.cifras`,
      )
      .bind(orgDe(c.get('user')), clase, prefijo, con_anio, cifras),
    auditar(c, {
      ...{ accion: 'calidad.numeracion', modulo: 'mejora', objeto: `numeracion:${clase}` },
      detalle: `desde ahora, como ${comienzo({ prefijo, con_anio: con_anio === 1, cifras }, nowStamp().slice(0, 4))}${'1'.padStart(cifras, '0')}`,
    }),
  ]);
  return reply<'putNumeracionCalidad'>(c, { ok: true });
});
