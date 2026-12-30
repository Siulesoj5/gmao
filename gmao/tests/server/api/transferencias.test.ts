import { describe, expect, it } from 'vitest';
import { cookieFrom, createTestServer, type PersonaDePrueba } from '../support/server.ts';

/**
 * Transferencias a un entorno de prueba: se simulan con su manifiesto, las aprueba otra persona, se concilian y se
 * pueden deshacer. Siempre de la organización real a su prueba, nunca al revés.
 */
async function preparar() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador', nombre: 'Ana' });
  const otraAdmin = await s.persona({ rol: 'administrador', nombre: 'Berta' });
  const norte = await s.organizacion({ codigo: 'NORTE', nombre: 'Planta Norte' });
  const sur = await s.organizacion({ codigo: 'SUR', nombre: 'Planta Sur' });
  const jefaNorte = await s.persona({ rol: 'responsable', organizacion_id: norte });
  const adminSur = await s.persona({ rol: 'administrador', organizacion_id: sur });
  const torno = await s.maquina({ codigo: 'TOR-N', organizacion_id: norte });
  await s.api('POST', '/api/puntos', {
    as: jefaNorte,
    body: { activo_id: torno, nombre: 'Temperatura', magnitud: 'TEMP', valor_alerta: 60, valor_alarma: 80 },
  });
  const entorno = await s.api('POST', '/api/organizaciones/{id}/entornos-prueba', {
    as: admin,
    params: { id: norte },
    body: {},
  });
  // La copia inicial dice bien cuánto ha copiado de cada cosa.
  expect(entorno.data.copiado).toEqual({
    ubicaciones: 0,
    activos: 1,
    almacenes: 0,
    existencias: 0,
    planes: 0,
    puntos: 1,
  });
  return { s, admin, otraAdmin, norte, sur, jefaNorte, adminSur, prueba: entorno.data.id };
}
type S = Awaited<ReturnType<typeof preparar>>['s'];

const proponer = (s: S, as: PersonaDePrueba, org: number, destino_id: number, motivo = 'Ampliar con la línea 2') =>
  s.request('POST', `/api/organizaciones/${org}/transferencias`, { as, body: { destino_id, motivo } });
const resolver = (s: S, as: PersonaDePrueba, org: number, tid: number, que: string, motivo?: string) =>
  s.request('POST', `/api/organizaciones/${org}/transferencias/${tid}/${que}`, {
    as,
    body: motivo === undefined ? undefined : { motivo },
  });
const codigosEn = async (s: S, org: number) =>
  (
    await s.db
      .prepare('SELECT codigo FROM activos WHERE organizacion_id = ? ORDER BY codigo')
      .bind(org)
      .all<{ codigo: string }>()
  ).results.map((a) => a.codigo);

