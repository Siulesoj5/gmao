import { describe, expect, it } from 'vitest';
import { createTestServer, type PersonaDePrueba } from '../support/server.ts';

/**
 * Integraciones: un conector se activa por organización con una cuenta técnica; sus eventos se hacen con la ruta de
 * siempre y la misma clave no repite el efecto. Pausar o revocar en una organización no toca a otra. Organización
 * central (1) con dos plantas, Norte y Sur, cada una con su administración y una máquina.
 */
async function preparar() {
  const s = createTestServer();
  const norte = await s.organizacion({ codigo: 'NORTE', nombre: 'Planta Norte' });
  const sur = await s.organizacion({ codigo: 'SUR', nombre: 'Planta Sur' });
  const adminNorte = await s.persona({ rol: 'administrador', organizacion_id: norte, nombre: 'Admin Norte' });
  const jefaNorte = await s.persona({ rol: 'responsable', organizacion_id: norte, nombre: 'Jefa Norte' });
  const adminSur = await s.persona({ rol: 'administrador', organizacion_id: sur, nombre: 'Admin Sur' });
  const jefeSur = await s.persona({ rol: 'responsable', organizacion_id: sur, nombre: 'Jefe Sur' });
  const tornoNorte = await s.maquina({ codigo: 'N-TORNO', organizacion_id: norte });
  const tornoSur = await s.maquina({ codigo: 'S-TORNO', organizacion_id: sur });
  const punto = await s.api('POST', '/api/puntos', {
    as: jefaNorte,
    body: { activo_id: tornoNorte, nombre: 'Vibración', magnitud: 'VIBV', valor_alerta: 2.8, valor_alarma: 4.5 },
  });
  return { s, norte, sur, adminNorte, jefaNorte, adminSur, jefeSur, tornoNorte, tornoSur, punto: punto.data.id };
}
type S = Awaited<ReturnType<typeof preparar>>['s'];

/** Una cuenta técnica y su integración de sensores; devuelve con qué cabeceras manda eventos. */
async function sensores(s: S, admin: PersonaDePrueba, responsable: PersonaDePrueba, avisos = true) {
  const cuenta = await s.api('POST', '/api/cuentas-tecnicas', {
    as: admin,
    body: { nombre: 'Monitorización', finalidad: 'Medidas y alarmas', rol: 'tecnico', responsable_id: responsable.id },
  });
  const i = await s.api('POST', '/api/integraciones', {
    as: admin,
    body: { conector: 'sensores', nombre: 'SCADA', cuenta_id: cuenta.data.id, configuracion: { avisos } },
  });
  expect(i.status).toBe(201);
  return { id: i.data.id, cuenta: cuenta.data.id, credencial: { authorization: `Bearer ${cuenta.data.credencial}` } };
}
const enviar = (s: S, headers: Record<string, string>, body: Record<string, unknown>) =>
  s.request('POST', '/api/integraciones/eventos', { headers, body });
const avisosDe = async (s: S, activo: number) =>
  s.db
    .prepare("SELECT COUNT(*) AS n FROM ordenes WHERE activo_id = ? AND tipo = 'correctiva'")
    .bind(activo)
    .first<number>('n');

