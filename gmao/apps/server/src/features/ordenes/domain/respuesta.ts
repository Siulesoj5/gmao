/** Lo que se contesta a quien avisa (ADR 0088). Reglas sin base de datos. */
export const MOTIVOS_RECHAZO = [
  'no_es_averia',
  'falsa_alarma',
  'aclarado',
  'no_se_hace',
  'error',
  'otra_area',
] as const;

/** Días en los que «sigue mal» habla de la misma avería. Después, es una nueva. */
export const DIAS_PARA_COMPROBAR = 30;

/** Se pregunta si funciona de una avería terminada, o cerrada hace poco. */
export function sePuedeComprobar(o: { tipo: string; estado: string; fin: string | null }, ahora: string): boolean {
  if (o.tipo !== 'correctiva' || !o.fin) return false;
  if (o.estado === 'terminada') return true;
  const dias = (Date.parse(`${ahora.replace(' ', 'T')}Z`) - Date.parse(`${o.fin.replace(' ', 'T')}Z`)) / 86_400_000;
  return o.estado === 'cerrada' && dias <= DIAS_PARA_COMPROBAR;
}
