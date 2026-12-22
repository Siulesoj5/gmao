import type { Esquema, Respuesta } from '#lib/api/client.ts';
import { normalizar } from '#lib/ui/texto.ts';

export type Modelo = Respuesta<'/api/modelos'>[number];
export type DatoTecnico = Exclude<
  keyof Esquema<'ModeloEntrada'>,
  'fabricante' | 'nombre' | 'clase_id' | 'notas' | 'activo' | 'repuestos' | 'planes'
>;

/** Los datos técnicos de un modelo, con su unidad, en el orden en que se enseñan. */
export const TECNICOS: readonly { clave: DatoTecnico; nombre: string; unidad: string }[] = [
  { clave: 'potencia_kw', nombre: 'Potencia', unidad: 'kW' },
  { clave: 'tension_v', nombre: 'Tensión', unidad: 'V' },
  { clave: 'velocidad_max_rpm', nombre: 'Velocidad máxima', unidad: 'rpm' },
  { clave: 'recorrido_x_mm', nombre: 'Recorrido X', unidad: 'mm' },
  { clave: 'recorrido_y_mm', nombre: 'Recorrido Y', unidad: 'mm' },
  { clave: 'recorrido_z_mm', nombre: 'Recorrido Z', unidad: 'mm' },
  { clave: 'presion_bar', nombre: 'Presión', unidad: 'bar' },
  { clave: 'masa_kg', nombre: 'Masa', unidad: 'kg' },
  { clave: 'valor_reposicion', nombre: 'Valor de reposición', unidad: '€' },
];

export interface EscritoAMano {
  fabricante: string;
  nombre: string;
  /** La clase, si todas las máquinas que lo tienen son de la misma. */
  clase_id: number | null;
  maquinas: number;
}

/** Los modelos que las máquinas llevan escritos a mano y todavía no están en la tabla, sin repetir. */
export function escritosAMano(
  maquinas: readonly { modelo_id: number | null; fabricante: string; modelo: string; clase_id: number | null }[],
): EscritoAMano[] {
  const por = new Map<string, EscritoAMano>();
  for (const m of maquinas) {
    if (m.modelo_id !== null || !m.modelo.trim() || !m.fabricante.trim()) continue;
    const clave = `${normalizar(m.fabricante)}|${normalizar(m.modelo)}`;
    const x = por.get(clave);
    if (!x)
      por.set(clave, {
        fabricante: m.fabricante.trim(),
        nombre: m.modelo.trim(),
        clase_id: m.clase_id,
        maquinas: 1,
      });
    else {
      x.maquinas++;
      if (x.clase_id !== m.clase_id) x.clase_id = null;
    }
  }
  return [...por.values()].sort((a, b) =>
    `${a.fabricante} ${a.nombre}`.localeCompare(`${b.fabricante} ${b.nombre}`, 'es'),
  );
}
