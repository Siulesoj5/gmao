import { describe, expect, it } from 'vitest';
import { siguiente } from '../../../apps/server/src/features/documentos/domain/codigos.ts';
import { createTestServer } from '../support/server.ts';

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const base = { titulo: 'Manual', tipo: 'manual' as const, procedencia: 'fabricante' as const, general: true };
  const alta = async (body: object = {}) =>
    s.request('POST', '/api/documentos', { as: jefe, body: { ...base, ...body } });
  const codigos = (body: object, as = jefe) => s.request('PUT', '/api/documentos/ajustes/codigos', { as, body });
  const dato = async (body: object) => {
    const r = await s.request('POST', '/api/documentos/ajustes/campos', { as: jefe, body });
    return { status: r.status, id: ((await r.json()) as { id: number }).id };
  };
  const ajustes = async () => (await s.api('GET', '/api/documentos/ajustes', { as: jefe })).data;
  const ver = async (id: number) => (await s.api('GET', '/api/documentos/{id}', { as: jefe, params: { id } })).data;
  return { s, jefe, tec, base, alta, codigos, dato, ajustes, ver };
}
const cuerpo = async (r: Response) => (await r.json()) as { id: number; codigo: string };

describe('códigos que se ponen solos', () => {
  it('uno más que el mayor, sin rellenar huecos ni confundir series', () => {
    const p = { prefijo: 'MAN-', con_anio: false, cifras: 3 };
    expect(siguiente(p, '2027', [])).toBe('MAN-001');
    expect(siguiente(p, '2027', ['MAN-001', 'MAN-007', 'MAN-A1', 'XMAN-099', 'MAN-2027-040'])).toBe('MAN-008');
    expect(siguiente(p, '2027', ['MAN-999'])).toBe('MAN-1000');
    expect(siguiente({ ...p, con_anio: true }, '2027', ['MAN-2026-040', 'MAN-2027-002'])).toBe('MAN-2027-003');
  });

  it('cada organización dice cómo son los de cada tipo', async () => {
    const { s, tec, alta, codigos, ajustes, ver, jefe, base } = await taller();
    expect((await alta()).status).toBe(400);
    const patron = { tipo: 'manual', prefijo: 'man-', cifras: 3 };
    expect((await codigos(patron, tec)).status).toBe(403);
    expect((await codigos({ ...patron, prefijo: 'MAN1' })).status).toBe(400);
    expect((await codigos({ ...patron, cifras: 9 })).status).toBe(400);
    expect((await codigos(patron)).status).toBe(200);
    expect((await ajustes()).codigos).toMatchObject([{ tipo: 'manual', siguiente: 'MAN-001' }]);
    const uno = await cuerpo(await alta());
    expect(uno.codigo).toBe('MAN-001');
    expect((await cuerpo(await alta({ codigo: 'MAN-005' }))).codigo).toBe('MAN-005');
    expect((await alta({ codigo: 'MAN-005' })).status).toBe(409);
    expect((await alta({ tipo: 'plano' })).status).toBe(400);
    // El código que tuvo un documento no se da a otro.
    const seis = await cuerpo(await alta());
    await s.request('PUT', `/api/documentos/${seis.id}`, {
      as: jefe,
      body: { ...base, codigo: 'OTRO', version: (await ver(seis.id)).version },
    });
    expect((await cuerpo(await alta())).codigo).toBe('MAN-007');
    await codigos({ tipo: 'manual' });
    expect((await alta()).status).toBe(400);
  });

  it('dos altas a la vez no se quedan con el mismo', async () => {
    const { alta, codigos } = await taller();
    await codigos({ tipo: 'manual', prefijo: 'MAN-' });
    const todas = await Promise.all([alta(), alta(), alta()]);
    expect(todas.map((r) => r.status)).toEqual([201, 201, 201]);
    expect((await Promise.all(todas.map(cuerpo))).map((x) => x.codigo).sort()).toEqual([
      'MAN-001',
      'MAN-002',
      'MAN-003',
    ]);
  });
});

