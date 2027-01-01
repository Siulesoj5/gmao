import type { Respuesta } from '#lib/api/client.ts';
import { euros, numero } from '#lib/ui/formato.ts';

export type Cifras = Respuesta<'/api/externalizacion/cifras'>['resultado'];
type Grupo = Cifras['suyo'];

export const DECISIONES = {
  seguir: 'Seguir igual',
  cambiar: 'Seguir, con cambios',
  otro: 'Buscar otro proveedor',
  dentro: 'Hacerlo nosotros',
} as const;
export const ESTADOS_REVISION = {
  propuesta: { nombre: 'Por aprobar', tono: 'aviso' },
  aprobada: { nombre: 'Aprobada', tono: 'bien' },
  descartada: { nombre: 'Descartada', tono: 'gris' },
} as const;

const pct = (n: number) => `${numero(n, 1)} %`;
/** Lo que se compara. Lo que no tiene datos lo dice; no se enseña como cero. */
export const FILAS: { nombre: string; dato: (g: Grupo) => number | null; escribir: (n: number) => string }[] = [
  { nombre: 'Trabajos', dato: (g) => g.trabajos, escribir: (n) => String(n) },
  { nombre: 'Lo que cuesta cada uno', dato: (g) => g.coste_medio, escribir: euros },
  { nombre: 'Horas de parada en cada uno', dato: (g) => g.parada_media, escribir: (n) => `${numero(n, 1)} h` },
  { nombre: 'Averías que vuelven en 30 días', dato: (g) => g.repite_pct, escribir: pct },
  { nombre: 'Llega y resuelve en el plazo', dato: (g) => g.plazos_pct, escribir: pct },
];
