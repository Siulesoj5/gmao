import { describe, expect, it } from 'vitest';
import { lunesDe } from '../../../apps/server/src/features/inicio/domain/pantalla.ts';
import { createTestServer } from '../support/server.ts';

const DATOS = { nombre: 'Nave 1', bloques: ['cifras', 'paradas', 'averias', 'hoy'] as const, ubicacion_id: null };

async function taller() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador', nombre: 'Jefa Secreta' });
  await s.maquina({ codigo: 'TOR-1' });
  await s.maquina({ codigo: 'FRE-2' });
  const crear = async (body: Record<string, unknown> = DATOS, as = admin) =>
    s.request('POST', '/api/pantallas', { as, body });
  const ver = (codigo: string) => s.request('GET', '/api/pantalla', { headers: { authorization: `Bearer ${codigo}` } });
  const nueva = async (body?: Record<string, unknown>) =>
    (await (await crear(body)).json()) as { id: number; codigo: string };
  return { s, admin, crear, ver, nueva };
}

describe('pantallas del taller', () => {
  it('se abre con su enlace, sin cuenta, y solo enseña máquinas y cifras', async () => {
    const { s, admin, ver, nueva } = await taller();
    await s.api('POST', '/api/ordenes', {
      as: admin,
      body: { activo_id: 1, titulo: 'Texto reservado', tipo: 'correctiva', prioridad: 1, maquina_parada: true },
    });
    const { codigo } = await nueva();
    const r = await ver(codigo);
    expect(r.status).toBe(200);
    const texto = await r.text();
    expect(texto).not.toMatch(/Texto reservado|Jefa Secreta/);
    const d = JSON.parse(texto) as Record<string, unknown>;
    expect(d.cifras).toEqual({ maquinas: 2, paradas: 1, abiertas: 1, atrasadas: 0, terminadas: 0 });
    expect(d.paradas).toMatchObject([{ codigo: 'TOR-1' }]);
    expect(d.averias).toMatchObject([{ codigo: 'TOR-1', prioridad: 1 }]);
    expect(d.hoy).toEqual([]);
    // El código no abre nada más, y no se guarda tal cual.
    const otra = await s.request('GET', '/api/ordenes', { headers: { authorization: `Bearer ${codigo}` } });
    expect(otra.status).toBe(401);
    expect(await s.db.prepare('SELECT codigo_hash FROM pantallas').first('codigo_hash')).not.toBe(codigo);
    expect(await s.db.prepare('SELECT ultimo_uso FROM pantallas').first('ultimo_uso')).not.toBeNull();
  });

  it('solo sale lo elegido y solo las máquinas del sitio, con lo que cuelga de él', async () => {
    const { s, ver, nueva } = await taller();
    await s.db.batch([
      s.db.prepare("INSERT INTO ubicaciones (id, nombre, organizacion_id) VALUES (901, 'Nave', 1)"),
      s.db.prepare("INSERT INTO ubicaciones (id, nombre, padre_id, organizacion_id) VALUES (902, 'Línea', 901, 1)"),
      s.db.prepare("UPDATE activos SET ubicacion_id = 902, estado = 'parada' WHERE codigo = 'FRE-2'"),
      s.db.prepare("UPDATE activos SET estado = 'parada' WHERE codigo = 'TOR-1'"),
    ]);
    const { codigo } = await nueva({ ...DATOS, bloques: ['paradas'], ubicacion_id: 901 });
    const d = (await (await ver(codigo)).json()) as { cifras: unknown; paradas: { codigo: string }[] };
    expect(d.cifras).toBeNull();
    expect(d.paradas.map((x) => x.codigo)).toEqual(['FRE-2']);
  });

  it('apagada, con otro enlace, borrada o con la organización archivada, deja de verse', async () => {
    const { s, admin, ver, nueva } = await taller();
    const { id, codigo } = await nueva();
    const cambiar = (encendida: boolean) =>
      s.request('PUT', `/api/pantallas/${id}`, { as: admin, body: { ...DATOS, encendida } });
    await cambiar(false);
    expect((await ver(codigo)).status).toBe(401);
    await cambiar(true);
    expect((await ver(codigo)).status).toBe(200);
    const r = await s.request('POST', `/api/pantallas/${id}/codigo`, { as: admin });
    const nuevo = ((await r.json()) as { codigo: string }).codigo;
    expect((await ver(codigo)).status).toBe(401);
    expect((await ver(nuevo)).status).toBe(200);
    await s.db.prepare("UPDATE organizaciones SET estado = 'archivada' WHERE id = 1").run();
    expect((await ver(nuevo)).status).toBe(401);
    await s.db.prepare("UPDATE organizaciones SET estado = 'activa' WHERE id = 1").run();
    expect((await s.request('DELETE', `/api/pantallas/${id}`, { as: admin })).status).toBe(200);
    expect((await ver(nuevo)).status).toBe(401);
    expect((await ver('x')).status).toBe(401);
  });

  it('las prepara quien administra, cada organización las suyas', async () => {
    const { s, crear, nueva } = await taller();
    const resp = await s.persona({ rol: 'responsable' });
    expect((await crear(DATOS, resp)).status).toBe(403);
    expect((await crear({ ...DATOS, bloques: [] })).status).toBe(400);
    expect((await crear({ ...DATOS, bloques: ['costes'] })).status).toBe(400);
    expect((await crear({ ...DATOS, ubicacion_id: 99 })).status).toBe(400);
    const { id } = await nueva();
    const org = await s.organizacion({ codigo: 'SUR', nombre: 'Sur' });
    const otra = await s.persona({ rol: 'administrador', organizacion_id: org });
    expect((await s.request('DELETE', `/api/pantallas/${id}`, { as: otra })).status).toBe(404);
    expect((await s.api('GET', '/api/pantallas', { as: otra })).data).toEqual([]);
  });

  it('la semana empieza en lunes', () => {
    // El 1 de enero de 2027 es viernes y el 3, domingo.
    expect(['2027-01-01', '2027-01-03', '2027-01-04'].map(lunesDe)).toEqual(['2026-12-28', '2026-12-28', '2027-01-04']);
  });
});
