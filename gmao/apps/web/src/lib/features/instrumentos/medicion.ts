import type { Respuesta } from '#lib/api/client.ts';
import { leerNumero } from '#lib/features/calidad/hoja-medidas.ts';

export type Estudio = Respuesta<'/api/instrumentos/{id}/estudios'>[number];
export type FichaMedicion = Respuesta<'/api/instrumentos/{id}/estudios/{estudio}'>;
export type Medida = FichaMedicion['medidas'][number];

/** Los tres estudios, con lo que contestan y con qué se empieza. Los números, del manual de la AIAG. */
export const TIPOS_ESTUDIO = {
  repetir: {
    ...{ nombre: 'Si sale igual al repetir', pregunta: '¿Sale lo mismo al repetir y con otra persona?' },
    como: 'Unas cuantas piezas distintas, entre varias personas y varias veces. Lo normal: 10 piezas, 3 personas y 3 veces.',
    diseno: 'Las piezas se miden sin orden y sin que nadie vea lo que apuntan los demás.',
    supuestos: 'Las piezas son distintas entre sí, como las de cada día, y no cambian al medirlas.',
  },
  sesgo: {
    ...{ nombre: 'Si se desvía', pregunta: '¿Marca siempre de más o de menos?' },
    como: 'La misma persona mide muchas veces, 10 o más, algo que se sabe cuánto mide.',
    diseno: 'La misma persona, el mismo día y en las mismas condiciones.',
    supuestos: 'Lo que se mide está medido antes con algo mejor que este aparato.',
  },
  estabilidad: {
    ...{ nombre: 'Si cambia con el tiempo', pregunta: '¿Mide hoy igual que hace unos meses?' },
    como: 'Se mide lo mismo cada cierto tiempo, unas pocas veces cada día. Hacen falta unos 20 días para fiarse.',
    diseno: 'Siempre la misma pieza, guardada a propósito para esto, y en las mismas condiciones.',
    supuestos: 'La pieza guardada no se gasta ni cambia.',
  },
} as const;

export const DECISIONES = {
  sirve: { nombre: 'Sirve', tono: 'bien' },
  con_limites: { nombre: 'Sirve, con límites', tono: 'aviso' },
  no_sirve: { nombre: 'No sirve', tono: 'alerta' },
} as const;
export function estadoEstudio(x: Pick<Estudio, 'estado' | 'decision'>): { nombre: string; tono: string } {
  if (x.estado === 'anulado') return { nombre: 'Anulado', tono: 'gris' };
  return x.estado === 'cerrado' && x.decision ? DECISIONES[x.decision] : { nombre: 'Midiendo', tono: 'aviso' };
}

export const clave = (pieza: number, persona: number, repeticion: number) => `${pieza}:${persona}:${repeticion}`;
export interface Hoja {
  columnas: string[];
  filas: { nombre: string; claves: string[] }[];
}
type Forma = Pick<FichaMedicion, 'tipo' | 'personas' | 'piezas' | 'repeticiones'>;
const hasta = (n: number) => Array.from({ length: n }, (_, i) => i);

/** Dónde va cada medida: una fila por pieza, por vez o por día. `dias`: los que se ven, si es de estabilidad. */
export function hojaDe(x: Forma, dias = 0): Hoja {
  const veces = hasta(x.repeticiones);
  if (x.tipo === 'sesgo')
    return { columnas: ['Marca'], filas: veces.map((r) => ({ nombre: `${r + 1}`, claves: [clave(0, 0, r)] })) };
  const personas = x.tipo === 'repetir' ? x.personas : [''];
  return {
    columnas: personas.flatMap((p) => veces.map((r) => (p ? `${p}, ${r + 1}.ª vez` : `${r + 1}.ª vez`))),
    filas: hasta(x.tipo === 'repetir' ? x.piezas : Math.min(dias, x.piezas)).map((i) => ({
      nombre: `${i + 1}`,
      claves: personas.flatMap((_, k) => veces.map((r) => clave(i, k, r))),
    })),
  };
}

