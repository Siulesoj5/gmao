import { describe, expect, it } from 'vitest';
import { compararArchivos, compararTexto } from '../../../apps/web/src/lib/features/documentos/comparar.ts';

const corto = (l: { que: string; texto: string }[]) => l.map((x) => `${x.que[0]}${x.texto}`);

describe('comparar dos revisiones', () => {
  it('dice qué líneas se quitan y cuáles son nuevas', () => {
    expect(corto(compararTexto('a\nb\nc\nd', 'a\nc\nx\nd'))).toEqual(['ia', 'qb', 'ic', 'nx', 'id']);
    expect(corto(compararTexto('', 'a'))).toEqual(['na']);
    expect(corto(compararTexto('a', ''))).toEqual(['qa']);
    expect(compararTexto('', '')).toEqual([]);
  });
  it('un archivo con el mismo contenido es el mismo aunque cambie de nombre', () => {
    const f = (id: number, nombre: string, huella: string | null) => ({ id, nombre, tipo: 'x', huella });
    expect(
      corto(
        compararArchivos([f(1, 'm.pdf', 'h1'), f(2, 'p.pdf', 'h2')], [f(3, 'manual.pdf', 'h1'), f(4, 'p.pdf', 'h3')]),
      ),
    ).toEqual(['qp.pdf', 'np.pdf']);
  });
});