describe('eventos de una integración', () => {
  it('una alarma repetida tras un corte abre un solo aviso, y se cuentan los intentos', async () => {
    const { s, adminNorte, jefaNorte, tornoNorte } = await preparar();
    const { id, credencial } = await sensores(s, adminNorte, jefaNorte);
    const alarma = {
      clave: 'scada-0001',
      tipo: 'alarma',
      datos: { maquina: 'n-torno', mensaje: 'Temperatura alta', gravedad: 2 },
    };
    const primero = await enviar(s, credencial, alarma);
    expect(primero.status).toBe(201);
    expect(await primero.json()).toMatchObject({ estado: 'hecho', intentos: 1, repetido: false });
    const segundo = await enviar(s, credencial, alarma);
    expect(segundo.status).toBe(200);
    expect(await segundo.json()).toMatchObject({ estado: 'hecho', intentos: 2, repetido: true });
    expect(await avisosDe(s, tornoNorte)).toBe(1);
    // El aviso es solo un aviso: nadie lo ha planificado ni se ha actuado sobre la máquina.
    const aviso = await s.db
      .prepare('SELECT estado, prioridad, titulo FROM ordenes WHERE activo_id = ?')
      .bind(tornoNorte)
      .first();
    expect(aviso).toEqual({ estado: 'aviso', prioridad: 2, titulo: 'SCADA: Temperatura alta' });
    const eventos = await s.api('GET', '/api/integraciones/{id}/eventos', { as: adminNorte, params: { id } });
    expect(eventos.data).toHaveLength(1);
    expect(eventos.data[0]).toMatchObject({ clave: 'scada-0001', intentos: 2, estado: 'hecho' });
    // La misma clave con otros datos no se acepta.
    expect((await enviar(s, credencial, { ...alarma, datos: { ...alarma.datos, mensaje: 'Otra' } })).status).toBe(409);
  });

  it('un evento que falla queda en error y se puede reenviar con la misma clave hasta que sale', async () => {
    const { s, adminNorte, jefaNorte, tornoNorte } = await preparar();
    const { credencial } = await sensores(s, adminNorte, jefaNorte);
    const alarma = { clave: 'scada-0002', tipo: 'alarma', datos: { maquina: 'N-NUEVA', mensaje: 'Presión baja' } };
    const fallo = await enviar(s, credencial, alarma);
    expect(fallo.status).toBe(422);
    expect(await fallo.json()).toMatchObject({ estado: 'error', intentos: 1 });
    await s.db.prepare("UPDATE activos SET codigo = 'N-NUEVA' WHERE id = ?").bind(tornoNorte).run();
    const bien = await enviar(s, credencial, alarma);
    expect(await bien.json()).toMatchObject({ estado: 'hecho', intentos: 2 });
    expect(await avisosDe(s, tornoNorte)).toBe(1);
  });

  it('una medida se apunta en su punto; sin «abrir avisos», una alarma se apunta sin efecto', async () => {
    const { s, adminNorte, jefaNorte, tornoNorte, punto } = await preparar();
    const { credencial } = await sensores(s, adminNorte, jefaNorte, false);
    const m = await enviar(s, credencial, { clave: 'm-1', tipo: 'medida', datos: { punto, valor: 1.2 } });
    expect(await m.json()).toMatchObject({ estado: 'hecho' });
    expect(await s.db.prepare('SELECT valor FROM lecturas WHERE punto_id = ?').bind(punto).first('valor')).toBe(1.2);
    const a = await enviar(s, credencial, {
      clave: 'a-1',
      tipo: 'alarma',
      datos: { maquina: 'N-TORNO', mensaje: 'Ruido' },
    });
    expect(await a.json()).toMatchObject({ estado: 'sin_efecto' });
    expect(await avisosDe(s, tornoNorte)).toBe(0);
  });

  it('solo admite los eventos y datos de su conector; una persona no manda eventos', async () => {
    const { s, adminNorte, jefaNorte } = await preparar();
    const { credencial } = await sensores(s, adminNorte, jefaNorte);
    expect((await enviar(s, credencial, { clave: 'x-1', tipo: 'parar_maquina', datos: {} })).status).toBe(400);
    expect((await enviar(s, credencial, { clave: 'x-2', tipo: 'medida', datos: { punto: 1 } })).status).toBe(400);
    expect(
      (await enviar(s, credencial, { clave: 'con espacios', tipo: 'medida', datos: { punto: 1, valor: 1 } })).status,
    ).toBe(400);
    expect(
      (await s.request('POST', '/api/integraciones/eventos', { as: jefaNorte, body: { clave: 'x-3', tipo: 'medida' } }))
        .status,
    ).toBe(403);
  });

  it('una alarma no llega a máquinas de otra organización', async () => {
    const { s, adminNorte, jefaNorte, tornoSur } = await preparar();
    const { credencial } = await sensores(s, adminNorte, jefaNorte);
    const r = await enviar(s, credencial, {
      clave: 'z-1',
      tipo: 'alarma',
      datos: { maquina: 'S-TORNO', mensaje: 'Ruido' },
    });
    expect(r.status).toBe(422);
    expect(await avisosDe(s, tornoSur)).toBe(0);
  });
});