describe('ampliar un entorno de prueba', () => {
  it('simula sin copiar, la aprueba otra persona, se concilia y no cambia el origen', async () => {
    const { s, admin, otraAdmin, norte, jefaNorte, prueba } = await preparar();
    const nueva = await s.maquina({ codigo: 'FRE-N', organizacion_id: norte });
    await s.api('POST', '/api/puntos', {
      as: jefaNorte,
      body: { activo_id: nueva, nombre: 'Vibración', magnitud: 'VIBV', valor_alerta: 2.8, valor_alarma: 4.5 },
    });
    const propuesta = await proponer(s, admin, norte, prueba);
    expect(propuesta.status).toBe(201);
    const { id, manifiesto } = (await propuesta.json()) as { id: number; manifiesto: Record<string, number> };
    expect(manifiesto).toEqual({ ubicaciones: 0, activos: 1, almacenes: 0, existencias: 0, planes: 0, puntos: 1 });
    // Simular no copia nada.
    expect(await codigosEn(s, prueba)).toEqual([`TOR-N-P${prueba}`]);
    expect((await proponer(s, admin, norte, prueba)).status).toBe(409);

    expect((await resolver(s, admin, norte, id, 'aprobar')).status).toBe(403);
    const hecha = await resolver(s, otraAdmin, norte, id, 'aprobar');
    expect(hecha.status).toBe(200);
    expect(await hecha.json()).toEqual({
      copiado: { ubicaciones: 0, activos: 1, almacenes: 0, existencias: 0, planes: 0, puntos: 1 },
      conciliacion: { coincide: true, encontrado: manifiesto, origen_intacto: true },
    });
    expect(await codigosEn(s, prueba)).toEqual([`FRE-N-P${prueba}`, `TOR-N-P${prueba}`]);
    expect(await codigosEn(s, norte)).toEqual(['FRE-N', 'TOR-N']);
    expect((await resolver(s, otraAdmin, norte, id, 'aprobar')).status).toBe(409);
    // Ya no queda nada nuevo que copiar.
    expect((await proponer(s, admin, norte, prueba)).status).toBe(409);

    const lista = await s.api('GET', '/api/organizaciones/{id}/transferencias', { as: admin, params: { id: norte } });
    expect(lista.data[0]).toMatchObject({ id, estado: 'hecha', propuesta_por: 'Ana', resuelta_por: 'Berta' });
    const auditoria = await s.db
      .prepare("SELECT organizacion_id FROM auditoria WHERE accion LIKE 'transferencia.%' ORDER BY id")
      .all<{ organizacion_id: number }>();
    expect(auditoria.results.map((a) => a.organizacion_id)).toEqual([norte, norte, prueba]);
  });

  it('si cambia lo que se copiaría desde la simulación, no se aprueba: se rechaza y se vuelve a simular', async () => {
    const { s, admin, otraAdmin, norte, prueba } = await preparar();
    await s.maquina({ codigo: 'FRE-N', organizacion_id: norte });
    const { id } = (await (await proponer(s, admin, norte, prueba)).json()) as { id: number };
    await s.maquina({ codigo: 'PRE-N', organizacion_id: norte });
    expect((await resolver(s, otraAdmin, norte, id, 'aprobar')).status).toBe(409);
    expect((await resolver(s, otraAdmin, norte, id, 'rechazar', '')).status).toBe(400);
    expect((await resolver(s, otraAdmin, norte, id, 'rechazar', 'Hay máquinas nuevas')).status).toBe(200);
    expect(await codigosEn(s, prueba)).toEqual([`TOR-N-P${prueba}`]);
    const otra = (await (await proponer(s, admin, norte, prueba)).json()) as { manifiesto: { activos: number } };
    expect(otra.manifiesto.activos).toBe(2);
  });

  it('se deshace mientras nadie haya trabajado con lo copiado', async () => {
    const { s, admin, otraAdmin, norte, prueba } = await preparar();
    await s.maquina({ codigo: 'FRE-N', organizacion_id: norte });
    const primera = (await (await proponer(s, admin, norte, prueba)).json()) as { id: number };
    await resolver(s, otraAdmin, norte, primera.id, 'aprobar');
    expect((await resolver(s, admin, norte, primera.id, 'deshacer', 'Era para otra prueba')).status).toBe(200);
    expect(await codigosEn(s, prueba)).toEqual([`TOR-N-P${prueba}`]);
    expect((await resolver(s, admin, norte, primera.id, 'deshacer', 'Otra vez')).status).toBe(409);

    // Con una orden en la máquina copiada ya no se deshace.
    const segunda = (await (await proponer(s, admin, norte, prueba)).json()) as { id: number };
    await resolver(s, otraAdmin, norte, segunda.id, 'aprobar');
    const copia = await s.db
      .prepare('SELECT id FROM activos WHERE organizacion_id = ? AND transferencia_id = ?')
      .bind(prueba, segunda.id)
      .first<number>('id');
    const res = await s.request('PUT', '/api/organizacion-activa', { as: admin, body: { organizacion_id: prueba } });
    const cookie = `${admin.cookie}; ${cookieFrom(res, 'gmao_organizacion')}`;
    const orden = await s.request('POST', '/api/ordenes', {
      cookie,
      body: { activo_id: copia, titulo: 'Ensayo', tipo: 'correctiva', prioridad: 3 },
    });
    expect(orden.status).toBe(201);
    expect((await resolver(s, admin, norte, segunda.id, 'deshacer', 'Ya no hace falta')).status).toBe(409);
    expect(await codigosEn(s, prueba)).toContain(`FRE-N-P${prueba}`);
  });

  it('solo de la real a su propia prueba; otra organización no las ve', async () => {
    const { s, admin, otraAdmin, norte, sur, adminSur, prueba } = await preparar();
    await s.maquina({ codigo: 'FRE-N', organizacion_id: norte });
    expect((await proponer(s, admin, prueba, norte)).status).toBe(409);
    expect((await proponer(s, admin, norte, sur)).status).toBe(409);
    const deSur = await s.api('POST', '/api/organizaciones/{id}/entornos-prueba', {
      as: admin,
      params: { id: sur },
      body: {},
    });
    expect((await proponer(s, admin, norte, deSur.data.id)).status).toBe(409);
    expect((await proponer(s, admin, norte, prueba, '')).status).toBe(400);
    expect((await s.request('GET', `/api/organizaciones/${norte}/transferencias`, { as: adminSur })).status).toBe(404);
    expect((await proponer(s, adminSur, norte, prueba)).status).toBe(404);
    const { id } = (await (await proponer(s, admin, norte, prueba)).json()) as { id: number };
    expect((await resolver(s, adminSur, norte, id, 'aprobar')).status).toBe(404);
    // Ni personas, ni órdenes, ni integraciones llegan a la prueba.
    await resolver(s, otraAdmin, norte, id, 'aprobar');
    const en = (tabla: string) =>
      s.db.prepare(`SELECT COUNT(*) AS n FROM ${tabla} WHERE organizacion_id = ?`).bind(prueba).first<number>('n');
    expect(await en('integraciones')).toBe(0);
    expect(await en('relaciones')).toBe(0);
  });
});
