import type { Notificacion } from '../../notificaciones/infra/notificar.ts';
import { AVISAR, avisoQueToca } from '../domain/papeles.ts';
import { LO_QUE_VALE } from './consultas.ts';

const mas = (hoy: string, n: number) => new Date(Date.parse(hoy) + n * 86_400_000).toISOString().slice(0, 10);

/** Lo que caduca pronto, a la persona y a quien lleva a las personas: a 90, 60, 30 y 7 días, y al caducar. */
export async function avisosDeHabilitaciones(db: D1Database, hoy: string): Promise<Notificacion[]> {
  const { results } = await db
    .prepare(
      `SELECT v.usuario_id, v.tipo, v.caduca, t.nombre, p.nombre AS persona, p.organizacion_id
       FROM ${LO_QUE_VALE} v JOIN usuarios p ON p.id = v.usuario_id AND p.activo = 1
       JOIN tipos_habilitacion t ON t.codigo = v.tipo WHERE v.caduca BETWEEN ? AND ? LIMIT 5000`,
    )
    // Lo que caducó hace más de un mes ya se avisó o es de antes: está en el panel.
    .bind(mas(hoy, -30), mas(hoy, Math.max(...AVISAR)))
    .all<{
      usuario_id: number;
      tipo: string;
      caduca: string;
      nombre: string;
      persona: string;
      organizacion_id: number;
    }>();
  return results.flatMap((x) => {
    const clave = `habilitacion:${x.usuario_id}:${x.tipo}:${x.caduca}:${avisoQueToca(x.caduca, hoy)}`;
    const cuando = `${x.caduca < hoy ? 'caducó' : 'caduca'} el ${x.caduca}`;
    return [
      {
        ...{ para: [x.usuario_id], tipo: 'plan' as const, enlace: '/cuenta', clave },
        texto: `Tu «${x.nombre}» ${cuando}`,
      },
      {
        ...{ para: 'usuarios.gestionar' as const, organizacion: x.organizacion_id, tipo: 'plan' as const },
        ...{ salvo: x.usuario_id, enlace: `/usuarios/${x.usuario_id}`, clave },
        texto: `${x.persona}: «${x.nombre}» ${cuando}`,
      },
    ];
  });
}
