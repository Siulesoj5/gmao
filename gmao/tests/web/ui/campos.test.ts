import { afterEach, describe, expect, it } from 'vitest';
import { codigoDeNombre, siguienteCodigo } from '#lib/ui/codigos.ts';
import { sinElegir } from '#lib/ui/desplegable.ts';
import { entradaCrear, filtrar, limpiar, type EntradaLimpia } from '#lib/ui/menu.svelte.ts';
import { contiene, normalizar, parecidos } from '#lib/ui/texto.ts';

afterEach(() => document.body.replaceChildren());

describe('comparar textos como una persona', () => {
  it('no distingue mayúsculas, tildes ni signos, pero sí la eñe', () => {
    expect(normalizar('  Nave-1: Torneado ')).toBe('nave 1 torneado');
    expect(normalizar('Eléctrica')).toBe('electrica');
    expect(normalizar('Año')).not.toBe(normalizar('Ano'));
    expect(contiene('RET-0012 · Retén 35x52', 'reten ret')).toBe(true);
    expect(contiene('RET-0012 · Retén 35x52', 'junta')).toBe(false);
  });

  it('encuentra lo que ya existe con otro nombre parecido, lo igual primero', () => {
    const lista = ['Riesgo eléctrico', 'Trabajos en altura', 'Puente grúa'];
    const de = (x: string) => x;
    expect(parecidos('trabajos en ALTURA', lista, de)).toEqual(['Trabajos en altura']);
    expect(parecidos('Trabajo en altura', lista, de)).toEqual(['Trabajos en altura']);
    expect(parecidos('Trabajos en alturas', ['Trabajos temporales en altura'], de)).toHaveLength(1);
    expect(parecidos('Trabajos en caliente', ['Trabajos temporales en altura'], de)).toEqual([]);
    expect(parecidos('altura', lista, de)).toEqual(['Trabajos en altura']);
    expect(parecidos('Espacios confinados', lista, de)).toEqual([]);
    expect(parecidos('', lista, de)).toEqual([]);
  });
});

describe('códigos', () => {
  it('propone el siguiente de la serie, con sus ceros', () => {
    const l = ['TOR-01', 'TOR-02', 'FRE-09'];
    expect(siguienteCodigo(l, 'TOR')).toBe('TOR-03');
    expect(siguienteCodigo(l, 'tor-01')).toBe('TOR-03');
    expect(siguienteCodigo(l, 'FRE')).toBe('FRE-10');
    expect(siguienteCodigo(l, 'SIE')).toBeNull();
    // Sin nada escrito, solo si más de la mitad siguen la misma serie.
    expect(siguienteCodigo(l)).toBe('TOR-03');
    expect(siguienteCodigo(['A-1', 'B-1'])).toBeNull();
  });

  it('saca un código libre del nombre', () => {
    expect(codigoDeNombre('Trabajos en espacios confinados', [])).toBe('TRAB-ESPA-CONF');
    expect(codigoDeNombre('Trabajos en espacios confinados', ['TRAB-ESPA-CONF'])).toBe('TRAB-ESPA-CONF-2');
    expect(codigoDeNombre('Soldadura', [], 5)).toBe('SOLDA');
    expect(codigoDeNombre('Trabajos en espacios confinados', ['TRA-ESP-CO'], 10)).toHaveLength(10);
    expect(codigoDeNombre('¿?', [])).toBe('');
  });
});

describe('buscar y añadir en un desplegable', () => {
  const entradas: EntradaLimpia[] = limpiar([
    { texto: 'Elige…' },
    'raya',
    { titulo: 'Transmisión' },
    { texto: 'Rodamiento' },
    { texto: 'Retén' },
    'raya',
    { titulo: 'Mando' },
    { texto: 'Relé' },
  ]);
  const textos = (l: readonly EntradaLimpia[]) => l.filter((e) => e !== 'raya').map((e) => Object.values(e)[0]);
  const creador = { que: 'un elemento', hacer: () => undefined };

  it('deja lo que coincide con el título de su grupo', () => {
    expect(textos(filtrar(entradas, 'reten'))).toEqual(['Transmisión', 'Retén']);
    expect(textos(filtrar(entradas, 'mando'))).toEqual(['Mando', 'Relé']);
    expect(filtrar(entradas, '  ')).toEqual(entradas);
  });

  it('ofrece añadir lo escrito, menos si ya está en la lista', () => {
    expect(limpiar(entradaCrear(creador, entradas, ''))[0]).toMatchObject({ texto: 'Añadir un elemento que no está…' });
    expect(limpiar(entradaCrear(creador, entradas, 'Polea'))[0]).toMatchObject({ texto: 'Añadir «Polea»…' });
    expect(entradaCrear(creador, entradas, 'RETEN')).toEqual([]);
  });

  it('a quien no puede añadir le dice qué hacer', () => {
    const c = { ...creador, impedido: 'Pide a un administrador que lo añada.' };
    expect(entradaCrear(c, entradas, '')).toEqual([]);
    expect(limpiar(entradaCrear(c, entradas, 'Polea'))[0]).toMatchObject({ texto: c.impedido, desactivada: true });
  });

  it('un obligatorio en «Elige…» no deja enviar, aunque su valor sea 0', () => {
    document.body.innerHTML = `<form>
      <select id="libre"><option value="0">Ninguno</option></select>
      <select id="apagado" required disabled><option value="0">Elige…</option></select>
      <select id="falta" required><option value="0">Elige…</option><option value="7">Rodamientos SL</option></select>
    </form>`;
    const f = document.querySelector('form')!;
    expect(sinElegir(f)?.id).toBe('falta');
    f.querySelector<HTMLSelectElement>('#falta')!.value = '7';
    expect(sinElegir(f)).toBeNull();
  });
});
