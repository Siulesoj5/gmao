import type { Respuesta } from '#lib/api/client.ts';

/** Lo que pasa al mover una ubicación o al juntarla con otra, en frases. */
export function loQuePasa(
  p: Omit<Respuesta<'/api/ubicaciones/{id}/mover'>, 'antes' | 'despues' | 'impide'>,
  nombre: string,
  juntar: boolean,
): string[] {
  const cuantos = (n: number, uno: string, varios: string) => (n === 1 ? `1 ${uno}` : `${n} ${varios}`);
  const van = [
    p.sitios && cuantos(p.sitios, 'sitio', 'sitios'),
    p.maquinas && cuantos(p.maquinas, 'máquina', 'máquinas'),
    p.almacenes && cuantos(p.almacenes, 'almacén', 'almacenes'),
    p.puestos && cuantos(p.puestos, 'puesto', 'puestos'),
    p.instrumentos && cuantos(p.instrumentos, 'instrumento', 'instrumentos'),
    p.areas && cuantos(p.areas, 'área de calidad', 'áreas de calidad'),
  ].filter((x) => typeof x === 'string');
  const lista = (l: string[]) => l.map((x) => `«${x}»`).join(', ');
  const objetivos = juntar ? p.objetivos.filter((x) => x !== nombre) : p.objetivos;
  return [
    van.length ? `Dentro hay ${new Intl.ListFormat('es').format(van)}. Todo va con ella.` : 'No tiene nada dentro.',
    p.maquinas ? 'En el historial de cada máquina queda dónde estaba.' : '',
    objetivos.length ? `Los objetivos de ${lista(objetivos)} pasan a contar con otras máquinas.` : '',
    juntar && p.objetivos.includes(nombre) ? `Los objetivos de «${nombre}» dejan de contar.` : '',
    p.pantallas.length ? `Las pantallas de taller ${lista(p.pantallas)} enseñan otras máquinas.` : '',
    juntar ? `«${nombre}» queda de baja. Las órdenes cerradas no cambian.` : '',
  ].filter(Boolean);
}
