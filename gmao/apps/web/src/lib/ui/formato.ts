/** Formatos de números para la pantalla, en español. */

export const euros = (n: number | null | undefined): string =>
  n === null || n === undefined
    ? '—'
    : n.toLocaleString('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 });

/** Euros sin céntimos, para cifras grandes y presupuestos: «14.262 €». */
export const eurosRedondos = (n: number | null | undefined): string =>
  n === null || n === undefined
    ? '—'
    : n.toLocaleString('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });

export const numero = (n: number | null | undefined, decimales = 2): string =>
  n === null || n === undefined ? '—' : n.toLocaleString('es-ES', { maximumFractionDigits: decimales });

/** Una fecha AAAA-MM-DD (o el principio de un sello) como dd/mm/aaaa. */
export function fecha(s: string | null | undefined): string {
  if (!s) return '—';
  const [a, m, d] = s.slice(0, 10).split('-');
  return d && m && a ? `${d}/${m}/${a}` : s;
}

/** Descarga un texto como archivo. */
export function descargarTexto(nombre: string, texto: string, tipo: string): void {
  const url = URL.createObjectURL(new Blob([texto], { type: tipo }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Un texto que empieza por uno de estos signos lo toma Excel por una fórmula, y quien lo escribió decidiría qué se
 * ejecuta en el ordenador de quien abre la hoja (OWASP, «CSV Injection»). Con un apóstrofo delante se queda en texto. Los
 * números y los teléfonos no lo necesitan.
 */
export const sinFormula = (t: string): string => (/^[=+\-@\t\r]/.test(t) && !/^[+-]?[\d\s.,]+$/.test(t) ? `'${t}` : t);

/** Convierte filas en un CSV con punto y coma (lo que abre bien Excel en español) y lo descarga. */
export function descargarCsv(nombre: string, cabecera: string[], filas: (string | number | null | boolean)[][]): void {
  const celda = (v: string | number | null | boolean) => {
    if (v === null) return '';
    const t = typeof v === 'number' ? v.toLocaleString('es-ES', { useGrouping: false }) : sinFormula(String(v));
    return /[;"\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
  };
  const texto = [cabecera, ...filas].map((f) => f.map(celda).join(';')).join('\r\n');
  descargarTexto(nombre, '\ufeff' + texto, 'text/csv;charset=utf-8');
}

/** Descarga unos datos como un archivo JSON legible. */
export function descargarJson(nombre: string, datos: unknown): void {
  descargarTexto(nombre, JSON.stringify(datos, null, 2), 'application/json');
}

/** Un sello del servidor («2027-03-08 10:15:00», en UTC) en hora local, corto. */
export function fechaHora(s: string | null | undefined): string {
  if (!s) return '—';
  const d = new Date(`${s.replace(' ', 'T')}Z`);
  return Number.isNaN(d.getTime())
    ? s
    : d.toLocaleString('es-ES', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
}

/**
 * La fecha de hoy (o de `d`) en la hora de la persona, como AAAA-MM-DD. No vale `toISOString()`, que da la fecha en
 * UTC: en España, de medianoche a la 1 o las 2 de la madrugada todavía sería «ayer».
 */
export function fechaLocal(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Suma días a una fecha AAAA-MM-DD (sin que influya el cambio de hora). */
export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}
