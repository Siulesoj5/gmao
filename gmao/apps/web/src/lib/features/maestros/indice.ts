/**
 * Índice de las tablas maestras (en grupos, con su icono y para qué sirve cada una) y el árbol de ubicaciones.
 */
import type { NombreIcono } from '#lib/features/marco/iconos.ts';
import { contiene } from '#lib/ui/texto.ts';

export type TablaSimple =
  | 'especialidades'
  | 'familias'
  | 'magnitudes'
  | 'centros_coste'
  | 'monedas'
  | 'motivos_externalizacion'
  | 'motivos_fecha'
  | 'motivos_planificar'
  | 'tipos_actividad'
  | 'etiquetas'
  | 'habilitaciones'
  | 'riesgos'
  | 'epis'
  | 'inspecciones'
  | 'unidades'
  | 'tipologias'
  | 'niveles_organizacion'
  | 'modalidades_uso'
  | 'sintomas'
  | 'modos'
  | 'mecanismos'
  | 'causas'
  | 'deteccion'
  | 'reparaciones';
export type Tabla = 'ubicaciones' | 'almacenes' | 'marcas' | TablaSimple;

/** El grupo de la codificación: junta sus listas de códigos con las clases, subunidades y elementos. */
export const GRUPO_CODIFICACION = 'Codificación de averías';

export interface EntradaIndice {
  clave: Tabla;
  nombre: string;
  icono: NombreIcono;
  /** Para qué sirve y dónde se elige, en una frase. */
  uso: string;
}

export const INDICE: readonly { grupo: string; tablas: readonly EntradaIndice[] }[] = [
  {
    grupo: 'Instalación',
    tablas: [
      {
        clave: 'ubicaciones',
        nombre: 'Ubicaciones',
        icono: 'map-pin',
        uso: 'Naves, zonas y puestos donde están las máquinas.',
      },
      {
        clave: 'almacenes',
        nombre: 'Almacenes',
        icono: 'warehouse',
        uso: 'Dónde se guardan los repuestos y de quién son.',
      },
      {
        clave: 'niveles_organizacion',
        nombre: 'Niveles de organización',
        icono: 'network',
        uso: 'Los niveles en que se ordena la planta.',
      },
      {
        clave: 'modalidades_uso',
        nombre: 'Modalidades del derecho de uso',
        icono: 'key-round',
        uso: 'Comercial, educativa, demostración… Las de práctica (1) no cuentan en el consumo ni cambian lo común.',
      },
    ],
  },
  {
    grupo: 'Personas',
    tablas: [
      {
        clave: 'especialidades',
        nombre: 'Especialidades',
        icono: 'wrench',
        uso: 'Los oficios del taller. Se eligen en las personas, las órdenes y los planes.',
      },
      {
        clave: 'habilitaciones',
        nombre: 'Habilitaciones',
        icono: 'award',
        uso: 'Los carnés y permisos que pide un trabajo y que tiene cada persona.',
      },
      {
        clave: 'tipologias',
        nombre: 'Tipologías de usuario',
        icono: 'users',
        uso: 'Clasifican a las personas (internas, externas, formación…). No dan ningún permiso.',
      },
      {
        clave: 'motivos_fecha',
        nombre: 'Motivos para cambiar una fecha',
        icono: 'calendar',
        uso: 'Por qué se mueve una orden de una semana ya acordada.',
      },
      {
        clave: 'motivos_planificar',
        nombre: 'Motivos para adelantar o retrasar',
        icono: 'list',
        uso: 'Por qué, al planificar, una orden va antes o después de lo que le toca.',
      },
      {
        clave: 'tipos_actividad',
        nombre: 'Tipos de tarea sin orden',
        icono: 'clock',
        uso: 'En qué se va el tiempo cuando no es una orden: reuniones, orden y limpieza, papeleo…',
      },
      {
        clave: 'etiquetas',
        nombre: 'Etiquetas de las órdenes',
        icono: 'shapes',
        uso: 'Palabras para juntar avisos y órdenes: se repite, garantía, calidad…',
      },
    ],
  },
  {
    grupo: 'Seguridad',
    tablas: [
      {
        clave: 'riesgos',
        nombre: 'Riesgos de las máquinas',
        icono: 'averias',
        uso: 'Los peligros que se apuntan en la seguridad de cada máquina.',
      },
      {
        clave: 'epis',
        nombre: 'Equipos de protección (EPI)',
        icono: 'shield-check',
        uso: 'Lo que hay que llevar puesto para trabajar en una máquina, con su norma.',
      },
      {
        clave: 'inspecciones',
        nombre: 'Inspecciones obligatorias',
        icono: 'clipboard-check',
        uso: 'Las revisiones que exige la ley, con su norma. Se eligen en el preventivo reglamentario.',
      },
    ],
  },
  {
    grupo: 'Repuestos y medidas',
    tablas: [
      {
        clave: 'marcas',
        nombre: 'Marcas',
        icono: 'factory',
        uso: 'Quién fabrica cada marca, quién la vende, quién la repara y cómo se llamaba antes.',
      },
      {
        clave: 'familias',
        nombre: 'Familias de repuestos',
        icono: 'boxes',
        uso: 'Los grupos en que se ordenan los repuestos.',
      },
      {
        clave: 'magnitudes',
        nombre: 'Magnitudes de medida',
        icono: 'ruler',
        uso: 'Lo que se mide en las rondas y los contadores, con su unidad.',
      },
      {
        clave: 'unidades',
        nombre: 'Unidades',
        icono: 'ruler',
        uso: 'Las unidades de los repuestos y de las medidas de las gamas, con su símbolo.',
      },
    ],
  },
  {
    grupo: 'Economía',
    tablas: [
      {
        clave: 'centros_coste',
        nombre: 'Centros de coste',
        icono: 'landmark',
        uso: 'A dónde se imputa el gasto de cada máquina.',
      },
      { clave: 'monedas', nombre: 'Monedas', icono: 'coins', uso: 'Las monedas de los precios de los proveedores.' },
      {
        clave: 'motivos_externalizacion',
        nombre: 'Motivos para encargar fuera',
        icono: 'truck',
        uso: 'Por qué un trabajo se encarga a un servicio externo.',
      },
    ],
  },
  {
    grupo: GRUPO_CODIFICACION,
    tablas: [
      {
        clave: 'sintomas',
        nombre: 'Lo que se nota',
        icono: 'circle-alert',
        uso: 'Lo que elige quien avisa de una avería.',
      },
      { clave: 'modos', nombre: 'Modos de fallo', icono: 'tag', uso: 'Qué se nota cuando algo falla.' },
      { clave: 'mecanismos', nombre: 'Mecanismos', icono: 'tag', uso: 'Qué le ha pasado a la pieza.' },
      { clave: 'causas', nombre: 'Causas', icono: 'tag', uso: 'Por qué ha fallado.' },
      { clave: 'deteccion', nombre: 'Métodos de detección', icono: 'search-check', uso: 'Cómo se descubrió el fallo.' },
      {
        clave: 'reparaciones',
        nombre: 'Tipos de reparación',
        icono: 'wrench',
        uso: 'Qué se hizo con la pieza. Solo al sustituirla empieza de cero su vida.',
      },
    ],
  },
];

