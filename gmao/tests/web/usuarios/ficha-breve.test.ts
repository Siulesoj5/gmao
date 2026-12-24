import { afterEach, describe, expect, it, vi } from 'vitest';
import { colocarFicha, conFicha, fichaBreve, vigilarPersonas } from '#lib/features/usuarios/ficha-breve.svelte.ts';

const pantalla = { ancho: 400, alto: 600 };

describe('dónde se pone la ficha', () => {
  it('debajo del nombre, sin salirse por la derecha', () => {
    // 600 − 120 − 14 de márgenes = 466 de alto.
    expect(colocarFicha({ left: 20, top: 100, bottom: 120 }, 300, pantalla)).toEqual({
      left: 20,
      top: 126,
      bottom: null,
      altoMaximo: 466,
    });
    // 400 de pantalla − 300 de ficha − 8 de margen = 92.
    expect(colocarFicha({ left: 350, top: 100, bottom: 120 }, 300, pantalla).left).toBe(92);
  });
  it('encima si abajo no cabe y arriba hay más sitio, apoyada en el nombre para crecer hacia arriba', () => {
    // 600 − 500 + 6 = 106 desde abajo; 500 − 14 = 486 de alto.
    expect(colocarFicha({ left: 20, top: 500, bottom: 520 }, 300, pantalla)).toEqual({
      left: 20,
      top: null,
      bottom: 106,
      altoMaximo: 486,
    });
  });
});

describe('qué se puede pulsar', () => {
  it('sin persona se queda como texto', () => {
    expect(conFicha(null, 'Ana')).toEqual({});
    expect(conFicha(3, null)).toEqual({});
    expect(conFicha(3, 'Ana')).toMatchObject({ 'data-persona': 3, 'data-nombre': 'Ana', role: 'button' });
  });
});

describe('pulsar un nombre', () => {
  let parar = () => {};
  afterEach(() => {
    parar();
    fichaBreve.cerrar();
    document.body.innerHTML = '';
  });
  const montar = (html: string) => {
    document.body.innerHTML = html;
    parar = vigilarPersonas();
    return document.querySelector<HTMLElement>('[data-persona]')!;
  };
  const clic = (el: Element, o: MouseEventInit = {}) =>
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...o }));

  it('abre su ficha y no lo de alrededor; otra pulsación la cierra', () => {
    const el = montar('<div id="fila"><span data-persona="7" data-nombre="Ana Pérez"><b>Ana</b></span></div>');
    const fila = vi.fn();
    document.getElementById('fila')!.addEventListener('click', fila);
    clic(el.firstElementChild!);
    expect(fichaBreve.abierta).toMatchObject({ id: 7, nombre: 'Ana Pérez' });
    expect(fila).not.toHaveBeenCalled();
    clic(el);
    expect(fichaBreve.abierta).toBeNull();
  });

  it('con Ctrl, un enlace se abre aparte como siempre', () => {
    const el = montar('<a href="#x" data-persona="7">Ana</a>');
    clic(el, { ctrlKey: true });
    expect(fichaBreve.abierta).toBeNull();
    clic(el);
    expect(fichaBreve.abierta).toMatchObject({ id: 7, nombre: 'Ana' });
  });

  it('también con el teclado', () => {
    const el = montar('<span tabindex="0" data-persona="7" data-nombre="Ana">Ana</span>');
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(fichaBreve.abierta?.id).toBe(7);
  });
});
