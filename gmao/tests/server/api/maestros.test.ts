import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

describe('ubicaciones', () => {
  it('el administrador crea el árbol y no se repiten nombres escritos un poco distinto', async () => {
    const s = createTestServer();
    const admin = await s.persona({ rol: 'administrador' });
    const nave = await s.api('POST', '/api/ubicaciones', { as: admin, body: { nombre: 'Nave 1' } });
    expect(nave.status).toBe(201);
    const zona = await s.api('POST', '/api/ubicaciones', {
      as: admin,
      body: { nombre: 'Torneado', padre_id: nave.data.id },
    });
    expect(zona.status).toBe(201);
    for (const nombre of ['nave 1', 'NAVE-1', '  Nave  1 ']) {
      const r = await s.request('POST', '/api/ubicaciones', { as: admin, body: { nombre } });
      expect(r.status, nombre).toBe(409);
    }
    // El mismo nombre sí vale colgando de otro sitio.
    expect((await s.api('POST', '/api/ubicaciones', { as: admin, body: { nombre: 'Torneado' } })).status).toBe(201);
    const lista = await s.api('GET', '/api/ubicaciones', { as: admin });
    expect(lista.data.map((u) => u.ruta)).toContain('Nave 1 › Torneado');
  });

  it('la máquina elige la ubicación de la lista y enseña su ruta; una que no existe no vale', async () => {
    const s = createTestServer();
    const admin = await s.persona({ rol: 'administrador' });
    const jefe = await s.persona({ rol: 'responsable' });
    const nave = await s.api('POST', '/api/ubicaciones', { as: admin, body: { nombre: 'Nave 2' } });
    const zona = await s.api('POST', '/api/ubicaciones', {
      as: admin,
      body: { nombre: 'Fresado', padre_id: nave.data.id },
    });
    const alta = await s.api('POST', '/api/activos', {
      as: jefe,
      body: { codigo: 'FRE-09', nombre: 'Fresadora', clase_id: 2, ubicacion_id: zona.data.id, numero_serie: 'SN-1' },
    });
    expect(alta.status).toBe(201);
    const a = await s.api('GET', '/api/activos/{id}', { as: jefe, params: { id: alta.data.id } });
    expect(a.data).toMatchObject({ ubicacion: 'Nave 2 › Fresado', ubicacion_id: zona.data.id, numero_serie: 'SN-1' });
    const mal = await s.request('POST', '/api/activos', {
      as: jefe,
      body: { codigo: 'FRE-10', nombre: 'Otra', clase_id: 2, ubicacion_id: 999 },
    });
    expect(mal.status).toBe(400);
    // Con máquinas dentro no se borra.
    expect((await s.request('DELETE', `/api/ubicaciones/${zona.data.id}`, { as: admin })).status).toBe(409);
  });

  it('solo el administrador cambia las ubicaciones', async () => {
    const s = createTestServer();
    const jefe = await s.persona({ rol: 'responsable' });
    expect((await s.request('POST', '/api/ubicaciones', { as: jefe, body: { nombre: 'X' } })).status).toBe(403);
    expect((await s.api('GET', '/api/ubicaciones', { as: jefe })).status).toBe(200);
  });
});

