import { describe, expect, it } from 'vitest';
import { cookieFrom, createTestServer, type PersonaDePrueba } from '../support/server.ts';

type S = ReturnType<typeof createTestServer>;

async function preparar() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador', nombre: 'Admin' });
  const norte = await s.organizacion({ nombre: 'Norte', codigo: 'NORTE' });
  await s.maquina({ codigo: 'TOR-N', organizacion_id: norte });
  return { s, admin, norte };
}

async function entrarEn(s: S, p: PersonaDePrueba, organizacion_id: number): Promise<string> {
  const res = await s.request('PUT', '/api/organizacion-activa', { as: p, body: { organizacion_id } });
  expect(res.status).toBe(200);
  return `${p.cookie}; ${cookieFrom(res, 'gmao_organizacion')}`;
}

const crear = (s: S, admin: PersonaDePrueba, id: number, ambito?: string) =>
  s.request('POST', `/api/organizaciones/${id}/entornos-prueba`, {
    as: admin,
    body: ambito === undefined ? {} : { ambito },
  });

describe('ámbitos de entorno', () => {
  it('un entorno dice para qué es, y lo que cuelga de él es del mismo ámbito', async () => {
    const { s, admin, norte } = await preparar();
    const r = await crear(s, admin, norte, 'preproduccion');
    expect(r.status).toBe(201);
    const id = ((await r.json()) as { id: number }).id;
    const cookie = await entrarEn(s, admin, id);
    const yo = await s.api('GET', '/api/yo', { cookie });
    expect(yo.data.organizacion).toMatchObject({
      id,
      nombre: 'Norte (preproducción)',
      entorno: 'prueba',
      ambito: 'preproduccion',
    });
    expect(yo.data.organizaciones.find((o) => o.id === norte)).toMatchObject({
      entorno: 'produccion',
      ambito: 'produccion',
    });
    // Sin decirlo, «pruebas».
    const otro = ((await (await crear(s, admin, norte)).json()) as { id: number }).id;
    const fila = (oid: number) =>
      s.db.prepare('SELECT entorno, ambito_entorno FROM organizaciones WHERE id = ?').bind(oid).first();
    expect(await fila(otro)).toEqual({ entorno: 'prueba', ambito_entorno: 'pruebas' });
    // Una planta dentro del entorno de preproducción es de preproducción.
    const hija = await s.api('POST', '/api/organizaciones', {
      as: admin,
      body: { codigo: 'PRE-HIJA', nombre: 'Hija', padre_id: id },
    });
    expect(hija.status).toBe(201);
    expect(await fila(hija.data.id)).toEqual({ entorno: 'prueba', ambito_entorno: 'preproduccion' });
    const a = await s.db
      .prepare(
        "SELECT detalle FROM auditoria WHERE accion = 'entorno_prueba.copia' AND organizacion_id = ? ORDER BY id LIMIT 1",
      )
      .bind(norte)
      .first<string>('detalle');
    expect(a).toContain('(Preproducción)');
  });

  it('producción no es un ámbito de prueba, y la base no deja mezclarlos', async () => {
    const { s, admin, norte } = await preparar();
    expect((await crear(s, admin, norte, 'produccion')).status).toBe(400);
    expect((await crear(s, admin, norte, 'cualquiera')).status).toBe(400);
    await expect(
      s.db.prepare("UPDATE organizaciones SET ambito_entorno = 'formacion' WHERE id = ?").bind(norte).run(),
    ).rejects.toThrow('El ámbito no cuadra');
    await expect(
      s.db
        .prepare(
          "INSERT INTO organizaciones (codigo, nombre, entorno, ambito_entorno) VALUES ('X', 'X', 'produccion', 'simulacion')",
        )
        .run(),
    ).rejects.toThrow('El ámbito no cuadra');
  });

  it('una credencial de un entorno que no es de producción no hace nada real', async () => {
    const { s, admin, norte } = await preparar();
    const id = ((await (await crear(s, admin, norte, 'simulacion')).json()) as { id: number }).id;
    const cookie = await entrarEn(s, admin, id);
    const responsable = await s.persona({ rol: 'responsable', organizacion_id: id });
    const cuenta = await s.api('POST', '/api/cuentas-tecnicas', {
      cookie,
      body: {
        nombre: 'Simulador',
        finalidad: 'Mandar lecturas simuladas',
        rol: 'administrador',
        responsable_id: responsable.id,
      },
    });
    expect(cuenta.status).toBe(201);
    const headers = { authorization: `Bearer ${cuenta.data.credencial}` };
    const yo = await s.request('GET', '/api/yo', { headers });
    const datos = (await yo.json()) as { organizacion: { id: number; ambito: string }; permisos: string[] };
    expect(datos.organizacion).toMatchObject({ id, ambito: 'simulacion' });
    // Aunque su rol sea de administración, en un entorno que no es de producción no tiene permisos centrales.
    expect(datos.permisos).not.toContain('ajustes.gestionar');
    // No puede pasar a la organización real.
    const cambiar = await s.request('PUT', '/api/organizacion-activa', { headers, body: { organizacion_id: norte } });
    expect(cambiar.status).not.toBe(200);
    // No puede informar de copias de producción ni de nada de la instalación.
    const copia = await s.request('POST', '/api/copias/registro', {
      headers,
      body: { operacion: 'crear', resultado: 'bien', entorno: 'produccion' },
    });
    expect(copia.status).toBe(403);
    // Lo que da de alta se queda en la simulación.
    const alta = await s.request('POST', '/api/activos', {
      headers,
      body: { codigo: 'SIM-1', nombre: 'Máquina simulada', clase_id: 1 },
    });
    expect(alta.status).toBe(201);
    const reales = await s.db
      .prepare("SELECT COUNT(*) AS n FROM activos WHERE organizacion_id = ? AND codigo = 'SIM-1'")
      .bind(norte)
      .first<number>('n');
    expect(reales).toBe(0);
    expect(await s.db.prepare('SELECT COUNT(*) AS n FROM copias_registro').first<number>('n')).toBe(0);
  });
});
