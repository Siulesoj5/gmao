import { createEvent, fireEvent, render, screen } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { separar } from '#lib/features/adjuntos/elegidos.ts';
import NuevaOrden from '#lib/features/ordenes/NuevaOrden.svelte';

const archivo = (nombre: string, type: string) => new File(['x'], nombre, { type });
const foto = (n: number) => archivo(`foto-${n}.jpg`, 'image/jpeg');
const arrastre = (files: File[]) => ({ dataTransfer: { types: ['Files'], files, dropEffect: 'none' } });

describe('separar', () => {
  it('deja las fotos y, si se admiten, los PDF; lo demás (también una carpeta, sin tipo) no', () => {
    const [f, pdf, txt, carpeta] = [
      foto(1),
      archivo('manual.pdf', 'application/pdf'),
      archivo('a.txt', 'text/plain'),
      archivo('fotos', ''),
    ];
    expect(separar([f, pdf, txt, carpeta], true)).toEqual({ validos: [f, pdf], rechazados: [txt, carpeta] });
    expect(separar([f, pdf], false)).toEqual({ validos: [f], rechazados: [pdf] });
  });
  it('donde caben, también hojas de cálculo y planos, que se reconocen por el nombre', () => {
    const [dwg, exe] = [archivo('Plano.DWG', ''), archivo('a.exe', 'application/x-msdownload')];
    expect(separar([dwg, exe], true, true)).toEqual({ validos: [dwg], rechazados: [exe] });
    expect(separar([dwg], true)).toEqual({ validos: [], rechazados: [dwg] });
  });
});

describe('arrastrar fotos al aviso', () => {
  beforeEach(() => {
    let n = 0;
    // jsdom no tiene direcciones «blob:».
    URL.createObjectURL = vi.fn(() => `blob:${++n}`);
    URL.revokeObjectURL = vi.fn();
    render(NuevaOrden, { planifica: false, activos: [], alCrear: () => {} });
  });
  const zona = () => screen.getByRole('group', { name: 'Zona para soltar archivos' });

  it('se ven al soltarlas y se pueden quitar de una en una', async () => {
    await fireEvent.drop(zona(), arrastre([foto(1), foto(2), archivo('a.txt', 'text/plain')]));
    expect(screen.getAllByRole('img').map((i) => i.getAttribute('alt'))).toEqual(['foto-1.jpg', 'foto-2.jpg']);
    await fireEvent.click(screen.getByRole('button', { name: 'Quitar foto-1.jpg' }));
    expect(screen.getAllByRole('img').map((i) => i.getAttribute('alt'))).toEqual(['foto-2.jpg']);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:1');
  });

  it('como mucho seis', async () => {
    await fireEvent.drop(zona(), arrastre([1, 2, 3, 4, 5, 6, 7].map(foto)));
    expect(screen.getAllByRole('img')).toHaveLength(6);
  });

  it('soltar fuera del recuadro no añade nada ni deja que el navegador abra la foto', async () => {
    const e = createEvent.drop(document.body, arrastre([foto(1)]));
    await fireEvent(document.body, e);
    expect(e.defaultPrevented).toBe(true);
    expect(screen.queryAllByRole('img')).toHaveLength(0);
  });
});