describe('tablas maestras sencillas', () => {
  it('el administrador añade una especialidad y se puede asignar a un técnico', async () => {
    const s = createTestServer();
    const admin = await s.persona({ rol: 'administrador' });
    const alta = await s.api('POST', '/api/maestros/{lista}', {
      as: admin,
      params: { lista: 'especialidades' },
      body: { codigo: 'frio', nombre: 'Frío industrial' },
    });
    expect(alta.status).toBe(201);
    const p = await s.api('POST', '/api/usuarios', {
      as: admin,
      body: {
        nombre: 'Ana',
        email: 'ana@ejemplo.org',
        password: 'Contraseña-segura-123',
        rol: 'tecnico',
        especialidad: 'frio',
      },
    });
    expect(p.status).toBe(201);
    const mal = await s.request('POST', '/api/usuarios', {
      as: admin,
      body: {
        nombre: 'Eva',
        email: 'eva@ejemplo.org',
        password: 'Contraseña-segura-123',
        rol: 'tecnico',
        especialidad: 'nada',
      },
    });
    expect(mal.status).toBe(400);
  });

  it('un código usado no se borra, se da de baja; uno sin usar sí se borra', async () => {
    const s = createTestServer();
    const admin = await s.persona({ rol: 'administrador' });
    await s.persona({ rol: 'tecnico', especialidad: 'electrica' });
    const params = { lista: 'especialidades' as const, codigo: 'electrica' };
    expect((await s.request('DELETE', '/api/maestros/especialidades/electrica', { as: admin })).status).toBe(409);
    expect(
      (
        await s.api('PUT', '/api/maestros/{lista}/{codigo}', {
          as: admin,
          params,
          body: { nombre: 'Eléctrica', activo: false },
        })
      ).status,
    ).toBe(200);
    const lista = await s.api('GET', '/api/maestros/{lista}', { as: admin, params: { lista: 'especialidades' } });
    expect(lista.data.filas.find((f) => f.codigo === 'electrica')).toMatchObject({ activo: 0, usos: 1 });
    expect((await s.request('DELETE', '/api/maestros/especialidades/lubricacion', { as: admin })).status).toBe(200);
  });

  it('las magnitudes llevan su unidad y no se repiten nombres', async () => {
    const s = createTestServer();
    const admin = await s.persona({ rol: 'administrador' });
    const params = { lista: 'magnitudes' as const };
    const r = await s.api('POST', '/api/maestros/{lista}', {
      as: admin,
      params,
      body: { codigo: 'PH', nombre: 'pH de la taladrina', detalle: 'pH' },
    });
    expect(r.status).toBe(201);
    const rep = await s.request('POST', '/api/maestros/magnitudes', {
      as: admin,
      body: { codigo: 'TEMP2', nombre: 'temperatura', detalle: '°C' },
    });
    expect(rep.status).toBe(409);
    const lista = await s.api('GET', '/api/maestros/{lista}', { as: admin, params });
    expect(lista.data.detalle).toBe('Unidad');
    expect(lista.data.filas.find((f) => f.codigo === 'PH')?.detalle).toBe('pH');
  });

  it('cualquiera lee las listas; solo el administrador las cambia', async () => {
    const s = createTestServer();
    const op = await s.persona({ rol: 'operador' });
    expect((await s.api('GET', '/api/maestros/{lista}', { as: op, params: { lista: 'familias' } })).status).toBe(200);
    const r = await s.request('POST', '/api/maestros/familias', { as: op, body: { codigo: 'X', nombre: 'X' } });
    expect(r.status).toBe(403);
    expect((await s.request('GET', '/api/maestros/inventada', { as: op })).status).toBe(400);
  });
});

