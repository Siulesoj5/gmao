// Calendario del taller: días lectivos, días de trabajo del personal de mantenimiento, franjas de uso y la hora
// oficial de España peninsular. Las horas se manejan como «hora local» guardada en un Date con los campos UTC
// (así no influye la zona del ordenador que ejecuta el script) y se pasan a UTC solo al escribir la base de datos,
// igual que hace la aplicación (datetime('now') de SQLite es UTC).

export const HORA = 3600_000;
export const DIA = 24 * HORA;

/** Fecha local a partir de año, mes (1-12), día, hora y minutos. */
export const local = (a, m, d, h = 0, min = 0) => new Date(Date.UTC(a, m - 1, d, h, min));
export const ymd = (t) => t.toISOString().slice(0, 10);
export const inicioDia = (t) => local(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
export const masDias = (t, n) => new Date(t.getTime() + n * DIA);
export const masHoras = (t, h) => new Date(t.getTime() + h * HORA);
const finDeSemana = (t) => t.getUTCDay() === 0 || t.getUTCDay() === 6;

/** Domingo de Pascua (algoritmo anónimo gregoriano, «de Meeus/Jones/Butcher»). */
export function pascua(a) {
  const b = a % 19;
  const c = Math.floor(a / 100);
  const d = a % 100;
  const e = Math.floor(c / 4);
  const f = c % 4;
  const g = Math.floor((c + 8) / 25);
  const h = Math.floor((c - g + 1) / 3);
  const i = (19 * b + c - e - h + 15) % 30;
  const k = Math.floor(d / 4);
  const l = d % 4;
  const m = (32 + 2 * f + 2 * k - i - l) % 7;
  const n = Math.floor((b + 11 * i + 22 * m) / 451);
  const mes = Math.floor((i + m - 7 * n + 114) / 31);
  const dia = ((i + m - 7 * n + 114) % 31) + 1;
  return local(a, mes, dia);
}

/** Último domingo de un mes. */
function ultimoDomingo(a, mes) {
  const t = local(a, mes + 1, 1);
  t.setUTCDate(0);
  t.setUTCDate(t.getUTCDate() - t.getUTCDay());
  return t;
}

/**
 * Diferencia con UTC en horas de la hora peninsular española: +1 (CET) en invierno y +2 (CEST) desde las 2:00 del
 * último domingo de marzo hasta las 3:00 del último domingo de octubre (Directiva 2000/84/CE).
 */
export function desfaseMadrid(t) {
  const a = t.getUTCFullYear();
  const desde = masHoras(ultimoDomingo(a, 3), 2);
  const hasta = masHoras(ultimoDomingo(a, 10), 3);
  return t >= desde && t < hasta ? 2 : 1;
}

/** Hora local → texto UTC «AAAA-MM-DD HH:MM:SS», el formato de las fechas de la aplicación. */
export const sello = (t) =>
  new Date(t.getTime() - desfaseMadrid(t) * HORA).toISOString().replace('T', ' ').slice(0, 19);

/** Fiestas nacionales (y Viernes Santo), las mismas en todas las comunidades. */
export function festivo(t) {
  const md = ymd(t).slice(5);
  if (['01-01', '01-06', '05-01', '08-15', '10-12', '11-01', '12-06', '12-08', '12-25'].includes(md)) return true;
  const p = pascua(t.getUTCFullYear());
  return ymd(t) === ymd(masDias(p, -2));
}

/** Curso escolar al que pertenece un día: 2023 para el curso 2023-2024 (de septiembre a agosto). */
export const cursoDe = (t) => (t.getUTCMonth() >= 8 ? t.getUTCFullYear() : t.getUTCFullYear() - 1);

/**
 * Día lectivo de un ciclo de FP: de lunes a viernes, del 15 de septiembre al 20 de junio, sin fiestas nacionales,
 * sin Navidad (23 de diciembre a 7 de enero) y sin Semana Santa (del Domingo de Ramos al Lunes de Pascua).
 * Sale entre 176 y 182 días por curso, por encima del mínimo de 175 de la LOE (disposición adicional quinta).
 */
export function lectivo(t) {
  if (finDeSemana(t) || festivo(t)) return false;
  const md = ymd(t).slice(5);
  if (md > '06-20' && md < '09-15') return false;
  if (md >= '12-23' || md <= '01-07') return false;
  const p = pascua(t.getUTCFullYear());
  return !(t >= masDias(p, -7) && t <= masDias(p, 1));
}

/**
 * Día de trabajo del personal de mantenimiento: de lunes a viernes, salvo fiestas, agosto, del 24 de diciembre al
 * 6 de enero y de Jueves Santo a Lunes de Pascua.
 */
export function laborable(t) {
  if (finDeSemana(t) || festivo(t)) return false;
  const md = ymd(t).slice(5);
  if (md.startsWith('08-')) return false;
  if (md >= '12-24' || md <= '01-06') return false;
  const p = pascua(t.getUTCFullYear());
  return !(t >= masDias(p, -3) && t <= masDias(p, 1));
}

/** Jornada del personal de mantenimiento: de 8:00 a 15:00. */
export const JORNADA = { desde: 8, hasta: 15 };

/** Primer instante de trabajo a partir de t (t mismo si ya cae dentro de la jornada). */
export function siguienteHoraDeTrabajo(t) {
  let d = inicioDia(t);
  for (;;) {
    if (laborable(d)) {
      const ini = masHoras(d, JORNADA.desde);
      const fin = masHoras(d, JORNADA.hasta);
      if (t < ini) return ini;
      if (t < fin) return t;
    }
    d = masDias(d, 1);
  }
}

/** Avanza `horas` de trabajo desde t, saltando noches, fines de semana y vacaciones. */
export function sumarHorasDeTrabajo(t, horas) {
  let ahora = siguienteHoraDeTrabajo(t);
  let quedan = horas * HORA;
  for (;;) {
    const fin = masHoras(inicioDia(ahora), JORNADA.hasta);
    const hueco = fin.getTime() - ahora.getTime();
    if (quedan <= hueco) return new Date(ahora.getTime() + quedan);
    quedan -= hueco;
    ahora = siguienteHoraDeTrabajo(fin);
  }
}

/**
 * Horas de una franja horaria (por ejemplo, la de uso de una máquina) que caen dentro de [desde, hasta], contando
 * solo los días lectivos. `franjas`: lista de [hora de inicio, hora de fin], en horas decimales.
 */
export function horasEnFranjas(desde, hasta, franjas) {
  let total = 0;
  for (let d = inicioDia(desde); d < hasta; d = masDias(d, 1)) {
    if (!lectivo(d)) continue;
    for (const [a, b] of franjas) {
      const ini = Math.max(masHoras(d, a).getTime(), desde.getTime());
      const fin = Math.min(masHoras(d, b).getTime(), hasta.getTime());
      if (fin > ini) total += (fin - ini) / HORA;
    }
  }
  return total;
}
