import { describe, expect, it, vi } from 'vitest';
import { menuPersona } from '#lib/features/usuarios/menu-persona.ts';
import { limpiar } from '#lib/ui/menu.svelte.ts';
import {
  campoDeTexto,
  menuContextual,
  opcionesGenerales,
  opcionesPropias,
  type Acciones,
} from '#lib/ui/clic-derecho.ts';

const acciones = (): Acciones => ({
  ir: vi.fn(),
  abrirAparte: vi.fn(),
  copiar: vi.fn(),
  campo: vi.fn(),
  guardarImagen: vi.fn(),
  imprimir: vi.fn(),
});
const textos = (e: ReturnType<typeof limpiar>) =>
  e.map((x) => (x === 'raya' ? '—' : 'titulo' in x ? `#${x.titulo}` : x.texto));

describe('clic derecho', () => {
  it('donde no hay nada que hacer no sale nada', () => {
    document.body.innerHTML = '<main><p id="p">Texto suelto</p></main>';
    const p = document.getElementById('p')!;
    expect(limpiar(opcionesGenerales(p, '', 'http://x', acciones()))).toEqual([]);
    expect(opcionesPropias(p)).toEqual([]);
  });

  it('en un enlace: abrir, abrir aparte y copiar el enlace', () => {
    document.body.innerHTML = '<a id="a" href="/ordenes/3"><span id="s">OT-3</span></a>';
    const a = acciones();
    const e = limpiar(opcionesGenerales(document.getElementById('s')!, '', 'http://x', a));
    expect(textos(e)).toEqual(['Abrir', 'Abrir en una pestaña nueva', 'Copiar el enlace']);
  });

  it('en un campo de texto salen las de editar; en una casilla, no', () => {
    document.body.innerHTML = '<input id="t" type="text" value="hola" /><input id="c" type="checkbox" />';
    expect(campoDeTexto(document.getElementById('t')!)).not.toBeNull();
    expect(campoDeTexto(document.getElementById('c')!)).toBeNull();
    const e = textos(limpiar(opcionesGenerales(document.getElementById('t')!, '', 'http://x', acciones())));
    expect(e).toEqual(expect.arrayContaining(['Deshacer', 'Pegar', 'Seleccionar todo']));
  });

  it('lo propio de una fila se toma del elemento más cercano con menú', () => {
    document.body.innerHTML = '<table><tr id="f"><td id="c">Fila</td></tr></table>';
    const fila = document.getElementById('f')!;
    menuContextual(fila, () => [{ texto: 'Abrir la orden', hacer: () => undefined }]);
    expect(opcionesPropias(document.getElementById('c')!)).toHaveLength(1);
  });

  it('una persona: ver como ella solo para un administrador y nunca uno mismo', () => {
    const a = { abrir: vi.fn(), abrirAparte: vi.fn(), copiar: vi.fn(), verComo: vi.fn() };
    const p = { id: 7, nombre: 'Ana Ruiz', email: 'ana@taller.example' };
    const admin = textos(limpiar(menuPersona(p, { yo: 1, administrador: true }, a)));
    expect(admin).toContain('Ver el programa como esta persona');
    expect(admin).toContain('Copiar el correo');
    expect(textos(limpiar(menuPersona(p, { yo: 1, administrador: false }, a)))).not.toContain(
      'Ver el programa como esta persona',
    );
    expect(textos(limpiar(menuPersona(p, { yo: 7, administrador: true }, a)))).not.toContain(
      'Ver el programa como esta persona',
    );
  });

  it('el enlace principal de una fila con menú no repite «Abrir»; otro enlace de la fila, sí', () => {
    document.body.innerHTML =
      '<table><tr id="f"><td><a id="n" href="/usuarios/7">Ana</a></td><td><a id="o" href="/ordenes/3">OT-3</a></td></tr></table>';
    menuContextual(document.getElementById('f')!, () => [{ texto: 'Abrir la ficha', hacer: () => undefined }]);
    expect(limpiar(opcionesGenerales(document.getElementById('n')!, '', 'http://x', acciones()))).toEqual([]);
    expect(limpiar(opcionesGenerales(document.getElementById('o')!, '', 'http://x', acciones()))).toHaveLength(3);
  });
});