export const entrada = (t: string): EntradaIndice | undefined =>
  INDICE.flatMap((g) => g.tablas).find((x) => x.clave === t);

/** El icono de cada grupo de los datos del programa (los manda el servidor, según los permisos). */
const ICONO_GRUPO: Readonly<Record<string, NombreIcono>> = {
  Máquinas: 'activos',
  [GRUPO_CODIFICACION]: 'tag',
  'Repuestos y compras': 'repuestos',
  Preventivo: 'planes',
  'Órdenes de trabajo': 'ordenes',
  'Calidad y mejora': 'calidad',
  'Personas y permisos': 'personal',
  'Organización y presupuesto': 'administracion',
  'Documentos y registros': 'procedimientos',
};
export const iconoGrupo = (grupo: string): NombreIcono => ICONO_GRUPO[grupo] ?? 'table-2';

/** Los grupos del índice en los que alguna tabla (o el propio grupo) coincide con lo buscado. */
export function filtrarIndice<T extends { nombre: string }>(
  grupos: readonly { grupo: string; tablas: readonly T[] }[],
  buscar: string,
): { grupo: string; tablas: readonly T[] }[] {
  if (!buscar.trim()) return [...grupos];
  return grupos
    .map((g) => ({ ...g, tablas: g.tablas.filter((t) => contiene(`${g.grupo} ${t.nombre}`, buscar)) }))
    .filter((g) => g.tablas.length > 0);
}

export interface UbicacionPlana {
  id: number;
  nombre: string;
  padre_id: number | null;
  activos: number;
  activo: number;
}

export interface FilaArbol<U> {
  u: U;
  nivel: number;
  hijos: number;
  /** Máquinas de la ubicación y de todas las de dentro. */
  total: number;
}

/**
 * El árbol de ubicaciones aplanado en el orden en que se lee (cada una seguida de las de dentro, por nombre), sin las
 * que cuelgan de una plegada. El total de máquinas de cada una suma las de todas las que tiene dentro.
 */
export function filasArbol<U extends UbicacionPlana>(
  lista: readonly U[],
  plegadas: readonly number[] = [],
): FilaArbol<U>[] {
  const hijos = new Map<number | null, U[]>();
  const ids = new Set(lista.map((u) => u.id));
  for (const u of lista) {
    const p = u.padre_id !== null && ids.has(u.padre_id) ? u.padre_id : null;
    hijos.set(p, [...(hijos.get(p) ?? []), u]);
  }
  for (const l of hijos.values()) l.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const total = (u: U): number => u.activos + (hijos.get(u.id) ?? []).reduce((s, h) => s + total(h), 0);
  const filas: FilaArbol<U>[] = [];
  const recorrer = (p: number | null, nivel: number) => {
    for (const u of hijos.get(p) ?? []) {
      const dentro = hijos.get(u.id) ?? [];
      filas.push({ u, nivel, hijos: dentro.length, total: total(u) });
      if (!plegadas.includes(u.id)) recorrer(u.id, nivel + 1);
    }
  };
  recorrer(null, 0);
  return filas;
}

/** Nombre de cada nivel del árbol: nave, zona y puesto (y del cuarto en adelante, «sitio»). */
export const NIVEL_UBICACION = ['Nave', 'Zona', 'Puesto'] as const;
export const nombreNivel = (n: number) => NIVEL_UBICACION[n] ?? 'Sitio';
export const ICONO_NIVEL: readonly NombreIcono[] = ['factory', 'square-dashed', 'map-pin'];
