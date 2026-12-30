import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { CATALOGO, cumple, definicion, limitesDe, mesAnterior } from '../domain/catalogo.ts';
import { medir, objetivosDe } from './medir.ts';

/** El día en que se cierra el mes anterior: deja unos días para apuntar lo que llega tarde. */
export const DIA_DE_CIERRE = 5;

/** Guarda lo que vale cada indicador en un mes. No cambia lo ya guardado: añade una revisión. */
export async function cerrarMes(
  db: D1Database,
  org: number,
  mes: string,
  revision: number,
  quien: { usuario: number; motivo: string } | null = null,
): Promise<void> {
  const { desde, hasta } = limitesDe(mes);
  const [valores, objetivos] = await Promise.all([
    medir(db, {
      ...{ desde, hasta, activo: null, organizacion: org, definiciones: CATALOGO },
      maquinas: `a.organizacion_id = ${Math.trunc(org)}`,
    }),
    objetivosDe(db, org, hasta),
  ]);
  const filas = [...valores].map(([codigo, r]) => ({ d: definicion(codigo)!, r, o: objetivos.get(codigo) ?? null }));
  // El aviso llega también a quien no ve los costes: esos no se nombran.
  const mal = filas.filter((f) => f.d.permiso !== 'costes.ver' && cumple(f.d.sentido, f.r.valor, f.o) === 'mal');
  await db.batch([
    ...filas.map(({ d, r, o }) =>
      db
        .prepare(
          `INSERT INTO indicador_cierres
             (organizacion_id, mes, revision, indicador, version, valor, estado, componentes, meta, motivo, usuario_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          ...[org, mes, revision, d.codigo, d.version, r.valor, r.estado, JSON.stringify(r.componentes)],
          ...[o?.meta ?? null, quien?.motivo ?? '', quien?.usuario ?? null],
        ),
    ),
    ...(mal.length && !quien
      ? sentenciasNotificar(db, {
          ...{ para: 'ordenes.planificar', organizacion: org, tipo: 'indicador' },
          texto: `Indicadores de ${mes.slice(5)}/${mes.slice(0, 4)} lejos de su objetivo: ${mal
            .map((f) => f.d.nombre.toLowerCase())
            .join(', ')}`,
          ...{ enlace: `/indicadores/cierres?mes=${mes}`, clave: `indicadores:${org}:${mes}` },
        })
      : []),
  ]);
}

/** Tarea programada: cierra el mes anterior de las organizaciones que faltan, unas pocas cada vez. */
export async function cerrarMeses(db: D1Database, hoy: string): Promise<number> {
  if (Number(hoy.slice(8)) < DIA_DE_CIERRE) return 0;
  const mes = mesAnterior(hoy);
  const { results } = await db
    .prepare(
      `SELECT o.id FROM organizaciones o
       WHERE EXISTS (SELECT 1 FROM activos a WHERE a.organizacion_id = o.id)
         AND NOT EXISTS (SELECT 1 FROM indicador_cierres x WHERE x.organizacion_id = o.id AND x.mes = ?)
       ORDER BY o.id LIMIT 2`,
    )
    .bind(mes)
    .all<{ id: number }>();
  for (const o of results) await cerrarMes(db, o.id, mes, 1);
  return results.length;
}
