/**
 * Estado de las copias de seguridad (ADR 0061), a partir de lo que informa el programa de copias. Reglas sin base de
 * datos.
 */
export interface Apunte {
  operacion: 'crear' | 'comprobar' | 'restaurar';
  resultado: 'bien' | 'mal';
  detalle: string;
  creado: string;
}

/** Horas sin una copia buena a partir de las que se avisa, si la organización no dice otra cosa. */
export const HORAS_POR_DEFECTO = 26;

const horasEntre = (desde: string, ahora: Date) =>
  Math.floor((ahora.getTime() - Date.parse(`${desde.replace(' ', 'T')}Z`)) / 3_600_000);

/**
 * Lo que hay que avisar, o null si todo va bien. Si nunca se ha informado de ninguna copia, no se avisa: el aviso es
 * para quien ya ha puesto el programa de copias a informar.
 */
export function alertaCopias(apuntes: readonly Apunte[], ahora: Date, maxHoras = HORAS_POR_DEFECTO): string | null {
  const creaciones = apuntes.filter((a) => a.operacion === 'crear').sort((a, b) => b.creado.localeCompare(a.creado));
  if (!apuntes.length) return null;
  const ultima = creaciones[0];
  if (ultima?.resultado === 'mal') return `La última copia falló${ultima.detalle ? `: ${ultima.detalle}` : ''}`;
  const buena = creaciones.find((a) => a.resultado === 'bien');
  if (!buena) return 'No consta ninguna copia buena';
  const horas = horasEntre(buena.creado, ahora);
  if (horas > maxHoras) return `No hay una copia buena desde hace ${horas} horas`;
  const comprobacion = apuntes
    .filter((a) => a.operacion !== 'crear')
    .sort((a, b) => b.creado.localeCompare(a.creado))[0];
  if (comprobacion?.resultado === 'mal')
    return `La última ${comprobacion.operacion === 'restaurar' ? 'restauración' : 'comprobación'} falló${comprobacion.detalle ? `: ${comprobacion.detalle}` : ''}`;
  return null;
}
