import { normalizar } from '../../maestros/domain/normalizar.ts';
import { numeroCelda } from '../../importar/domain/filas.ts';

/** Las medidas que vienen de una hoja o de otro programa: qué fila vale, cuál ya estaba y cuál está mal. */
export interface PuntoDeHoja {
  id: number;
  maquina: string;
  nombre: string;
}
export interface MedidaDeHoja {
  punto_id: number;
  fecha: string;
  valor: number;
  origen_id: string | null;
  comentario: string;
}

const celda = (v: unknown): string => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');

/** «2027-01-31» o «31/01/2027», con o sin hora detrás. */
export function diaDeCelda(v: unknown): string | null {
  const s = celda(v);
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/.exec(s);
  const es = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?: .*)?$/.exec(s);
  const [a, m, d] = iso ? [iso[1], iso[2], iso[3]] : es ? [es[3], es[2], es[1]] : [];
  if (!a || !m || !d) return null;
  const dia = `${a}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  const f = new Date(`${dia}T00:00:00Z`);
  return !Number.isNaN(f.getTime()) && f.toISOString().startsWith(dia) ? dia : null;
}

export function leerMedidas(filas: readonly Record<string, unknown>[], puntos: readonly PuntoDeHoja[], hoy: string) {
  const buenas: (MedidaDeHoja & { fila: number })[] = [];
  const errores: { fila: number; error: string }[] = [];
  let vacias = 0;
  const clave = (maquina: string, punto: string) => `${maquina.toUpperCase()}|${normalizar(punto)}`;
  const porNombre = new Map<string, PuntoDeHoja[]>();
  for (const p of puntos) {
    const k = clave(p.maquina, p.nombre);
    porNombre.set(k, [...(porNombre.get(k) ?? []), p]);
  }
  for (const [i, f] of filas.entries()) {
    const fila = i + 2;
    // Una fila de la plantilla que nadie ha rellenado.
    if (celda(f.valor) === '') {
      vacias++;
      continue;
    }
    const mal = (error: string) => errores.push({ fila, error });
    const [maquina, punto] = [celda(f.maquina), celda(f.punto)];
    const cuales = porNombre.get(clave(maquina, punto)) ?? [];
    const valor = Number(numeroCelda(f.valor));
    const fecha = diaDeCelda(f.fecha);
    const origen = celda(f.identificador);
    if (!maquina || !punto) mal('Falta la máquina o el punto de medida');
    else if (!cuales.length) mal(`${maquina} no tiene ningún punto de medida en uso que se llame «${punto}»`);
    else if (cuales.length > 1) mal(`${maquina} tiene varios puntos que se llaman «${punto}»`);
    else if (!Number.isFinite(valor) || Math.abs(valor) > 1e9) mal('El valor no es un número');
    else if (!fecha) mal('La fecha no se entiende: escríbela como 31/01/2027');
    else if (fecha > hoy) mal('La fecha no puede ser futura');
    else if (origen.length > 100) mal('El identificador es demasiado largo');
    else
      buenas.push({
        ...{ fila, punto_id: cuales[0]!.id, fecha, valor, origen_id: origen || null },
        comentario: celda(f.comentario).slice(0, 300),
      });
  }
  return { buenas, errores, vacias };
}

/** Por su identificador; si no trae, la misma medida el mismo día en el mismo punto. */
export const huella = (m: Omit<MedidaDeHoja, 'comentario'>): string =>
  m.origen_id === null ? `${m.punto_id}|${m.fecha}|${m.valor}` : `${m.punto_id}#${m.origen_id}`;