describe('datos propios', () => {
  it('se comprueban según lo que son', async () => {
    const { alta, dato, ver } = await taller();
    const numero = (await dato({ nombre: 'Páginas', clase: 'numero' })).id;
    const fecha = (await dato({ nombre: 'Comprado', clase: 'fecha' })).id;
    const sino = (await dato({ nombre: 'Original', clase: 'si_no' })).id;
    const otro = (await dato({ nombre: 'Sustituye a', clase: 'documento' })).id;
    expect((await dato({ nombre: 'páginas', clase: 'texto' })).status).toBe(409);
    expect((await dato({ nombre: 'Sala', clase: 'lista', opciones: ['A'] })).status).toBe(400);
    const con = (campo_id: number, valor: string, codigo = 'X') => alta({ codigo, datos: [{ campo_id, valor }] });
    expect((await con(numero, 'doce')).status).toBe(400);
    expect((await con(fecha, '31/02/2027')).status).toBe(400);
    expect((await con(sino, 'quizá')).status).toBe(400);
    expect((await con(otro, '999')).status).toBe(400);
    const a = await cuerpo(await con(numero, '12,5', 'A'));
    expect((await ver(a.id)).datos).toMatchObject([{ nombre: 'Páginas', valor: '12.5' }]);
    const b = await cuerpo(await con(otro, String(a.id), 'B'));
    expect((await ver(b.id)).datos).toMatchObject([{ otro_id: a.id, otro: 'A · Manual' }]);
  });

  it('lo obligatorio se pide al guardar o al enviar, y lo antiguo no se pierde', async () => {
    const { s, jefe, base, alta, dato, ver, ajustes } = await taller();
    const sala = (await dato({ nombre: 'Sala', clase: 'lista', opciones: ['A', 'B'], cuando: 'ficha' })).id;
    const nota = (await dato({ nombre: 'Nota', clase: 'texto', cuando: 'aprobar', tipo: 'manual' })).id;
    expect((await alta({ codigo: 'X' })).status).toBe(400);
    expect((await alta({ codigo: 'P', tipo: 'plano', datos: [{ campo_id: sala, valor: 'B' }] })).status).toBe(201);
    const { id } = await cuerpo(await alta({ codigo: 'X', datos: [{ campo_id: sala, valor: 'A' }] }));
    await s.db.prepare("UPDATE documento_revisiones SET contenido = 'Texto' WHERE documento_id = ?").bind(id).run();
    const enviar = async () =>
      s.request('POST', `/api/documentos/${id}/enviar`, { as: jefe, body: { version: (await ver(id)).version } });
    const r = await enviar();
    expect(r.status).toBe(409);
    expect(await r.text()).toContain('Nota');

    // La lista cambia: lo que ya estaba puesto sigue valiendo, pero no se puede poner de nuevo.
    await s.request('PUT', `/api/documentos/ajustes/campos/${sala}`, {
      as: jefe,
      body: { nombre: 'Sala', opciones: ['B', 'C'], cuando: 'ficha' },
    });
    expect((await ajustes()).campos[0]).toMatchObject({ opciones: ['B', 'C'], version: 2 });
    const cambiar = async (datos?: object[]) =>
      s.request('PUT', `/api/documentos/${id}`, {
        as: jefe,
        body: { ...base, codigo: 'X', version: (await ver(id)).version, ...(datos ? { datos } : {}) },
      });
    const puesta = { campo_id: sala, valor: 'A' };
    expect((await cambiar([puesta, { campo_id: nota, valor: 'Vale' }])).status).toBe(200);
    expect((await alta({ codigo: 'Y', datos: [puesta] })).status).toBe(400);
    expect((await cambiar()).status).toBe(200);
    expect((await ver(id)).datos.map((x) => x.valor)).toEqual(['A', 'Vale']);
    expect((await enviar()).status).toBe(200);

    await s.request('PUT', `/api/documentos/ajustes/campos/${sala}`, {
      as: jefe,
      body: { nombre: 'Sala', opciones: ['B', 'C'], retirado: true },
    });
    expect((await alta({ codigo: 'Z' })).status).toBe(201);
    expect((await ver(id)).datos[0]).toMatchObject({ valor: 'A', retirado: true });
  });
});
