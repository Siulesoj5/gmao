import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

const hoy = () => new Date().toISOString().slice(0, 10);

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const otro = await s.persona({ rol: 'tecnico' });
  const base = { titulo: 'Menos paradas', problema: 'Se para mucho', medida: 'Horas paradas al mes', unidad: 'h' };
  const crear = async (b: object = {}) =>
    (
      await s.api('POST', '/api/proyectos', {
        as: jefe,
        body: { ...base, partida: 20, objetivo: 10, responsable_id: tec.id, ...b },
      })
    ).data.id;
  const de = async (id: number, as = jefe) => (await s.api('GET', '/api/proyectos/{id}', { as, params: { id } })).data;
  const cambiar = (id: number, b: object = {}, as = jefe) =>
    s.api('PUT', '/api/proyectos/{id}', {
      ...{ as, params: { id } },
      body: { ...base, partida: 20, objetivo: 10, responsable_id: tec.id, ...b },
    });
  const paso = async (id: number, que: string, as = tec, texto = 'Hecho') =>
    (await s.api('POST', '/api/proyectos/{id}/paso', { as, params: { id }, body: { que, texto } as never })).status;
  const accion = async (proyecto_id: number) =>
    (
      await s.api('POST', '/api/acciones', {
        as: jefe,
        body: { titulo: 'Engrasar', proyecto_id, responsable_id: tec.id },
      })
    ).data.id;
  const hecha = (id: number, estado: 'hecha' | 'pendiente' = 'hecha') =>
    s.api('PUT', '/api/acciones/{id}', { as: tec, params: { id }, body: { estado } });
  const medir = async (id: number, valor: number, as = tec, fecha = hoy()) =>
    (await s.api('POST', '/api/proyectos/{id}/medidas', { as, params: { id }, body: { fecha, valor } })).status;
  return { s, jefe, tec, otro, crear, de, cambiar, paso, accion, hecha, medir };
}

