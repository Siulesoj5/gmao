import { describe, expect, it } from 'vitest';
import { olvidarClaves } from '../../../apps/server/src/shared/repetidas.ts';
import { createTestServer, type PersonaDePrueba } from '../support/server.ts';

const CLAVE = 'clave-de-prueba-0001';

async function preparar() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const rep = await s.api('POST', '/api/almacen/repuestos', {
    as: jefe,
    body: { codigo: '6205', descripcion: 'Rodamiento 6205', familia: 'ROD' },
  });
  const gen = await s.db.prepare("SELECT id FROM almacenes WHERE codigo = 'GEN'").first<{ id: number }>();
  const entrada = (o: { cantidad?: number; clave?: string; as?: PersonaDePrueba } = {}) =>
    s.request('POST', '/api/almacen/movimientos', {
      as: o.as ?? jefe,
      headers: { 'idempotency-key': o.clave ?? CLAVE },
      body: { tipo: 'entrada', repuesto_id: rep.data.id, almacen_id: gen!.id, cantidad: o.cantidad ?? 5, precio: 2 },
    });
  const existencias = async () =>
    (await s.api('GET', '/api/almacen/repuestos/{id}', { as: jefe, params: { id: rep.data.id } })).data.existencias;
  return { s, jefe, entrada, existencias };
}

describe('peticiones repetidas', () => {
  it('la misma entrada de almacén enviada dos veces suma una vez y devuelve la misma respuesta', async () => {
    const { entrada, existencias } = await preparar();
    const primera = await entrada();
    const segunda = await entrada();
    expect(segunda.status).toBe(primera.status);
    expect(primera.ok).toBe(true);
    expect(segunda.headers.get('idempotencia')).toBe('repetida');
    expect(await segunda.json()).toEqual(await primera.json());
    expect(await existencias()).toBe(5);
  });

  it('dos a la vez suman una vez', async () => {
    const { entrada, existencias } = await preparar();
    const rs = await Promise.all([entrada(), entrada()]);
    expect(rs.filter((r) => r.ok).length).toBeGreaterThanOrEqual(1);
    expect(await existencias()).toBe(5);
  });

  it('con otra clave, o de otra persona, es otra operación', async () => {
    const { s, entrada, existencias } = await preparar();
    const otra = await s.persona({ rol: 'responsable' });
    await entrada();
    expect((await entrada({ clave: 'clave-de-prueba-0002' })).ok).toBe(true);
    expect((await entrada({ as: otra })).ok).toBe(true);
    expect(await existencias()).toBe(15);
  });

  it('la misma clave con otra petición se rechaza, y una clave mal escrita también', async () => {
    const { entrada, existencias } = await preparar();
    await entrada();
    expect((await entrada({ cantidad: 6 })).status).toBe(422);
    expect((await entrada({ clave: 'corta' })).status).toBe(400);
    expect(await existencias()).toBe(5);
  });

  it('lo que se rechazó se puede corregir y volver a enviar con la misma clave', async () => {
    const { entrada, existencias } = await preparar();
    expect((await entrada({ cantidad: -1 })).status).toBe(400);
    expect((await entrada()).ok).toBe(true);
    expect(await existencias()).toBe(5);
  });

  it('si no se sabe cómo acabó la primera, no se repite: pide comprobarlo', async () => {
    const { s, entrada, existencias } = await preparar();
    await entrada();
    await s.db.prepare('UPDATE claves_peticion SET estado = NULL, respuesta = NULL').run();
    const r = await entrada();
    expect(r.status).toBe(409);
    expect(r.headers.get('idempotencia')).toBe('en-curso');
    expect(await existencias()).toBe(5);
  });

  it('no guarda nada de las rutas de cuentas y credenciales', async () => {
    const { s } = await preparar();
    const admin = await s.persona({ rol: 'administrador' });
    await s.request('POST', '/api/yo/verificar', {
      as: admin,
      headers: { 'idempotency-key': CLAVE },
      body: { contrasena: admin.password },
    });
    expect(await s.db.prepare('SELECT COUNT(*) AS n FROM claves_peticion').first('n')).toBe(0);
  });

  it('las claves se olvidan al pasar un día', async () => {
    const { s, entrada } = await preparar();
    await entrada();
    await olvidarClaves(s.db);
    expect(await s.db.prepare('SELECT COUNT(*) AS n FROM claves_peticion').first('n')).toBe(1);
    await s.db.prepare("UPDATE claves_peticion SET creada = datetime('now', '-25 hours')").run();
    await olvidarClaves(s.db);
    expect(await s.db.prepare('SELECT COUNT(*) AS n FROM claves_peticion').first('n')).toBe(0);
  });
});
