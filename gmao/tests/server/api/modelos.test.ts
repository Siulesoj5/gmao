import { describe, expect, it } from 'vitest';
import { createTestServer, type TestServer } from '../support/server.ts';

const claseId = async (s: TestServer, codigo: string) =>
  (await s.db.prepare('SELECT id FROM tax_clases WHERE codigo = ?').bind(codigo).first<{ id: number }>())!.id;

const repuesto = async (s: TestServer, codigo: string) =>
  (await s.db
    .prepare("INSERT INTO repuestos (codigo, descripcion, unidad) VALUES (?, ?, 'ud') RETURNING id")
    .bind(codigo, `Repuesto ${codigo}`)
    .first<{ id: number }>())!.id;

const ficha = { criticidad: 'B', estado: 'servicio' } as const;

async function escenario() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const clase_id = await claseId(s, 'CMZ');
  const correa = await repuesto(s, 'COR-1');
  const modelo = {
    fabricante: 'Haas',
    nombre: 'VF-2',
    clase_id,
    potencia_kw: 22.4,
    valor_reposicion: 60000,
    repuestos: [{ repuesto_id: correa, cantidad: 2 }],
    planes: [{ titulo: 'Engrase de guías', frecuencia_tipo: 'horas' as const, frecuencia_valor: 500 }],
  };
  return { s, jefe, clase_id, correa, modelo };
}

describe('modelos de máquina', () => {
  it('una máquina nueva hereda fabricante, clase, repuestos y planes de su modelo', async () => {
    const { s, jefe, clase_id, correa, modelo } = await escenario();
    const m = await s.api('POST', '/api/modelos', { as: jefe, body: modelo });
    expect(m.status).toBe(201);
    const { data } = await s.api('POST', '/api/activos', {
      as: jefe,
      body: { ...ficha, codigo: 'CM-01', nombre: 'Centro 1', modelo_id: m.data.id },
    });
    const a = await s.api('GET', '/api/activos/{id}', { as: jefe, params: { id: data.id } });
    expect(a.data).toMatchObject({ fabricante: 'Haas', modelo: 'VF-2', clase_id, modelo_id: m.data.id });
    const planes = await s.db
      .prepare('SELECT titulo, frecuencia_valor, ultima_fecha FROM planes WHERE activo_id = ?')
      .bind(data.id)
      .all<{ titulo: string; frecuencia_valor: number; ultima_fecha: string }>();
    expect(planes.results).toHaveLength(1);
    expect(planes.results[0]).toMatchObject({ titulo: 'Engrase de guías', frecuencia_valor: 500 });
    const usados = await s.db
      .prepare('SELECT repuesto_id, cantidad FROM repuestos_activos WHERE activo_id = ?')
      .bind(data.id)
      .all();
    expect(usados.results).toEqual([{ repuesto_id: correa, cantidad: 2 }]);
    // Repetirlo no duplica nada.
    const otra = await s.api('POST', '/api/activos/{id}/modelo', { as: jefe, params: { id: data.id } });
    expect(otra.data).toEqual({ repuestos: 0, planes: 0 });
  });

  it('las máquinas que ya lo tenían escrito se unen, y al cambiar el modelo cambia su nombre pero no sus planes', async () => {
    const { s, jefe, clase_id, modelo } = await escenario();
    const vieja = await s.api('POST', '/api/activos', {
      as: jefe,
      body: { ...ficha, codigo: 'CM-02', nombre: 'Centro 2', clase_id, fabricante: 'HAAS ', modelo: 'vf-2' },
    });
    const m = await s.api('POST', '/api/modelos', { as: jefe, body: modelo });
    const params = { id: m.data.id };
    expect((await s.api('GET', '/api/modelos', { as: jefe })).data[0]).toMatchObject({ maquinas: 1, clase_id });
    const leer = async () =>
      (await s.api('GET', '/api/activos/{id}', { as: jefe, params: { id: vieja.data.id } })).data;
    expect(await leer()).toMatchObject({ modelo_id: m.data.id, modelo: 'VF-2', fabricante: 'Haas' });

    await s.api('PUT', '/api/modelos/{id}', {
      as: jefe,
      params,
      body: { fabricante: 'Haas', nombre: 'VF-2SS', clase_id },
    });
    expect(await leer()).toMatchObject({ modelo: 'VF-2SS' });
    // Lo que no se manda no se toca, y unir una máquina no le pone planes por su cuenta.
    const d = await s.api('GET', '/api/modelos/{id}', { as: jefe, params });
    expect(d.data.repuestos).toHaveLength(1);
    expect(d.data.planes).toHaveLength(1);
    const n = await s.db.prepare('SELECT COUNT(*) AS n FROM planes').first<{ n: number }>();
    expect(n!.n).toBe(0);
    const puesto = await s.api('POST', '/api/activos/{id}/modelo', { as: jefe, params: { id: vieja.data.id } });
    expect(puesto.data).toEqual({ repuestos: 1, planes: 1 });
    expect((await s.request('DELETE', `/api/modelos/${m.data.id}`, { as: jefe })).status).toBe(409);
  });

  it('no se repite, no se elige uno de baja y solo lo cambia quien lleva las máquinas', async () => {
    const { s, jefe, clase_id, modelo } = await escenario();
    const m = await s.api('POST', '/api/modelos', { as: jefe, body: modelo });
    const repetido = await s.request('POST', '/api/modelos', {
      as: jefe,
      body: { fabricante: 'haas', nombre: 'vf-2', clase_id },
    });
    expect(repetido.status).toBe(409);
    await s.api('PUT', '/api/modelos/{id}', {
      as: jefe,
      params: { id: m.data.id },
      body: { fabricante: 'Haas', nombre: 'VF-2', clase_id, activo: false },
    });
    const alta = await s.request('POST', '/api/activos', {
      as: jefe,
      body: { ...ficha, codigo: 'X', nombre: 'X', modelo_id: m.data.id },
    });
    expect(alta.status).toBe(400);
    const operador = await s.persona({ rol: 'operador' });
    expect((await s.request('POST', '/api/modelos', { as: operador, body: modelo })).status).toBe(403);
    expect((await s.request('DELETE', `/api/modelos/${m.data.id}`, { as: jefe })).status).toBe(200);
  });
});
