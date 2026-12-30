import type { Respuesta } from '#lib/api/client.ts';

export type Sistema = Respuesta<'/api/sistema-calidad'>;
export type Proceso = Sistema['procesos'][number];
export type Requisito = Respuesta<'/api/sistema-calidad/requisitos'>[number];
export type Riesgo = Respuesta<'/api/sistema-calidad/riesgos'>[number];
export type FichaRiesgo = Respuesta<'/api/sistema-calidad/riesgos/{id}'>;

export const TIPOS_PROCESO: Record<Proceso['tipo'], { nombre: string; que: string }> = {
  direccion: { nombre: 'De dirección', que: 'Deciden hacia dónde se va y reparten los medios.' },
  principal: { nombre: 'Principales', que: 'Hacen lo que recibe el cliente.' },
  apoyo: { nombre: 'De apoyo', que: 'Hacen falta para que los demás funcionen.' },
};
export const ORIGENES: Record<Requisito['origen'], string> = {
  cliente: 'Un cliente',
  fabricante: 'Un fabricante',
  organizacion: 'La propia organización',
  norma: 'Una norma o una ley',
};
export const NIVELES: Record<Riesgo['nivel'], { nombre: string; tono: string; bueno: string }> = {
  bajo: { nombre: 'Bajo', tono: 'bien', bueno: 'gris' },
  medio: { nombre: 'Medio', tono: 'aviso', bueno: '' },
  alto: { nombre: 'Alto', tono: 'alerta', bueno: 'bien' },
};
export const PROBABILIDAD = ['Muy raro', 'Poco probable', 'Puede pasar', 'Probable', 'Casi seguro'];
export const IMPACTO = ['Apenas se nota', 'Poco', 'Bastante', 'Mucho', 'Muchísimo'];

/** Que un riesgo sea alto es malo; que lo sea una oportunidad, no. */
export const tonoDe = (x: Pick<Riesgo, 'tipo' | 'nivel'>): string =>
  x.tipo === 'riesgo' ? NIVELES[x.nivel].tono : NIVELES[x.nivel].bueno;

/** El que vale hoy: el último que ya ha empezado. Vienen del más nuevo al más antiguo. */
export const alcanceDeHoy = (s: Pick<Sistema, 'alcances' | 'hoy'>) => s.alcances.find((a) => a.desde <= s.hoy) ?? null;

/** Qué recibe un proceso de los demás. */
export const recibeDe = (id: number, ps: readonly Proceso[]) =>
  ps.flatMap((p) => p.da_a.filter((e) => e.proceso_id === id).map((e) => ({ de: p, que: e.que })));

/** Cómo está un requisito: lo que no aplica o ya acabó no hay que cumplirlo. */
export function estadoRequisito(
  x: Pick<Requisito, 'aplica' | 'desde' | 'hasta' | 'revisar'>,
  hoy: string,
): { nombre: string; tono: string } {
  if (!x.aplica) return { nombre: 'No aplica', tono: 'gris' };
  if (x.hasta !== null && x.hasta < hoy) return { nombre: 'Ya no vale', tono: 'gris' };
  if (x.desde !== null && x.desde > hoy) return { nombre: 'Todavía no', tono: 'violeta' };
  if (x.revisar !== null && x.revisar < hoy) return { nombre: 'Toca repasarlo', tono: 'alerta' };
  return { nombre: 'En vigor', tono: 'bien' };
}

export type Objetivos = Respuesta<'/api/sistema-calidad/objetivos'>;
export type Objetivo = Objetivos['objetivos'][number];
export type Revision = Respuesta<'/api/sistema-calidad/revisiones'>[number];
export type FichaRevision = Respuesta<'/api/sistema-calidad/revisiones/{id}'>;

/** Cómo va un objetivo. Mientras hay plazo, no haber llegado todavía no es haber fallado. */
export function estadoObjetivo(
  x: Pick<Objetivo, 'estado' | 'llega' | 'plazo'>,
  hoy: string,
): { nombre: string; tono: string } {
  if (x.estado === 'cumplido') return { nombre: 'Conseguido', tono: 'bien' };
  if (x.estado === 'no_cumplido') return { nombre: 'No se consiguió', tono: 'alerta' };
  if (x.estado === 'retirado') return { nombre: 'Retirado', tono: 'gris' };
  if (x.llega === null) return { nombre: 'Sin datos', tono: 'gris' };
  if (x.llega) return { nombre: 'Se está cumpliendo', tono: 'bien' };
  return x.plazo < hoy ? { nombre: 'Se acabó el plazo', tono: 'alerta' } : { nombre: 'Todavía no', tono: 'aviso' };
}

/** Las cifras de una revisión, en grupos: las del periodo y las de ese día. */
export const CIFRAS: { titulo: string; filas: { clave: keyof FichaRevision['cifras']; nombre: string }[] }[] = [
  {
    titulo: 'En este tiempo',
    filas: [
      { clave: 'nc_nuevas', nombre: 'No conformidades nuevas' },
      { clave: 'auditorias', nombre: 'Auditorías terminadas' },
      { clave: 'controles', nombre: 'Controles decididos' },
      { clave: 'controles_rechazados', nombre: 'De esos, no aceptados' },
      { clave: 'acciones_hechas', nombre: 'Acciones hechas' },
      { clave: 'acciones_no_eficaces', nombre: 'De esas, no han funcionado' },
    ],
  },
  {
    titulo: 'Ahora mismo',
    filas: [
      { clave: 'nc_abiertas', nombre: 'No conformidades sin cerrar' },
      { clave: 'acciones_vencidas', nombre: 'Acciones fuera de plazo' },
      { clave: 'riesgos_altos', nombre: 'Riesgos altos' },
      { clave: 'oportunidades', nombre: 'Oportunidades abiertas' },
      { clave: 'proveedores', nombre: 'Proveedores con condiciones o que habría que dejar' },
    ],
  },
];

/** Lo que se apunta en una revisión, en el orden en que se habla. */
export const APARTADOS = [
  { campo: 'cambios', nombre: 'Qué ha cambiado', ayuda: 'Dentro y fuera: personas, máquinas, clientes, leyes' },
  { campo: 'clientes', nombre: 'Qué dicen los clientes', ayuda: 'Quejas, encuestas y lo que piden' },
  { campo: 'recursos', nombre: 'Si hay medios suficientes', ayuda: 'Personas, formación, máquinas y dinero' },
  { campo: 'mejoras', nombre: 'Qué se podría mejorar', ayuda: '' },
  { campo: 'decisiones', nombre: 'Qué se ha decidido', ayuda: 'Los encargos van abajo, con quién y para cuándo' },
] as const;
