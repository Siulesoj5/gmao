import type { Respuesta } from '#lib/api/client.ts';
import { fecha } from '#lib/ui/formato.ts';

export type FichaEquivalente = Respuesta<'/api/almacen/repuestos/{id}/equivalentes'>['equivalentes'][number];

/** Cómo está: qué se puede hacer con él hoy. */
export function situacion(e: FichaEquivalente): { tono: 'bien' | 'aviso' | 'gris'; texto: string } {
  if (e.estado === 'propuesta') return { tono: 'aviso', texto: 'Por decidir' };
  if (e.estado === 'rechazada') return { tono: 'gris', texto: 'Rechazado' };
  if (e.estado === 'revocada') return { tono: 'gris', texto: 'Ya no vale' };
  if (e.vale) return { tono: 'bien', texto: 'Vale' };
  return { tono: 'gris', texto: e.hasta ? `Valía hasta el ${fecha(e.hasta)}` : 'De baja' };
}

/** En qué sentido sirve, dónde y hasta cuándo, en una frase. */
export function alcance(e: FichaEquivalente): string {
  const donde = e.maquinas.length
    ? `Solo en ${e.maquinas.map((m) => m.codigo).join(', ')}${e.otras_maquinas ? ' y otras que no ves' : ''}`
    : e.otras_maquinas
      ? 'Solo en máquinas que no ves'
      : '';
  return [
    {
      ambos: '',
      sirve: 'Vale en lugar de este, pero no al revés',
      al_reves: 'Este vale en su lugar, pero no al revés',
    }[e.sentido],
    donde,
    e.hasta && e.vale ? `Hasta el ${fecha(e.hasta)}` : '',
  ]
    .filter(Boolean)
    .join('. ');
}
