/** Lo que no se sabe de una máquina y hace que sus cifras no valgan o valgan menos. */
export function falta(m: { horas: number; averias: number; con_parada: number }): string {
  const sin = m.averias - m.con_parada;
  return [
    m.horas ? '' : 'Faltan las horas de uso',
    sin ? `Falta cuánto paró en ${sin === 1 ? 'una avería' : `${String(sin)} averías`}` : '',
  ]
    .filter(Boolean)
    .join('. ');
}
