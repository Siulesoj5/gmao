/** Qué ha cambiado en un plan, dicho para una persona. */

const NOMBRES: Record<string, string> = {
  titulo: 'Título',
  instrucciones: 'Instrucciones',
  especialidad: 'Especialidad',
  gama_id: 'Gama',
  tipo_inspeccion: 'Inspección obligatoria',
  proveedor_id: 'Proveedor',
  coste_servicio: 'Lo que cobra el proveedor',
  frecuencia: 'Cada cuánto',
  ultima_fecha: 'Última vez',
  ultimas_horas: 'Horas de la última vez',
  cada_horas: 'También cada tantas horas',
  fija: 'Fecha fija',
  antelacion_dias: 'Días de antelación',
  margen_dias: 'Días de margen',
  posicion_id: 'Si se queda en el puesto',
  emision: 'Cómo salen sus órdenes',
  origen: 'De dónde sale',
  evita: 'Qué evita',
};
/** Estos se dicen sin sus valores: son textos largos o números internos. */
const SIN_VALOR = new Set(['instrucciones', 'gama_id', 'proveedor_id', 'coste_servicio', 'posicion_id']);

type Plan = Record<string, unknown>;
const UNIDADES: Record<string, string> = { dias: 'días', horas: 'horas de uso' };
const conFrecuencia = (p: Plan): Plan => {
  const tipo = String(p.frecuencia_tipo);
  return { ...p, frecuencia: `${p.frecuencia_valor} ${UNIDADES[tipo] ?? tipo}` };
};
const EMISION: Record<string, string> = { automatica: 'se mandan solas', propuesta: 'se proponen' };
const dicho = (v: unknown, clave: string): string =>
  clave === 'emision'
    ? (EMISION[String(v)] ?? 'como diga la organización')
    : clave === 'fija'
      ? v
        ? 'sí'
        : 'no'
      : v === null || v === '' || v === undefined
        ? 'nada'
        : String(v);

export function cambiosDe(antes: Plan, despues: Plan): string {
  const [a, d] = [conFrecuencia(antes), conFrecuencia(despues)];
  return Object.entries(NOMBRES)
    .filter(([k]) => (a[k] ?? null) !== (d[k] ?? null))
    .map(([k, nombre]) => (SIN_VALOR.has(k) ? nombre : `${nombre}: de ${dicho(a[k], k)} a ${dicho(d[k], k)}`))
    .join('. ');
}
