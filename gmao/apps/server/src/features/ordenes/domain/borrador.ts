import { fail } from '../../../shared/errors.ts';

/**
 * Lo que se llevaba escrito de un aviso, tal como está en el formulario. No se comprueba si está completo (por eso es un
 * borrador), solo que cada cosa sea de su clase y no pase de su tamaño. Lo demás se comprueba al enviarlo.
 */
const TEXTOS = {
  titulo: 160,
  descripcion: 4000,
  detectada: 10,
  estado: 20,
  tipo: 20,
  alarma: 200,
  modalidad: 20,
  especialidad: 40,
  fecha_programada: 10,
  permiso: 40,
  canal: 20,
  quien: 120,
} as const;
const NUMEROS = ['prioridad', 'asignado_id', 'gama_id', 'horas_estimadas', 'avisado_por'] as const;
const LISTAS = { sintomas: 'string', impacto: 'string', otras: 'number' } as const;
const MAX_LISTA = 10;

export interface Borrador {
  activo_id: number | null;
  datos: Record<string, string | number | boolean | (string | number)[]>;
}

export function leerBorrador(b: Record<string, unknown>): Borrador {
  const datos: Borrador['datos'] = {};
  for (const [k, max] of Object.entries(TEXTOS)) {
    const v = b[k];
    if (typeof v === 'string' && v.trim()) datos[k] = v.slice(0, max);
  }
  for (const k of NUMEROS) {
    const v = b[k];
    if (typeof v === 'number' && Number.isFinite(v)) datos[k] = v;
  }
  for (const [k, tipo] of Object.entries(LISTAS)) {
    const v = b[k];
    if (Array.isArray(v) && v.length)
      datos[k] = (v as unknown[])
        .filter((x): x is string | number => typeof x === tipo && String(x).length <= 40)
        .slice(0, MAX_LISTA);
  }
  if (b.riesgo === true) datos.riesgo = true;
  const activo_id = Number.isInteger(b.activo_id) && Number(b.activo_id) > 0 ? Number(b.activo_id) : null;
  if (!activo_id && !datos.titulo && !datos.descripcion && !datos.sintomas)
    fail(400, 'Todavía no hay nada que guardar: pon la máquina o qué pasa');
  return { activo_id, datos };
}