/** Lo copiado de una hoja de cálculo, puesto a partir de la casilla `desde`. Lo que no cabe se queda fuera. */
export function pegar(hoja: Hoja, desde: string, texto: string): Record<string, string> {
  const fila = hoja.filas.findIndex((f) => f.claves.includes(desde));
  const columna = hoja.filas[fila]?.claves.indexOf(desde) ?? 0;
  const r: Record<string, string> = {};
  texto
    .replace(/\r?\n$/, '')
    .split(/\r?\n/)
    .forEach((linea, i) =>
      linea.split('\t').forEach((v, j) => {
        const k = hoja.filas[fila + i]?.claves[columna + j];
        if (k) r[k] = v.trim();
      }),
    );
  return r;
}

/** Lo escrito, listo para guardar. `mal`: las casillas que no son un número. */
export function leer(
  valores: Readonly<Record<string, string>>,
  dias: readonly string[] | null,
): { medidas: Medida[]; mal: string[] } {
  const medidas: Medida[] = [];
  const mal: string[] = [];
  for (const [k, v] of Object.entries(valores)) {
    if (!v.trim()) continue;
    const valor = leerNumero(v);
    const [pieza, persona, repeticion] = k.split(':').map(Number) as [number, number, number];
    if (valor === null) mal.push(k);
    else medidas.push({ pieza, persona, repeticion, valor, fecha: dias?.[pieza] || null });
  }
  return { medidas, mal };
}

const pc = (n: number) => `${n.toLocaleString('es-ES', { maximumFractionDigits: 1 })} %`;

/** Lo que sale, dicho en una frase, y qué se puede hacer. */
export function enPalabras(x: FichaMedicion): { tono: string; titulo: string; texto: string; pocos: string } | null {
  if (x.repetir) {
    const r = x.repetir;
    const parte = r.sobre_tolerancia ?? r.sobre_total;
    const de =
      r.sobre_tolerancia === null
        ? 'de lo que varía es por medir, no por las piezas'
        : 'de la tolerancia se la come la medición';
    const culpa =
      r.reproducibilidad > r.repetibilidad
        ? 'Lo que más cambia es quién mide: conviene que todos lo hagan igual.'
        : 'Lo que más cambia es repetir la medida con la misma persona: mira el aparato y cómo se sujeta la pieza.';
    return {
      ...{
        bien: { tono: 'bien', titulo: 'Sale igual' },
        depende: { tono: 'aviso', titulo: 'Depende de para qué' },
        mal: { tono: 'alerta', titulo: 'No sale igual' },
      }[r.veredicto],
      texto: `El ${pc(parte)} ${de}.${r.veredicto === 'bien' ? '' : ` ${culpa}`}`,
      pocos: r.pocos ? 'Son pocas medidas: con más piezas o más personas se sabría mejor.' : '',
    };
  }
  if (x.sesgo) {
    const s = x.sesgo;
    return {
      ...(s.veredicto === 'bien' ? { tono: 'bien', titulo: 'No se desvía' } : { tono: 'alerta', titulo: 'Se desvía' }),
      texto:
        s.veredicto === 'bien'
          ? 'Lo que se aleja de la medida de verdad puede ser casualidad.'
          : `Marca siempre de ${s.sesgo > 0 ? 'más' : 'menos'}, y no es casualidad. Se puede corregir o ajustar el aparato.`,
      pocos: '',
    };
  }
  if (x.estabilidad)
    return {
      ...(x.estabilidad.veredicto === 'bien'
        ? { tono: 'bien', titulo: 'No cambia', texto: 'Todas las medidas están dentro de lo normal.' }
        : { tono: 'alerta', titulo: 'Ha cambiado', texto: 'Hay medidas fuera de lo normal. Mira qué pasó esos días.' }),
      pocos: x.estabilidad.pocos ? 'Son pocos días todavía: hacen falta unos 20.' : '',
    };
  return null;
}
