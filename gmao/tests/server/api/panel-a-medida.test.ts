import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

const pieza = (bloque: 'cifras' | 'por_hacer' | 'accesos' | 'almacen' | 'urgentes', fijo = false) =>
  ({ bloque, tamano: 'ancho', fijo }) as const;

async function taller() {
  const s = await createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const ana = await s.persona({ rol: 'tecnico' });
  const ver = async (as = ana) => (await s.api('GET', '/api/mi-panel', { as })).data;
  const plantilla = async (perfil: '' | 'tecnico', bloques: ReturnType<typeof pieza>[], nombre = 'Taller') => {
    const { id } = (await s.api('POST', '/api/paneles', { as: admin, body: { nombre, perfil, bloques } })).data;
    const publicar = (version: number | null) =>
      s.api('POST', '/api/paneles/{id}/publicar', { as: admin, params: { id }, body: { version } });
    return { id, publicar };
  };
  return { s, admin, ana, ver, plantilla };
}
const nombres = (l: { bloque: string }[]) => l.map((x) => x.bloque);

describe('el panel de cada uno', () => {
  it('sin nada preparado sale el de siempre, según lo que puede ver', async () => {
    const { s, ver } = await taller();
    expect(nombres((await ver()).base)).toEqual(['cifras', 'por_hacer', 'preventivo', 'indicadores']);
    const oper = await s.persona({ rol: 'operador' });
    expect(nombres((await ver(oper)).base)).toEqual(['cifras', 'por_hacer', 'mis_avisos']);
    expect((await ver(oper)).disponibles).not.toContain('almacen');
  });

  it('guarda los propios, elige uno, vuelve al de la organización y no toca los de otro', async () => {
    const { s, admin, ana, ver } = await taller();
    const body = { nombre: 'Mío', bloques: [pieza('por_hacer'), pieza('almacen')] };
    const { id } = (await s.api('POST', '/api/mi-panel/vistas', { as: ana, body })).data;
    const v = (await ver()).vistas[0]!;
    // El almacén del panel pide ver el taller: no se guarda.
    expect([v.elegida, nombres(v.bloques)]).toEqual([true, ['por_hacer']]);
    const params = { id };
    expect((await s.api('PUT', '/api/mi-panel/vistas/{id}', { as: admin, params, body })).status).toBe(404);
    expect((await s.api('PUT', '/api/mi-panel', { as: admin, body: { vista_id: id } })).status).toBe(404);
    expect((await s.api('PUT', '/api/mi-panel', { as: ana, body: { vista_id: null } })).status).toBe(200);
    expect((await ver()).vistas[0]!.elegida).toBe(false);
    const repetido = { nombre: 'X', bloques: [pieza('cifras'), pieza('cifras')] };
    expect((await s.api('POST', '/api/mi-panel/vistas', { as: ana, body: repetido })).status).toBe(400);
    expect((await s.api('DELETE', '/api/mi-panel/vistas/{id}', { as: ana, params })).status).toBe(200);
    expect((await ver()).vistas).toEqual([]);
  });
});

describe('los paneles de la organización', () => {
  it('manda el de su perfil sobre el de todos, y solo se ven publicados', async () => {
    const { ver, plantilla } = await taller();
    const todos = await plantilla('', [pieza('accesos')]);
    expect((await ver()).organizacion).toBeNull();
    await todos.publicar(1);
    expect(nombres((await ver()).base)).toEqual(['accesos']);
    const suyo = await plantilla('tecnico', [pieza('urgentes')], 'Técnicos');
    await suyo.publicar(1);
    expect((await ver()).organizacion).toBe('Técnicos');
    await suyo.publicar(null);
    expect((await ver()).organizacion).toBe('Taller');
    const otro = await plantilla('', [pieza('cifras')], 'Otro');
    await otro.publicar(1);
    expect((await ver()).organizacion).toBe('Otro');
  });

  it('lo fijo no se puede quitar del propio', async () => {
    const { s, ana, ver, plantilla } = await taller();
    const p = await plantilla('', [pieza('cifras'), pieza('urgentes', true)]);
    await p.publicar(1);
    await s.api('POST', '/api/mi-panel/vistas', { as: ana, body: { nombre: 'Mío', bloques: [pieza('por_hacer')] } });
    const v = (await ver()).vistas[0]!.bloques;
    expect(v.map((x) => [x.bloque, x.fijo])).toEqual([
      ['urgentes', true],
      ['por_hacer', false],
    ]);
  });

  it('cada cambio es una versión: no se ve hasta publicarla y se puede volver a una de antes', async () => {
    const { s, admin, ana, ver, plantilla } = await taller();
    const p = await plantilla('', [pieza('cifras')]);
    await p.publicar(1);
    const params = { id: p.id };
    const body = { nombre: 'Taller', perfil: '' as const, bloques: [pieza('accesos')], version: 1 };
    expect((await s.api('PUT', '/api/paneles/{id}', { as: admin, params, body })).data.version).toBe(2);
    expect((await s.api('PUT', '/api/paneles/{id}', { as: admin, params, body })).status).toBe(409);
    expect(nombres((await ver()).base)).toEqual(['cifras']);
    await p.publicar(2);
    expect(nombres((await ver()).base)).toEqual(['accesos']);
    await p.publicar(1);
    expect(nombres((await ver()).base)).toEqual(['cifras']);
    expect((await p.publicar(9)).status).toBe(400);
    expect((await s.api('GET', '/api/paneles', { as: ana })).status).toBe(403);
    const l = (await s.api('GET', '/api/paneles', { as: admin })).data;
    expect(l.plantillas[0]!.versiones.map((x) => x.numero)).toEqual([2, 1]);
    expect(l.perfiles.find((x) => x.perfil === 'operador')!.ve).not.toContain('urgentes');
  });
});