describe('proyectos de mejora', () => {
  it('recorre las fases, da otra vuelta y se cierra con lo aprendido', async () => {
    const t = await taller();
    const id = await t.crear();
    expect(await t.de(id)).toMatchObject({ fase: 'planificar', falta: ['encargar alguna acción'], prioridad: 27 });
    expect(await t.paso(id, 'pasar')).toBe(409);
    const a = await t.accion(id);
    expect(await t.paso(id, 'pasar')).toBe(200);
    // Ya no se puede cambiar el objetivo, pero sí el título.
    expect((await t.cambiar(id, { objetivo: 19 })).status).toBe(409);
    expect((await t.cambiar(id, { titulo: 'Otro' })).status).toBe(200);
    expect(await t.paso(id, 'pasar')).toBe(409);
    expect((await t.hecha(a)).status).toBe(200);
    expect(await t.paso(id, 'pasar')).toBe(200);
    expect(await t.medir(id, 18, t.tec, '2020-01-01')).toBe(201);
    expect((await t.de(id)).falta).toHaveLength(1);
    expect(await t.medir(id, 15)).toBe(201);
    expect(await t.de(id)).toMatchObject({ ultimo: 15, logro: 50, falta: [] });
    expect(await t.paso(id, 'cerrar', t.jefe)).toBe(409);
    expect(await t.paso(id, 'pasar')).toBe(200);
    expect(await t.paso(id, 'pasar')).toBe(409);
    expect(await t.paso(id, 'otra_vuelta')).toBe(200);
    // Las acciones de la vuelta anterior no valen para esta.
    expect(await t.de(id)).toMatchObject({ fase: 'planificar', vuelta: 2, falta: ['encargar alguna acción'] });
    const b = await t.accion(id);
    await t.paso(id, 'pasar');
    await t.hecha(b);
    await t.paso(id, 'pasar');
    await t.medir(id, 9);
    await t.paso(id, 'pasar');
    expect(await t.paso(id, 'cerrar')).toBe(403);
    expect(await t.paso(id, 'cerrar', t.jefe, 'Engrasar cada semana')).toBe(200);
    const x = await t.de(id);
    expect(x).toMatchObject({ estado: 'cerrado', aprendido: 'Engrasar cada semana', logro: 110, acciones: 2 });
    expect(x.pasos).toHaveLength(8);
    expect(await t.medir(id, 9)).toBe(409);
    expect((await t.hecha(b, 'pendiente')).status).toBe(409);
    expect((await t.cambiar(id)).status).toBe(409);
  });

  it('DMAIC pide una causa cerrada', async () => {
    const t = await taller();
    const analisis_id = (await t.s.api('POST', '/api/analisis', { as: t.jefe, body: { titulo: 'Causa' } })).data.id;
    const id = await t.crear({ metodo: 'dmaic', partida: null, analisis_id });
    expect(await t.paso(id, 'pasar')).toBe(200);
    expect((await t.de(id)).falta).toEqual(['apuntar cuánto da ahora']);
    expect((await t.cambiar(id, { analisis_id })).status).toBe(200);
    expect(await t.paso(id, 'pasar')).toBe(200);
    expect(await t.paso(id, 'pasar')).toBe(409);
    await t.s.db.prepare("UPDATE analisis SET estado = 'cerrado' WHERE id = ?").bind(analisis_id).run();
    expect(await t.paso(id, 'pasar')).toBe(200);
    expect(await t.paso(id, 'volver')).toBe(200);
    expect((await t.de(id)).fase).toBe('analizar');
  });

  it('avisa a quien lo lleva, y solo lo mueve esa persona o quien planifica', async () => {
    const t = await taller();
    const id = await t.crear();
    const n = await t.s.db.prepare('SELECT enlace FROM notificaciones WHERE usuario_id = ?').bind(t.tec.id).first();
    expect(n).toEqual({ enlace: `/proyectos/${id}` });
    expect(await t.medir(id, 1, t.otro)).toBe(403);
    expect(await t.paso(id, 'volver', t.otro)).toBe(403);
    expect((await t.cambiar(id, {}, t.tec)).status).toBe(403);
    expect(await t.medir(id, 1, t.tec, '2999-01-01')).toBe(400);
    expect((await t.cambiar(id, { objetivo: 20 })).status).toBe(400);
  });

  it('al cancelarlo no quedan acciones pendientes de nadie', async () => {
    const t = await taller();
    const id = await t.crear();
    await t.accion(id);
    expect(await t.paso(id, 'cancelar', t.jefe, 'Se cambia la máquina')).toBe(200);
    expect(await t.de(id)).toMatchObject({ estado: 'cancelado', acciones: 0, acciones_abiertas: 0 });
  });

  it('no se ven los de otra organización', async () => {
    const t = await taller();
    const id = await t.crear();
    await t.s.db.prepare("INSERT INTO organizaciones (id, codigo, nombre) VALUES (77, 'OTRA', 'Otra')").run();
    await t.s.db.prepare('UPDATE proyectos_mejora SET organizacion_id = 77 WHERE id = ?').bind(id).run();
    expect((await t.s.api('GET', '/api/proyectos', { as: t.jefe })).data).toEqual([]);
    expect((await t.s.api('GET', '/api/proyectos/{id}', { as: t.jefe, params: { id } })).status).toBe(404);
  });

  it('no pasa de fase sin entregar lo que pide la organización', async () => {
    const t = await taller();
    const pedir = (texto: string, fase = 'planificar', as = t.jefe) =>
      t.s.api('POST', '/api/proyectos/requisitos', { as, body: { fase: fase as 'planificar', texto } });
    expect((await pedir('Foto', 'planificar', t.tec)).status).toBe(403);
    const foto = (await pedir('Foto de antes')).data.id;
    expect((await pedir('foto de ANTES')).status).toBe(409);
    await pedir('Medida del jefe', 'comprobar');
    const id = await t.crear();
    await t.accion(id);
    expect((await t.de(id)).falta).toEqual(['entregar «Foto de antes»']);
    expect(await t.paso(id, 'pasar')).toBe(409);
    const entregar = (requisito_id: number, as = t.tec) =>
      t.s.api('POST', '/api/proyectos/{id}/entregas', { as, params: { id }, body: { requisito_id, nota: 'Abajo' } });
    expect((await entregar(foto, t.otro)).status).toBe(403);
    expect((await entregar(foto + 1)).status).toBe(400);
    const e = (await entregar(foto)).data.id;
    expect((await entregar(foto)).status).toBe(409);
    const quitar = () =>
      t.s.api('DELETE', '/api/proyectos/{id}/entregas/{entrega}', { as: t.tec, params: { id, entrega: e } });
    expect((await quitar()).status).toBe(200);
    await entregar(foto);
    expect(await t.paso(id, 'pasar')).toBe(200);
    // Se deja de pedir: lo entregado se sigue viendo.
    await t.s.api('DELETE', '/api/proyectos/requisitos/{id}', { as: t.jefe, params: { id: foto } });
    expect((await t.de(id)).entregas).toMatchObject([{ texto: 'Foto de antes', nota: 'Abajo' }]);
    const ajeno = await t.s.persona({ rol: 'responsable', organizacion_id: await t.s.organizacion() });
    expect((await t.s.api('GET', '/api/proyectos/requisitos', { as: ajeno })).data).toEqual([]);
  });

  it('sus archivos los sube quien lo lleva, y al terminar no cambian', async () => {
    const t = await taller();
    const id = await t.crear();
    const subir = (as = t.tec, datos = btoa('%PDF-1.4 a')) =>
      t.s.api('POST', '/api/adjuntos', {
        as,
        body: { entidad: 'proyecto', entidad_id: id, nombre: 'a.pdf', tipo: 'application/pdf', datos },
      });
    expect((await subir(t.otro)).status).toBe(403);
    expect((await subir()).status).toBe(201);
    await t.paso(id, 'cancelar', t.jefe);
    expect((await subir(t.tec, btoa('%PDF-1.4 b'))).status).toBe(409);
  });
});