describe('estado de una integración', () => {
  it('pausada rechaza eventos hasta que se reanuda; revocada deja sin valor su credencial', async () => {
    const { s, adminNorte, jefaNorte, punto } = await preparar();
    const { id, credencial } = await sensores(s, adminNorte, jefaNorte);
    const estado = (estado: string, motivo = 'Mantenimiento del SCADA') =>
      s.request('POST', `/api/integraciones/${id}/estado`, { as: adminNorte, body: { estado, motivo } });
    expect(
      (await s.request('POST', `/api/integraciones/${id}/estado`, { as: adminNorte, body: { estado: 'pausada' } }))
        .status,
    ).toBe(400);
    expect((await estado('pausada')).status).toBe(200);
    expect((await enviar(s, credencial, { clave: 'p-1', tipo: 'medida', datos: { punto, valor: 1 } })).status).toBe(
      409,
    );
    expect((await estado('activa')).status).toBe(200);
    expect((await enviar(s, credencial, { clave: 'p-1', tipo: 'medida', datos: { punto, valor: 1 } })).status).toBe(
      201,
    );
    expect((await estado('revocada', 'Se cambia de sistema')).status).toBe(200);
    expect((await enviar(s, credencial, { clave: 'p-2', tipo: 'medida', datos: { punto, valor: 1 } })).status).toBe(
      401,
    );
    expect((await s.request('GET', '/api/yo', { headers: credencial })).status).toBe(401);
    expect((await estado('activa')).status).toBe(409);
  });

  it('pausar o revocar la de Norte no afecta a la de Sur, y cada una solo ve las suyas', async () => {
    const { s, adminNorte, jefaNorte, adminSur, jefeSur } = await preparar();
    const n = await sensores(s, adminNorte, jefaNorte);
    const sur = await sensores(s, adminSur, jefeSur);
    await s.api('POST', '/api/integraciones/{id}/estado', {
      as: adminNorte,
      params: { id: n.id },
      body: { estado: 'revocada', motivo: 'Baja del sistema' },
    });
    const r = await enviar(s, sur.credencial, {
      clave: 's-1',
      tipo: 'alarma',
      datos: { maquina: 'S-TORNO', mensaje: 'Ruido' },
    });
    expect(r.status).toBe(201);
    expect((await s.api('GET', '/api/integraciones', { as: adminSur })).data.map((i) => i.id)).toEqual([sur.id]);
    expect(
      (
        await s.request('POST', `/api/integraciones/${n.id}/estado`, {
          as: adminSur,
          body: { estado: 'pausada', motivo: 'x' },
        })
      ).status,
    ).toBe(404);
    expect((await s.request('GET', `/api/integraciones/${n.id}/eventos`, { as: adminSur })).status).toBe(404);
  });
});

describe('activar un conector', () => {
  it('pide una cuenta técnica activa de la organización, con los permisos del conector y sin otra integración', async () => {
    const { s, adminNorte, jefaNorte, adminSur, jefeSur } = await preparar();
    const alta = (as: PersonaDePrueba, body: Record<string, unknown>) =>
      s.request('POST', '/api/integraciones', { as, body: { conector: 'sensores', nombre: 'SCADA', ...body } });
    const operador = await s.api('POST', '/api/cuentas-tecnicas', {
      as: adminNorte,
      body: { nombre: 'Lector', finalidad: 'Lecturas', rol: 'operador', responsable_id: jefaNorte.id },
    });
    // Al rol operador le falta apuntar medidas.
    const sinPermiso = await alta(adminNorte, { cuenta_id: operador.data.id });
    expect(sinPermiso.status).toBe(400);
    expect(((await sinPermiso.json()) as { error: string }).error).toContain('preventivo.medir');
    // Una persona no es una cuenta técnica, ni vale la de otra organización.
    expect((await alta(adminNorte, { cuenta_id: jefaNorte.id })).status).toBe(400);
    const deSur = await sensores(s, adminSur, jefeSur);
    expect((await alta(adminNorte, { cuenta_id: deSur.cuenta })).status).toBe(400);
    expect((await alta(adminNorte, { conector: 'nada', cuenta_id: deSur.cuenta })).status).toBe(400);
    const n = await sensores(s, adminNorte, jefaNorte);
    expect((await alta(adminNorte, { cuenta_id: n.cuenta })).status).toBe(409);
    // Una persona sin gestión de usuarios no ve ni activa integraciones.
    expect((await s.request('GET', '/api/integraciones', { as: jefaNorte })).status).toBe(403);
    expect((await s.request('GET', '/api/integraciones/catalogo', { as: jefaNorte })).status).toBe(403);
  });

  it('el catálogo dice canal, versión, eventos y permisos; el alta avisa de los permisos que sobran', async () => {
    const { s, adminNorte, jefaNorte } = await preparar();
    const catalogo = (await s.api('GET', '/api/integraciones/catalogo', { as: adminNorte })).data;
    expect(catalogo[0]).toMatchObject({ clave: 'sensores', canal: 'eventos', version: 1 });
    expect(catalogo[0]!.eventos.map((e) => e.tipo)).toEqual(['medida', 'alarma']);
    const cuenta = await s.api('POST', '/api/cuentas-tecnicas', {
      as: adminNorte,
      body: { nombre: 'Monitorización', finalidad: 'Medidas', rol: 'tecnico', responsable_id: jefaNorte.id },
    });
    const i = await s.api('POST', '/api/integraciones', {
      as: adminNorte,
      body: { conector: 'sensores', nombre: 'SCADA', cuenta_id: cuenta.data.id },
    });
    expect(i.data.permisos_de_mas).toContain('ordenes.ejecutar');
    expect(i.data.permisos_de_mas).not.toContain('preventivo.medir');
  });
});
