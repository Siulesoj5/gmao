import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

const PDF = btoa('%PDF-1.4\n%%EOF\n');
const TABLA = {
  columnas: [
    { texto: 'Temperatura', tipo: 'numero', unidad: '', maximo: 80 },
    { texto: 'Holgura', tipo: 'bien' },
    { texto: 'Notas', tipo: 'texto' },
  ],
  puntos: [{ texto: 'Rodamiento 1' }, { texto: 'Rodamiento 2' }],
};

async function taller(pasos: object[]) {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-01' });
  const cuerpo = (tareas: object[]) => ({ codigo: 'G-1', nombre: 'Husillo', tareas: tareas as never });
  const gama = (tareas: object[]) => s.api('POST', '/api/gamas', { as: jefe, body: cuerpo(tareas) });
  const gama_id = (await gama(pasos)).data.id;
  const orden = async () => {
    const body = { activo_id: torno, tipo: 'preventiva', titulo: 'Revisar', asignado_id: tec.id, gama_id };
    const { id } = (await s.api('POST', '/api/ordenes', { as: jefe, body: body as never })).data;
    await accion(id, 'iniciar');
    return id;
  };
  const accion = (id: number, accion: string, mas: object = {}) =>
    s.request('POST', `/api/ordenes/${id}/acciones`, { as: tec, body: { accion, ...mas } });
  const terminar = (id: number) => accion(id, 'terminar', { trabajo_realizado: 'Revisado', horas_trabajo: 1 });
  const ver = async (id: number) => (await s.api('GET', '/api/ordenes/{id}', { as: jefe, params: { id } })).data.tareas;
  const donde = async (id: number, paso: number) => ({ id, tarea: (await ver(id))[paso - 1]!.id });
  const contestar = async (id: number, paso: number, body: object) =>
    s.api('PUT', '/api/ordenes/{id}/tareas/{tarea}', { as: tec, params: await donde(id, paso), body });
  const firmar = async (as: { id: number }, id: number, paso: number, body: object) =>
    s.api('POST', '/api/ordenes/{id}/tareas/{tarea}/firma', {
      ...{ as: as as typeof jefe, params: await donde(id, paso), body },
    });
  return { s, jefe, tec, torno, gama_id, gama, cuerpo, orden, accion, terminar, ver, donde, contestar, firmar };
}

const fila = (n: number | null, punto: string, valor: number | null, holgura: string, nota = '') => ({
  ...{ fila: n, punto },
  casillas: [
    { columna: 1, valor },
    { columna: 2, texto: holgura },
    { columna: 3, texto: nota },
  ],
});

