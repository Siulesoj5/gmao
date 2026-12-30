import type { Notificacion } from '../../notificaciones/infra/notificar.ts';

/** Con cuántos días de antelación se avisa de que hay que cambiar un EPI. */
const DIAS_CAMBIO = 30;

/** Préstamos que no han vuelto, EPI que hay que cambiar y cosas que tiene quien ya no está. */
export async function avisosDeEntregas(db: D1Database, hoy: string): Promise<Notificacion[]> {
  const { results } = await db
    .prepare(
      `SELECT e.id, e.organizacion_id, e.persona_id, u.nombre AS persona, COALESCE(r.descripcion, i.nombre) AS que,
         e.vuelve, e.cambiar,
         u.activo = 1 AND EXISTS (SELECT 1 FROM relaciones z WHERE z.usuario_id = u.id
           AND z.organizacion_id = e.organizacion_id AND z.estado = 'activa'
           AND (z.hasta IS NULL OR z.hasta > datetime('now'))) AS sigue
       FROM material_entregas e JOIN usuarios u ON u.id = e.persona_id
       LEFT JOIN repuestos r ON r.id = e.repuesto_id LEFT JOIN instrumentos i ON i.id = e.instrumento_id
       WHERE e.quedan > 0 LIMIT 20000`,
    )
    .all<{
      id: number;
      organizacion_id: number;
      persona_id: number;
      persona: string;
      que: string;
      vuelve: string | null;
      cambiar: string | null;
      sigue: 0 | 1;
    }>();
  const pronto = new Date(Date.parse(hoy) + DIAS_CAMBIO * 86_400_000).toISOString().slice(0, 10);
  const ns: Notificacion[] = [];
  const idos = new Map<string, { n: number; x: (typeof results)[number] }>();
  for (const x of results) {
    const base = { organizacion: x.organizacion_id, tipo: 'material' as const };
    const almacen = { ...base, para: 'almacen.gestionar' as const, enlace: `/entregas/${x.persona_id}` };
    if (!x.sigue) {
      const k = `${x.organizacion_id}:${x.persona_id}`;
      idos.set(k, { n: (idos.get(k)?.n ?? 0) + 1, x });
      continue;
    }
    if (x.vuelve !== null && x.vuelve < hoy) {
      const clave = `prestamo:${x.id}:${x.vuelve}`;
      const texto = `«${x.que}» tenía que volver el ${x.vuelve}`;
      // Se lo prestaron a esa persona: no va a quien la sustituye.
      ns.push({ tipo: 'material', para: [x.persona_id], texto, clave, enlace: '/cuenta' });
      ns.push({ ...almacen, texto: `${x.persona}: ${texto}`, clave: `${clave}:almacen` });
    }
    if (x.cambiar !== null && x.cambiar <= pronto)
      ns.push({
        ...almacen,
        texto: `${x.persona}: «${x.que}» se tiene que cambiar ${x.cambiar < hoy ? 'desde el' : 'antes del'} ${x.cambiar}`,
        clave: `cambiar:${x.id}:${x.cambiar}`,
      });
  }
  for (const [k, { n, x }] of idos)
    ns.push({
      ...{ organizacion: x.organizacion_id, tipo: 'material', para: 'almacen.gestionar' },
      texto: `${x.persona} ya no está y tiene ${n} ${n === 1 ? 'cosa' : 'cosas'} sin devolver`,
      ...{ enlace: `/entregas/${x.persona_id}`, clave: `ido:${k}` },
    });
  return ns;
}
