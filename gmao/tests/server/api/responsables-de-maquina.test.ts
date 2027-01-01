import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

/** Quién responde de cada máquina, cómo se compró y qué pasa si se repite el número de serie. */
async function preparar() {
  const s = await createTestServer();
  const jefe = await s.persona({ rol: 'responsable', nombre: 'Rosa' });
  const mecanico = await s.persona({ rol: 'tecnico', nombre: 'Luis' });
  const produccion = await s.persona({ rol: 'operador', nombre: 'Marta' });
  const quien = await s.persona({ rol: 'operador', nombre: 'Ana' });
  const crear = (codigo: string, mas: Record<string, unknown> = {}) =>
    s.request('POST', '/api/activos', {
      as: jefe,
      body: { codigo, nombre: 'Torno', clase_id: clase, criticidad: 'B', estado: 'servicio', ...mas },
    });
  const base = await s.maquina({ codigo: 'BASE-1' });
  const clase = await s.db.prepare('SELECT clase_id FROM activos WHERE id = ?').bind(base).first<number>('clase_id');
  const ficha = async (id: number) => (await s.api('GET', '/api/activos/{id}', { as: jefe, params: { id } })).data;
  const avisosDe = async (id: number) =>
    (await s.db.prepare('SELECT tipo, texto FROM notificaciones WHERE usuario_id = ?').bind(id).all()).results;
  return { s, jefe, mecanico, produccion, quien, crear, ficha, avisosDe };
}
const idDe = async (r: { json(): Promise<unknown> }) => ((await r.json()) as { id: number }).id;
const errorDe = async (r: { json(): Promise<unknown> }) => ((await r.json()) as { error: string }).error;

describe('quién responde de cada máquina', () => {
  it('guarda a las dos personas y la compra, y quien no manda esos datos no los borra', async () => {
    const { s, jefe, mecanico, produccion, crear, ficha } = await preparar();
    const id = await idDe(
      await crear('TOR-1', {
        ...{ responsable_id: mecanico.id, operativo_id: produccion.id },
        ...{ titularidad: 'leasing', fecha_compra: '2020-03-01', coste_compra: 42000 },
      }),
    );
    const f = await ficha(id);
    expect(f).toMatchObject({ responsable: 'Luis', operativo: 'Marta', titularidad: 'leasing', coste_compra: 42000 });
    const antes = { codigo: f.codigo, nombre: 'Torno nuevo', clase_id: f.clase_id };
    expect((await s.request('PUT', `/api/activos/${id}`, { as: jefe, body: antes })).status).toBe(200);
    expect(await ficha(id)).toMatchObject({ nombre: 'Torno nuevo', responsable: 'Luis', fecha_compra: '2020-03-01' });
    expect((await crear('TOR-2', { titularidad: 'robada' })).status).toBe(400);
  });

  it('no deja poner a alguien de otra organización', async () => {
    const { s, crear } = await preparar();
    const otra = await s.organizacion();
    const ajeno = await s.persona({ rol: 'tecnico', nombre: 'Ajeno', organizacion_id: otra });
    expect((await crear('TOR-1', { responsable_id: ajeno.id })).status).toBe(400);
  });

  it('avisa a quien la mantiene de cada avería, y a quien responde de su uso si queda parada', async () => {
    const { s, jefe, mecanico, produccion, quien, crear, avisosDe } = await preparar();
    const id = await idDe(await crear('TOR-1', { responsable_id: mecanico.id, operativo_id: produccion.id }));
    const avisar = (titulo: string, maquina_parada: boolean) =>
      s.request('POST', '/api/ordenes', {
        as: quien,
        body: { activo_id: id, tipo: 'correctiva', titulo, maquina_parada },
      });
    expect((await avisar('Hace ruido', false)).status).toBe(201);
    expect(await avisosDe(mecanico.id)).toHaveLength(1);
    expect(await avisosDe(produccion.id)).toHaveLength(0);
    expect((await avisar('No arranca', true)).status).toBe(201);
    expect(await avisosDe(mecanico.id)).toHaveLength(2);
    expect(await avisosDe(produccion.id)).toEqual([
      { tipo: 'averia_urgente', texto: 'Avería en TOR-1, que está parada: No arranca' },
    ]);
    // A quien planifica ya le llega la avería urgente: aunque la máquina sea suya, es un solo aviso.
    await s.db.prepare('UPDATE activos SET responsable_id = ? WHERE id = ?').bind(jefe.id, id).run();
    const habia = (await avisosDe(jefe.id)).length;
    await avisar('Echa humo', true);
    expect(await avisosDe(jefe.id)).toHaveLength(habia + 1);
  });
});

describe('número de serie repetido', () => {
  it('pide decir por qué, y con el motivo lo guarda', async () => {
    const { s, jefe, crear, ficha } = await preparar();
    const serie = { fabricante: 'Pinacho', numero_serie: 'SN-77' };
    expect((await crear('TOR-1', serie)).status).toBe(201);
    const r = await crear('TOR-2', { ...serie, fabricante: 'PINACHO' });
    expect(r.status).toBe(409);
    expect(await errorDe(r)).toContain('TOR-1 tiene el mismo número de serie');
    // De otro fabricante, el número puede coincidir.
    expect((await crear('TOR-3', { ...serie, fabricante: 'Geminis' })).status).toBe(201);
    const id = await idDe(await crear('TOR-2', { ...serie, serie_motivo: 'La placa es de la línea entera' }));
    const f = await ficha(id);
    expect(f.serie_motivo).toBe('La placa es de la línea entera');
    const quitar = { codigo: 'TOR-2', nombre: 'Torno', clase_id: f.clase_id, ...serie, serie_motivo: '' };
    expect((await s.request('PUT', `/api/activos/${id}`, { as: jefe, body: quitar })).status).toBe(409);
  });

  it('tampoco entra repetido desde una hoja', async () => {
    const { s, jefe, crear } = await preparar();
    await crear('TOR-1', { fabricante: 'Pinacho', numero_serie: 'SN-77' });
    const clase = await s.db
      .prepare('SELECT k.nombre FROM activos a JOIN tax_clases k ON k.id = a.clase_id LIMIT 1')
      .first<string>('nombre');
    const fila = { nombre: 'Torno', clase, fabricante: 'Pinacho' };
    const r = await s.request('POST', '/api/importar/activos', {
      as: jefe,
      body: {
        validar: true,
        filas: [
          { ...fila, codigo: 'H-1', numero_serie: 'SN-77' },
          { ...fila, codigo: 'H-2', numero_serie: 'SN-78', titularidad: 'Propia' },
          { ...fila, codigo: 'H-3', numero_serie: 'SN-78' },
        ],
      },
    });
    const { errores } = (await r.json()) as { errores: { fila: number; error: string }[] };
    expect(errores).toHaveLength(2);
  });
});