describe('pasos que se rellenan como una tabla', () => {
  it('la gama numera filas y columnas, y los números no cambian al moverlas ni se vuelven a dar', async () => {
    const t = await taller([{ texto: 'Rodamientos', tipo: 'tabla', tabla: TABLA }]);
    const params = { id: t.gama_id };
    const ver = async () => (await t.s.api('GET', '/api/gamas/{id}', { as: t.jefe, params })).data.tareas[0]!.tabla!;
    const antes = await ver();
    expect(antes.columnas.map((c) => [c.id, c.texto])).toEqual([
      [1, 'Temperatura'],
      [2, 'Holgura'],
      [3, 'Notas'],
    ]);
    expect(antes.puntos.map((p) => p.id)).toEqual([4, 5]);
    // Se quita el segundo, se le cambia el nombre al primero y se añade otro delante.
    const tabla = { ...antes, puntos: [{ texto: 'Motor' }, { id: 4, texto: 'Rodamiento delantero' }] };
    const body = t.cuerpo([{ texto: 'Rodamientos', tipo: 'tabla', tabla }]);
    expect((await t.s.api('PUT', '/api/gamas/{id}', { as: t.jefe, params, body })).status).toBe(200);
    expect((await ver()).puntos).toEqual([
      { id: 6, texto: 'Motor' },
      { id: 4, texto: 'Rodamiento delantero' },
    ]);
    const mal = async (x: object) =>
      expect((await t.gama([{ texto: 'X', tipo: 'tabla', tabla: x }])).status, JSON.stringify(x)).toBe(400);
    await mal({});
    await mal({ columnas: [{ texto: 'Notas', tipo: 'texto' }] });
    await mal({ columnas: [{ texto: 'A' }, { texto: 'a' }] });
    await mal({ columnas: [{ texto: 'A', minimo: 5, maximo: 1 }] });
    await mal({ columnas: [{ texto: 'A', unidad: 'inventada' }] });
  });

  it('se guarda a medias, no se termina hasta que está entera y una medida fuera la deja mal', async () => {
    const t = await taller([{ texto: 'Rodamientos', tipo: 'tabla', tabla: TABLA }]);
    const id = await t.orden();
    const media = await t.contestar(id, 1, { filas: [fila(4, '', 62.5, 'Bien', 'Suena algo'), fila(5, '', null, '')] });
    expect([media.status, media.data.resultado]).toEqual([200, '']);
    expect((await t.ver(id))[0]!.filas).toHaveLength(1);
    expect((await t.terminar(id)).status).toBe(409);
    expect((await t.contestar(id, 1, { filas: [fila(9, '', 1, 'Bien')] })).status).toBe(400);
    expect((await t.contestar(id, 1, { filas: [fila(4, '', 1, 'Regular')] })).status).toBe(400);
    expect((await t.contestar(id, 1, { resultado: 'ok' })).data.resultado).toBe('');
    const buena = { filas: [fila(4, '', 80, 'Bien'), fila(5, '', 20, 'Bien')] };
    expect((await t.contestar(id, 1, buena)).data.resultado).toBe('ok');
    const mala = { filas: [fila(4, '', 62.5, 'Bien', 'Suena algo'), fila(5, '', 80.5, 'Bien')] };
    expect((await t.contestar(id, 1, mala)).data.resultado).toBe('mal');
    const params = await t.donde(id, 1);
    const r = await t.s.api('POST', '/api/ordenes/{id}/tareas/{tarea}/queda', {
      ...{ as: t.tec, params, body: { queda: 'orden' } },
    });
    const otra = (await t.s.api('GET', '/api/ordenes/{id}', { as: t.jefe, params: { id: r.data.orden_id! } })).data;
    expect(otra.descripcion).toContain('Rodamiento 2, Temperatura: 80,5');
    expect(otra.descripcion).not.toContain('Rodamiento 1');
    expect((await t.terminar(id)).status).toBe(200);
    const e = (await t.s.api('GET', '/api/ordenes/{id}/expediente', { as: t.jefe, params: { id } })).data;
    const medido = e.apartados.find((a) => a.clave === 'tablas')!;
    expect(medido.filas).toHaveLength(5);
    expect(medido.filas).toContainEqual(['Rodamientos', 'Rodamiento 2', 'Temperatura', 80.5, null, 80, '', '', 'Mal']);
  });

  it('sin puntos, las filas las pone quien la rellena', async () => {
    const t = await taller([{ texto: 'Muestras', tipo: 'tabla', tabla: { ...TABLA, puntos: [] } }]);
    const id = await t.orden();
    const poner = (...filas: object[]) => t.contestar(id, 1, { filas });
    expect((await poner(fila(null, '', 3, 'Bien'))).status).toBe(400);
    expect((await poner(fila(null, 'A', 3, 'Bien'), fila(null, 'a', 3, 'Bien'))).status).toBe(400);
    expect((await poner(fila(null, 'A', 3, 'Bien'), fila(null, '', null, ''))).data.resultado).toBe('ok');
    expect((await poner(fila(null, 'A', 3, 'Mal'), fila(null, 'B', 4, 'Bien'))).data.resultado).toBe('mal');
    expect((await t.contestar(id, 1, { resultado: 'na' })).data.resultado).toBe('na');
    expect((await t.ver(id))[0]!.filas).toEqual([]);
  });

  it('una orden cerrada antes de que hubiera tablas sigue coincidiendo con lo que se guardó al cerrarla', async () => {
    const t = await taller([{ texto: 'Mirar' }]);
    const id = await t.orden();
    await t.contestar(id, 1, { resultado: 'ok' });
    await t.terminar(id);
    await t.s.request('POST', `/api/ordenes/${id}/acciones`, { as: t.jefe, body: { accion: 'cerrar' } });
    await t.s.db.prepare("UPDATE orden_sellos SET huellas = json_remove(huellas, '$.tablas')").run();
    const e = (await t.s.api('GET', '/api/ordenes/{id}/expediente', { as: t.jefe, params: { id } })).data;
    expect(e.sello).not.toBeNull();
    expect(e.apartados.filter((a) => a.cambiado)).toEqual([]);
  });
});