describe('maestro de codificación de averías', () => {
  it('el administrador añade un elemento a una clase y lo da de baja; dado de baja no vale para cerrar', async () => {
    const s = createTestServer();
    const admin = await s.persona({ rol: 'administrador' });
    const tec = await s.persona({ rol: 'tecnico' });
    const sub = await s.db
      .prepare(
        "SELECT s.id FROM tax_subunidades s JOIN tax_clases c ON c.id = s.clase_id WHERE c.codigo = 'TOR' AND s.codigo = 'CAB'",
      )
      .first<{ id: number }>();
    const el = await s.api('POST', '/api/taxonomia/elementos', {
      as: admin,
      body: { subunidad_id: sub!.id, codigo: 'LUN', nombre: 'Luneta', mecanismo_esperado: '2.4' },
    });
    expect(el.status).toBe(201);
    const rep = await s.request('POST', '/api/taxonomia/elementos', {
      as: admin,
      body: { subunidad_id: sub!.id, codigo: 'LU2', nombre: 'luneta' },
    });
    expect(rep.status).toBe(409);

    const torno = await s.maquina();
    const orden = await s.api('POST', '/api/ordenes', {
      as: admin,
      body: { activo_id: torno, titulo: 'Luneta con holgura', asignado_id: tec.id },
    });
    const params = { id: orden.data.id };
    await s.api('POST', '/api/ordenes/{id}/acciones', { as: tec, params, body: { accion: 'iniciar' } });
    await s.api('PUT', '/api/taxonomia/elementos/{id}', {
      as: admin,
      params: { id: el.data.id },
      body: { codigo: 'LUN', nombre: 'Luneta', activo: false },
    });
    const cierre = {
      accion: 'terminar' as const,
      trabajo_realizado: 'Ajuste',
      horas_trabajo: 1,
      horas_parada: 2,
      elemento_id: el.data.id,
      modo: 'PDE',
      mecanismo: '1.3',
      causa: '3.4',
      deteccion: 'CO',
      tipo_reparacion: 'SUS',
    };
    const r = await s.request('POST', `/api/ordenes/${orden.data.id}/acciones`, { as: tec, body: cierre });
    expect(r.status).toBe(400);
    const t = await s.api('GET', '/api/taxonomia', { as: tec });
    const torno2 = t.data.clases.find((c) => c.codigo === 'TOR')!;
    expect(torno2.subunidades.flatMap((x) => x.elementos).find((e) => e.codigo === 'LUN')?.activo).toBe(0);
  });

  it('una clase con máquinas no se borra', async () => {
    const s = createTestServer();
    const admin = await s.persona({ rol: 'administrador' });
    await s.maquina({ clase: 'FRE' });
    const fre = await s.db.prepare("SELECT id FROM tax_clases WHERE codigo = 'FRE'").first<{ id: number }>();
    expect((await s.request('DELETE', `/api/taxonomia/clases/${fre!.id}`, { as: admin })).status).toBe(409);
    const nueva = await s.api('POST', '/api/taxonomia/clases', {
      as: admin,
      body: { codigo: 'LASER', nombre: 'Corte por láser' },
    });
    expect((await s.request('DELETE', `/api/taxonomia/clases/${nueva.data.id}`, { as: admin })).status).toBe(200);
  });
});

describe('parámetros de las personas', () => {
  it('el administrador cambia teléfono, puesto, coste por hora y email, y pone una contraseña temporal', async () => {
    const s = createTestServer();
    const admin = await s.persona({ rol: 'administrador' });
    const tec = await s.persona({ rol: 'tecnico' });
    const params = { id: tec.id };
    const r = await s.api('PATCH', '/api/usuarios/{id}', {
      as: admin,
      params,
      body: { telefono: '600 000 000', puesto: 'Oficial de 1.ª', coste_hora: 28.5, email: 'nuevo@ejemplo.org' },
    });
    expect(r.status).toBe(200);
    const lista = await s.api('GET', '/api/usuarios', { as: admin });
    expect(lista.data.find((p) => p.id === tec.id)).toMatchObject({
      telefono: '600 000 000',
      puesto: 'Oficial de 1.ª',
      coste_hora: 28.5,
      email: 'nuevo@ejemplo.org',
    });
    const c = await s.api('POST', '/api/usuarios/{id}/contrasena', {
      as: admin,
      params,
      body: { password: 'Otra-contraseña-456' },
    });
    expect(c.status).toBe(200);
    // Se cierran sus sesiones: la cookie de antes ya no vale.
    expect((await s.request('GET', '/api/yo', { as: tec })).status).toBe(401);
  });

  it('no se repite el email al cambiarlo', async () => {
    const s = createTestServer();
    const admin = await s.persona({ rol: 'administrador' });
    const a = await s.persona({ rol: 'tecnico' });
    const r = await s.request('PATCH', `/api/usuarios/${a.id}`, { as: admin, body: { email: admin.email } });
    expect(r.status).toBe(409);
  });
});
