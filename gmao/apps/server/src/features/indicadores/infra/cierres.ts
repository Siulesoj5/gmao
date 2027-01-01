import { nowStamp } from '../../../shared/http.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { CATALOGO, cumple, limitesDe, mesAnterior, seguirAlerta } from '../domain/catalogo.ts';
import { medir, objetivosDe } from './medir.ts';
import { definicionesPropias } from './propios.ts';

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
  const definiciones = [...CATALOGO, ...(await definicionesPropias(db, org))];
  const [valores, objetivos, abiertas] = await Promise.all([
    medir(db, {
      ...{ desde, hasta, activo: null, organizacion: org, definiciones },
      maquinas: `a.organizacion_id = ${Math.trunc(org)}`,
    }),
    objetivosDe(db, org, hasta),
    db
      .prepare(
        'SELECT id, indicador, meses, avisada FROM indicador_alertas WHERE organizacion_id = ? AND hasta_mes IS NULL',
      )
      .bind(org)
      .all<{ id: number; indicador: string; meses: number; avisada: string | null }>(),
  ]);
  const filas = [...valores].map(([codigo, r]) => ({
    d: definiciones.find((d) => d.codigo === codigo)!,
    r,
    o: objetivos.get(codigo) ?? null,
  }));
  const nuevas: typeof filas = [];
  const alertas: D1PreparedStatement[] = [];
  // Volver a calcular un mes no mueve las alertas: cuentan los meses según se cerraron.
  for (const f of quien ? [] : filas) {
    const x = abiertas.results.find((y) => y.indicador === f.d.codigo);
    const r = seguirAlerta(
      // Si se le ha quitado el objetivo, ya no hay de qué avisar.
      f.o ? cumple(f.d.sentido, f.r.valor, f.o) : 'bien',
      x ? { meses: x.meses, avisada: x.avisada !== null } : null,
      f.o?.meses ?? 1,
    );
    if (r === 'igual') continue;
    if (r === 'cerrar')
      alertas.push(db.prepare('UPDATE indicador_alertas SET hasta_mes = ? WHERE id = ?').bind(mes, x!.id));
    else if (r === 'olvidar') alertas.push(db.prepare('DELETE FROM indicador_alertas WHERE id = ?').bind(x!.id));
    else {
      const avisada = r.avisar ? nowStamp() : (x?.avisada ?? null);
      alertas.push(
        x
          ? db.prepare('UPDATE indicador_alertas SET meses = ?, avisada = ? WHERE id = ?').bind(r.meses, avisada, x.id)
          : db
              .prepare(
                'INSERT INTO indicador_alertas (organizacion_id, indicador, desde_mes, avisada) VALUES (?, ?, ?, ?)',
              )
              .bind(org, f.d.codigo, mes, avisada),
      );
      // El aviso llega también a quien no ve los costes: esos no se nombran.
      if (r.avisar && f.d.permiso !== 'costes.ver') nuevas.push(f);
    }
  }
  await db.batch([
    // En una sola sentencia: con los propios pueden ser muchos.
    db
      .prepare(
        `INSERT INTO indicador_cierres
           (organizacion_id, mes, revision, indicador, version, valor, estado, componentes, meta, meta_hasta, motivo, usuario_id)
         SELECT ?1, ?2, ?3, value ->> 'indicador', value ->> 'version', value ->> 'valor', value ->> 'estado',
           value ->> 'componentes', value ->> 'meta', value ->> 'hasta', ?4, ?5 FROM json_each(?6)`,
      )
      .bind(
        ...[org, mes, revision, quien?.motivo ?? '', quien?.usuario ?? null],
        JSON.stringify(
          filas.map(({ d, r, o }) => ({
            ...{ indicador: d.codigo, version: d.version, valor: r.valor, estado: r.estado, meta: o?.meta ?? null },
            hasta: o?.hasta ?? null,
            componentes: JSON.stringify(r.componentes),
          })),
        ),
      ),
    ...alertas,
    ...(nuevas.length
      ? sentenciasNotificar(db, {
          ...{ para: 'ordenes.planificar', organizacion: org, tipo: 'indicador' },
          texto: `Indicadores de ${mes.slice(5)}/${mes.slice(0, 4)} lejos de su objetivo: ${nuevas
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