describe('pasos que piden un archivo', () => {
  it('no valen sin él', async () => {
    const t = await taller([{ texto: 'Informe del laboratorio', tipo: 'archivo' }]);
    const id = await t.orden();
    expect((await t.contestar(id, 1, { resultado: 'ok' })).status).toBe(409);
    expect((await t.contestar(id, 1, { resultado: 'mal' })).status).toBe(400);
    const { tarea } = await t.donde(id, 1);
    const subido = await t.s.api('POST', '/api/adjuntos', {
      as: t.tec,
      body: {
        ...{ entidad: 'orden', entidad_id: id, tarea_id: tarea },
        ...{ nombre: 'informe.pdf', tipo: 'application/pdf', datos: PDF },
      },
    });
    expect(subido.status).toBe(201);
    expect((await t.ver(id))[0]).toMatchObject({ archivos: 1, fotos: 0 });
    expect((await t.contestar(id, 1, { resultado: 'ok' })).status).toBe(200);
    // Si luego se borra, vuelve a faltar.
    const params = { id: subido.data.id };
    await t.s.api('DELETE', '/api/adjuntos/{id}', { as: t.tec, params });
    const r = await t.terminar(id);
    expect([r.status, await r.text()]).toEqual([409, expect.stringContaining('Informe del laboratorio')]);
  });
});

describe('pasos que se firman', () => {
  const PASOS = [{ texto: 'Probar la máquina' }, { texto: 'Se entrega bien', tipo: 'firma', firma_otro: true }];

  it('firma quien no hace el trabajo, cuando lo de antes está hecho, y solo esa persona quita su firma', async () => {
    const t = await taller(PASOS);
    const id = await t.orden();
    const si = { conforme: true };
    expect((await t.firmar(t.jefe, id, 2, si)).status).toBe(409);
    await t.contestar(id, 1, { resultado: 'ok' });
    expect((await t.firmar(t.tec, id, 2, si)).status).toBe(403);
    expect((await t.contestar(id, 2, { resultado: 'ok' })).status).toBe(400);
    expect((await t.contestar(id, 2, { resultado: 'na' })).status).toBe(400);
    const consulta = await t.s.persona({ rol: 'consulta' });
    expect((await t.firmar(consulta, id, 2, si)).status).toBe(403);
    // Quien usa las máquinas no ve las órdenes de los demás.
    const ajeno = await t.s.persona({ rol: 'operador' });
    expect([403, 404]).toContain((await t.firmar(ajeno, id, 2, si)).status);
    expect((await t.firmar(t.jefe, id, 2, { conforme: false })).status).toBe(400);
    expect((await t.terminar(id)).status).toBe(409);
    expect((await t.firmar(t.jefe, id, 2, si)).status).toBe(200);
    expect((await t.ver(id))[1]).toMatchObject({ resultado: 'ok', respuesta: 'Conforme', usuario_id: t.jefe.id });
    expect((await t.firmar(t.jefe, id, 2, si)).status).toBe(409);
    expect((await t.firmar(t.tec, id, 2, { quitar: true })).status).toBe(403);
    expect((await t.firmar(t.jefe, id, 2, { quitar: true })).status).toBe(200);
    expect((await t.firmar(t.jefe, id, 2, { conforme: false, nota: 'Vibra al frenar' })).status).toBe(200);
    expect((await t.ver(id))[1]).toMatchObject({ resultado: 'mal', respuesta: 'No conforme: Vibra al frenar' });
  });

  it('si cambia algo de lo firmado, la firma se quita; lo de después no cuenta', async () => {
    const t = await taller([...PASOS, { texto: 'Recoger' }]);
    const id = await t.orden();
    await t.contestar(id, 1, { resultado: 'ok' });
    await t.firmar(t.jefe, id, 2, { conforme: true });
    await t.contestar(id, 3, { resultado: 'ok' });
    expect((await t.ver(id))[1]!.resultado).toBe('ok');
    await t.contestar(id, 1, { resultado: 'mal' });
    expect((await t.ver(id))[1]).toMatchObject({ resultado: '', respuesta: '', usuario_id: null });
    expect((await t.terminar(id)).status).toBe(409);
  });
});
