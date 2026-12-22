import { fail } from '../../../shared/errors.ts';
import { flag, optionalId, optionalNumber, optionalText, text } from '../../../shared/http.ts';
import { camposPlan } from '../../preventivo/domain/vencimiento.ts';

/** Reglas de los modelos de máquina, sin base de datos. */

/** Los datos técnicos que lleva un modelo, con su nombre y su máximo razonable (todos opcionales). */
const DATOS_TECNICOS = {
  potencia_kw: ['Potencia', 10_000],
  tension_v: ['Tensión', 100_000],
  masa_kg: ['Masa', 1_000_000],
  velocidad_max_rpm: ['Velocidad máxima', 200_000],
  recorrido_x_mm: ['Recorrido X', 100_000],
  recorrido_y_mm: ['Recorrido Y', 100_000],
  recorrido_z_mm: ['Recorrido Z', 100_000],
  presion_bar: ['Presión', 5000],
  valor_reposicion: ['Valor de reposición', 100_000_000],
} as const satisfies Record<string, readonly [string, number]>;
type DatoTecnico = keyof typeof DATOS_TECNICOS;

export const COLUMNAS_MODELO = [
  'fabricante',
  'nombre',
  'clase_id',
  ...(Object.keys(DATOS_TECNICOS) as DatoTecnico[]),
  'notas',
  'activo',
] as const;

export function camposModelo(b: Record<string, unknown>) {
  const datos = Object.fromEntries(
    Object.entries(DATOS_TECNICOS).map(([k, [nombre, max]]) => [k, optionalNumber(b[k], nombre, 0, max)]),
  ) as Record<DatoTecnico, number | null>;
  return {
    fabricante: text(b.fabricante, 'el fabricante', 120),
    nombre: text(b.nombre, 'el modelo', 120),
    clase_id: optionalId(b.clase_id, 'Clase') ?? fail(400, 'Falta la clase de equipo'),
    ...datos,
    notas: optionalText(b.notas, 2000),
    activo: flag(b.activo, true),
  };
}

/** Los repuestos del modelo, sin repetir. `undefined` si no llegan: entonces no se tocan. */
export function repuestosModelo(v: unknown): { repuesto_id: number; cantidad: number }[] | undefined {
  if (v === undefined) return undefined;
  if (!Array.isArray(v) || v.length > 200) fail(400, 'Lista de repuestos no válida');
  const porId = new Map<number, number>();
  for (const l of v as Record<string, unknown>[]) {
    const id = optionalId(l?.repuesto_id, 'Repuesto') ?? fail(400, 'Falta el repuesto');
    if (porId.has(id)) fail(400, 'Hay un repuesto repetido');
    porId.set(id, optionalNumber(l.cantidad, 'Cantidad', 0.001, 100_000) ?? 1);
  }
  return [...porId].map(([repuesto_id, cantidad]) => ({ repuesto_id, cantidad }));
}

/** Los planes del modelo, con las mismas reglas que un plan. El título no se repite: con él se sabe cuál ya está. */
export function planesModelo(v: unknown) {
  if (v === undefined) return undefined;
  if (!Array.isArray(v) || v.length > 50) fail(400, 'Lista de planes no válida');
  const vistos = new Set<string>();
  return (v as Record<string, unknown>[]).map((p) => {
    const { titulo, instrucciones, frecuencia_tipo, frecuencia_valor } = camposPlan({ ...p });
    const clave = titulo.toLowerCase();
    if (vistos.has(clave)) fail(400, `El plan «${titulo}» está repetido`);
    vistos.add(clave);
    return {
      titulo,
      instrucciones,
      frecuencia_tipo,
      frecuencia_valor,
      especialidad: p.especialidad,
      gama_id: optionalId(p.gama_id, 'Gama'),
    };
  });
}
