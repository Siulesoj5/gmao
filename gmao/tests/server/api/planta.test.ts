import { describe, expect, it } from 'vitest';
import { revisarAvisos } from '../../../apps/server/src/features/notificaciones/infra/revisar.ts';
import { generarPreventivas } from '../../../apps/server/src/features/preventivo/infra/generar.ts';
import { createTestServer, type PersonaDePrueba, type TestServer } from '../support/server.ts';

async function escenario() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const ayudante = await s.persona({ rol: 'tecnico' });
  const op = await s.persona({ rol: 'operador' });
  const torno = await s.maquina({ codigo: 'TOR-01' });
  return { s, admin, jefe, tec, ayudante, op, torno };
}

const estadoActivo = async (s: TestServer, id: number) =>
  (await s.db.prepare('SELECT estado FROM activos WHERE id = ?').bind(id).first<{ estado: string }>())!.estado;

const misAvisos = async (s: TestServer, as: PersonaDePrueba) =>
  (await s.api('GET', '/api/notificaciones', { as })).data;

describe('avisar con la máquina parada', () => {
  it('es urgente, para la máquina, avisa a quien planifica y la máquina vuelve a servicio al terminar', async () => {
    const { s, jefe, tec, op, torno } = await escenario();
    const aviso = await s.api('POST', '/api/ordenes', {
      as: op,
      body: { activo_id: torno, titulo: 'No arranca el cabezal', maquina_parada: true, prioridad: 4 },
    });
    expect(aviso.status).toBe(201);
    const id = aviso.data.id;
    const o = await s.api('GET', '/api/ordenes/{id}', { as: jefe, params: { id } });
    expect(o.data).toMatchObject({ prioridad: 1, maquina_parada: 1, estado: 'aviso' });
    expect(await estadoActivo(s, torno)).toBe('parada');
    const avisos = await misAvisos(s, jefe);
    expect(avisos.sin_leer).toBe(1);
    expect(avisos.lista[0]).toMatchObject({ tipo: 'averia_urgente', enlace: `/ordenes/${id}` });

    // Otra persona va a avisar de lo mismo: ve que ya hay un aviso abierto.
    const abiertas = await s.api('GET', '/api/ordenes/en-maquina/{activo}', { as: op, params: { activo: torno } });
    expect(abiertas.data.map((x) => x.id)).toEqual([id]);

    // Aprobar y asignar de una vez; al técnico le llega el aviso.
    const ap = await s.api('POST', '/api/ordenes/{id}/acciones', {
      as: jefe,
      params: { id },
      body: { accion: 'aprobar', asignado_id: tec.id },
    });
    expect(ap.data.estado).toBe('asignada');
    expect((await misAvisos(s, tec)).lista[0]).toMatchObject({ tipo: 'asignada' });

    await s.api('POST', '/api/ordenes/{id}/acciones', { as: tec, params: { id }, body: { accion: 'iniciar' } });
    const el = await s.db
      .prepare(
        `SELECT e.id FROM tax_elementos e JOIN tax_subunidades su ON su.id = e.subunidad_id
         JOIN tax_clases c ON c.id = su.clase_id WHERE c.codigo = 'TOR' AND su.codigo = 'CAB' AND e.codigo = 'ROD'`,
      )
      .first<{ id: number }>();
    const fin = await s.api('POST', '/api/ordenes/{id}/acciones', {
      as: tec,
      params: { id },
      body: {
        accion: 'terminar',
        trabajo_realizado: 'Cambio de rodamientos',
        horas_trabajo: 1,
        horas_parada: 2,
        elemento_id: el!.id,
        modo: 'VIB',
        mecanismo: '1.2',
        causa: '2',
        deteccion: 'IN',
        tipo_reparacion: 'SUS',
      },
    });
    expect(fin.data.estado).toBe('terminada');
    expect(await estadoActivo(s, torno)).toBe('servicio');
    await s.api('POST', '/api/notificaciones/leidas', { as: jefe, body: {} });
    expect((await misAvisos(s, jefe)).sin_leer).toBe(0);

    // Uno vuelve a no leído; los de otra persona no se tocan; y se puede borrar.
    const [primero] = (await misAvisos(s, jefe)).lista;
    const params = { id: primero!.id };
    await s.api('POST', '/api/notificaciones/{id}/no-leida', { as: jefe, params });
    expect((await misAvisos(s, jefe)).sin_leer).toBe(1);
    expect((await s.api('DELETE', '/api/notificaciones/{id}', { as: tec, params })).status).toBe(404);
    const antes = (await misAvisos(s, jefe)).lista.length;
    expect((await s.api('DELETE', '/api/notificaciones/{id}', { as: jefe, params })).status).toBe(200);
    expect((await misAvisos(s, jefe)).lista.length).toBe(antes - 1);
  });
});

describe('seguridad y permisos de trabajo', () => {
  it('pide confirmar la consignación al empezar y el permiso autorizado', async () => {
    const { s, jefe, tec, torno } = await escenario();
    await s.api('PUT', '/api/activos/{id}/seguridad', {
      as: jefe,
      params: { id: torno },
      body: {
        riesgos: ['ELE', 'ATR'],
        consignacion: 'Seccionador general en OFF y candado personal',
        epis: 'Guantes contra riesgos mecánicos',
      },
    });
    const ficha = await s.api('GET', '/api/activos/{id}', { as: tec, params: { id: torno } });
    expect(ficha.data.riesgos.map((r) => r.codigo).sort()).toEqual(['ATR', 'ELE']);

    const o = await s.api('POST', '/api/ordenes', {
      as: jefe,
      body: { activo_id: torno, titulo: 'Revisar cuadro', tipo: 'mejora', asignado_id: tec.id, permiso: 'electrico' },
    });
    const params = { id: o.data.id };
    const detalle = await s.api('GET', '/api/ordenes/{id}', { as: tec, params });
    expect(detalle.data).toMatchObject({ pide_seguridad: true, permiso: 'electrico', permiso_autorizado: null });
    expect(detalle.data.seguridad.consignacion).toMatch('candado');

    const iniciar = (body: Record<string, unknown>) =>
      s.api('POST', '/api/ordenes/{id}/acciones', { as: tec, params, body: { accion: 'iniciar', ...body } });
    expect((await iniciar({ seguridad: true })).status).toBe(409); // falta el permiso
    expect((await s.api('POST', '/api/ordenes/{id}/permiso', { as: tec, params })).status).toBe(403);
    expect((await s.api('POST', '/api/ordenes/{id}/permiso', { as: jefe, params })).status).toBe(200);
    expect((await iniciar({})).status).toBe(409); // falta confirmar la seguridad
    expect((await iniciar({ seguridad: true })).data.estado).toBe('en_curso');
    const despues = await s.api('GET', '/api/ordenes/{id}', { as: tec, params });
    expect(despues.data.seguridad.confirmada_por).toBe(tec.nombre);
    expect(despues.data.seguridad.permiso_autorizado_por).toBe(jefe.nombre);
  });
});

describe('gamas, checklist, reservas y partes de horas', () => {
  async function conGama() {
    const e = await escenario();
    const { s, jefe } = e;
    const rep = await s.api('POST', '/api/almacen/repuestos', {
      as: jefe,
      body: { codigo: 'FIL-01', descripcion: 'Filtro de aceite', stock_minimo: 1 },
    });
    const gen = await s.db.prepare("SELECT id FROM almacenes WHERE codigo = 'GEN'").first<{ id: number }>();
    await s.api('POST', '/api/almacen/movimientos', {
      as: jefe,
      body: { tipo: 'entrada', repuesto_id: rep.data.id, almacen_id: gen!.id, cantidad: 3, precio: 12 },
    });
    const gama = await s.api('POST', '/api/gamas', {
      as: jefe,
      body: {
        codigo: 'G-ACEITE',
        nombre: 'Cambio de aceite del cabezal',
        horas_estimadas: 1.5,
        tareas: [
          { texto: 'Consignar la máquina' },
          { texto: 'Nivel de aceite tras el cambio', tipo: 'medida', unidad: 'mm', minimo: 20, maximo: 30 },
        ],
        repuestos: [{ repuesto_id: rep.data.id, cantidad: 2 }],
      },
    });
    expect(gama.status).toBe(201);
    return { ...e, rep: rep.data.id, alm: gen!.id, gama: gama.data.id };
  }

  it('la orden copia las tareas y reserva los repuestos; lo reservado ya no está disponible', async () => {
    const { s, jefe, tec, torno, rep, gama } = await conGama();
    const o = await s.api('POST', '/api/ordenes', {
      as: jefe,
      body: { activo_id: torno, titulo: 'Cambio de aceite', tipo: 'preventiva', gama_id: gama, asignado_id: tec.id },
    });
    const d = await s.api('GET', '/api/ordenes/{id}', { as: tec, params: { id: o.data.id } });
    expect(d.data.horas_estimadas).toBe(1.5);
    expect(d.data.tareas.map((t) => t.texto)).toEqual(['Consignar la máquina', 'Nivel de aceite tras el cambio']);
    expect(d.data.reservas).toEqual([expect.objectContaining({ repuesto_id: rep, cantidad: 2, sacada: 0 })]);
    // 3 en el almacén, 2 reservados: queda 1, que es el mínimo, así que toca pedir.
    const r = await s.api('GET', '/api/almacen/repuestos/{id}', { as: jefe, params: { id: rep } });
    expect(r.data).toMatchObject({ existencias: 3, reservado: 2, a_pedir: true });
  });

  it('no se termina con el checklist a medias; las horas son la suma de los partes de cada persona', async () => {
    const { s, jefe, tec, ayudante, torno, gama } = await conGama();
    const o = await s.api('POST', '/api/ordenes', {
      as: jefe,
      body: { activo_id: torno, titulo: 'Cambio de aceite', tipo: 'preventiva', gama_id: gama, asignado_id: tec.id },
    });
    const params = { id: o.data.id };
    await s.api('PUT', '/api/ordenes/{id}/ayudantes', { as: jefe, params, body: { usuarios: [ayudante.id] } });
    await s.api('POST', '/api/ordenes/{id}/acciones', { as: tec, params, body: { accion: 'iniciar' } });
    const terminar = () =>
      s.api('POST', '/api/ordenes/{id}/acciones', {
        as: tec,
        params,
        body: { accion: 'terminar', trabajo_realizado: 'Hecho', horas_trabajo: 9 },
      });
    expect((await terminar()).status).toBe(409);

    const { tareas } = (await s.api('GET', '/api/ordenes/{id}', { as: tec, params })).data;
    const marcar = (i: number, body: Record<string, unknown>, as = tec) =>
      s.api('PUT', '/api/ordenes/{id}/tareas/{tarea}', { as, params: { ...params, tarea: tareas[i]!.id }, body });
    expect((await marcar(0, { resultado: 'ok' })).data.resultado).toBe('ok');
    expect((await marcar(1, { valor: 34 }, ayudante)).data.resultado).toBe('mal'); // fuera de 20–30 mm

    // El ayudante apunta sus horas; el técnico, las suyas.
    expect(
      (await s.api('POST', '/api/ordenes/{id}/partes', { as: ayudante, params, body: { horas: 0.75 } })).status,
    ).toBe(201);
    await s.api('POST', '/api/ordenes/{id}/partes', {
      as: tec,
      params,
      body: { horas: 1.5, comentario: 'Cambio y purga' },
    });
    expect((await terminar()).data.estado).toBe('terminada');
    const fin = await s.api('GET', '/api/ordenes/{id}', { as: jefe, params });
    expect(fin.data.horas_trabajo).toBe(2.25); // 0,75 + 1,5, no las 9 escritas
    expect(fin.data.tareas_hechas).toBe(2);
    // El ayudante ve la orden en «mis órdenes».
    const mias = await s.api('GET', '/api/ordenes', { as: ayudante, query: { mias: '1' } });
    expect(mias.data.map((x) => x.id)).toContain(o.data.id);
  });
});

describe('plan semanal', () => {
  it('programa, estima y asigna; la cartera cuenta las horas pendientes frente a la capacidad', async () => {
    const { s, jefe, tec, torno } = await escenario();
    const crear = (titulo: string) =>
      s.api('POST', '/api/ordenes', { as: jefe, body: { activo_id: torno, titulo, tipo: 'mejora' } });
    const a = await crear('Alinear contrapunto');
    const b = await crear('Limpiar cuadro');
    await s.api('PUT', '/api/ordenes/{id}/planificacion', {
      as: jefe,
      params: { id: a.data.id },
      body: { fecha_programada: '2027-03-02', horas_estimadas: 6, asignado_id: tec.id },
    });
    await s.api('PUT', '/api/ordenes/{id}/planificacion', {
      as: jefe,
      params: { id: b.data.id },
      body: { horas_estimadas: 4 },
    });
    const v = await s.api('POST', '/api/plan/ventanas', {
      as: jefe,
      body: { activo_id: torno, desde: '2027-03-03', hasta: '2027-03-03', motivo: 'Sin pedidos' },
    });
    expect(v.status).toBe(201);
    const p = await s.api('GET', '/api/plan', { as: jefe, query: { desde: '2027-03-01', hasta: '2027-03-05' } });
    expect(p.data.ordenes.find((o) => o.id === a.data.id)).toMatchObject({ asignado_id: tec.id, estado: 'asignada' });
    expect(p.data.ventanas).toHaveLength(1);
    // Quien puede ejecutar órdenes (administrador, responsable y dos técnicos): 4 × 40 h = 160 h;
    // 10 h pendientes → 10 / 160 = 0,0625 ≈ 0,1 semanas.
    expect(p.data.cartera).toMatchObject({
      ordenes: 2,
      horas: 10,
      sin_estimar: 0,
      capacidad_semanal: 160,
      semanas: 0.1,
    });
    expect((await s.api('GET', '/api/plan', { as: tec })).status).toBe(403);
    const asignables = await s.api('GET', '/api/asignables', { as: jefe });
    expect(asignables.data.find((x) => x.id === tec.id)).toMatchObject({ ordenes_abiertas: 1, horas_pendientes: 6 });
  });
});

describe('costes frente al presupuesto', () => {
  it('mano de obra con el coste por hora de cada persona, más repuestos y servicios externos', async () => {
    const { s, admin, jefe, tec, torno } = await escenario();
    await s.api('PATCH', '/api/usuarios/{id}', { as: admin, params: { id: tec.id }, body: { coste_hora: 30 } });
    const o = await s.api('POST', '/api/ordenes', {
      as: jefe,
      body: { activo_id: torno, titulo: 'Reparar', tipo: 'mejora', asignado_id: tec.id },
    });
    const params = { id: o.data.id };
    await s.api('POST', '/api/ordenes/{id}/acciones', { as: tec, params, body: { accion: 'iniciar' } });
    await s.api('POST', '/api/ordenes/{id}/acciones', {
      as: tec,
      params,
      body: { accion: 'terminar', trabajo_realizado: 'Hecho', horas_trabajo: 2, coste_externo: 150 },
    });
    const anio = new Date().getUTCFullYear();
    await s.api('PUT', '/api/costes/presupuestos', { as: jefe, body: { anio, importe: 1200 } });
    expect((await s.api('PUT', '/api/costes/presupuestos', { as: tec, body: { anio, importe: 1 } })).status).toBe(403);
    const c = await s.api('GET', '/api/costes', { as: jefe, query: { anio } });
    // 2 h × 30 €/h = 60 € + 150 € externos = 210 €. Presupuesto 1200 € → (210 − 1200) / 1200 = −82,5 %.
    expect(c.data).toMatchObject({ presupuesto: 1200, real: 210, desviacion_pct: -82.5 });
    expect(c.data.por_tipo.mejora).toMatchObject({ mano_obra: 60, externo: 150, total: 210 });
    expect(c.data.por_mes[0]!.presupuesto).toBe(100);
  });
});

describe('inspecciones obligatorias', () => {
  it('el plan en meses genera la orden, pide el resultado al terminar y avisa antes de que caduque', async () => {
    const { s, jefe, tec, torno } = await escenario();
    const plan = await s.api('POST', '/api/planes', {
      as: jefe,
      body: {
        activo_id: torno,
        titulo: 'Inspección periódica de baja tensión',
        frecuencia_tipo: 'meses',
        frecuencia_valor: 60,
        ultima_fecha: '2022-02-15',
        tipo_inspeccion: 'BT',
      },
    });
    expect(plan.status).toBe(201);
    // Caduca el 2027-02-15: a 30 días se avisa a quien gestiona el preventivo.
    expect(await revisarAvisos(s.db, '2027-01-10')).toBe(0);
    expect(await revisarAvisos(s.db, '2027-01-20')).toBe(1);
    expect(await revisarAvisos(s.db, '2027-01-21')).toBe(1); // se intenta otra vez, pero no se repite
    expect((await misAvisos(s, jefe)).lista.filter((n) => n.tipo === 'inspeccion')).toHaveLength(1);

    expect(await generarPreventivas(s.db, '2027-02-15')).toBe(1);
    const lista = await s.api('GET', '/api/planes', { as: jefe });
    const id = lista.data[0]!.orden_abierta!;
    const o = await s.api('GET', '/api/ordenes/{id}', { as: jefe, params: { id } });
    expect(o.data).toMatchObject({ tipo_inspeccion: 'BT', prioridad: 2 });
    const params = { id };
    await s.api('POST', '/api/ordenes/{id}/acciones', {
      as: jefe,
      params,
      body: { accion: 'asignar', asignado_id: tec.id },
    });
    await s.api('POST', '/api/ordenes/{id}/acciones', { as: tec, params, body: { accion: 'iniciar' } });
    const terminar = (extra: Record<string, unknown>) =>
      s.api('POST', '/api/ordenes/{id}/acciones', {
        as: tec,
        params,
        body: { accion: 'terminar', trabajo_realizado: 'Inspección por OCA', horas_trabajo: 2, ...extra },
      });
    expect((await terminar({})).status).toBe(400);
    expect((await terminar({ resultado_inspeccion: 'favorable' })).data.estado).toBe('terminada');
    const despues = await s.api('GET', '/api/planes', { as: jefe });
    expect(despues.data[0]).toMatchObject({
      ultimo_resultado: 'favorable',
      normativa: expect.stringContaining('REBT'),
    });
  });
});

describe('fotos y documentos', () => {
  const png = btoa(String.fromCharCode(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3));
  it('quien avisa sube una foto; la ve quien puede ver la orden y nadie más', async () => {
    const { s, jefe, op, torno } = await escenario();
    const otro = await s.persona({ rol: 'operador' });
    const o = await s.api('POST', '/api/ordenes', { as: op, body: { activo_id: torno, titulo: 'Fuga de aceite' } });
    const sub = await s.api('POST', '/api/adjuntos', {
      as: op,
      body: { entidad: 'orden', entidad_id: o.data.id, nombre: 'fuga.png', tipo: 'image/png', datos: png },
    });
    expect(sub.status).toBe(201);
    const lista = await s.api('GET', '/api/adjuntos', { as: jefe, query: { entidad: 'orden', id: o.data.id } });
    expect(lista.data).toEqual([expect.objectContaining({ nombre: 'fuga.png', tamano: 11, subido_por: op.nombre })]);
    const archivo = await s.request('GET', `/api/adjuntos/${sub.data.id}`, { as: jefe });
    expect(archivo.headers.get('content-type')).toBe('image/png');
    expect(new Uint8Array(await archivo.arrayBuffer())[0]).toBe(0x89);
    expect((await s.request('GET', `/api/adjuntos/${sub.data.id}`, { as: otro })).status).toBe(404);
    const falso = await s.api('POST', '/api/adjuntos', {
      as: op,
      body: { entidad: 'orden', entidad_id: o.data.id, nombre: 'x.jpg', tipo: 'image/jpeg', datos: png },
    });
    expect(falso.status).toBe(400);
    expect((await s.api('DELETE', '/api/adjuntos/{id}', { as: otro, params: { id: sub.data.id } })).status).toBe(404);
    expect((await s.api('DELETE', '/api/adjuntos/{id}', { as: op, params: { id: sub.data.id } })).status).toBe(200);
  });

  it('guarda la huella, avisa del repetido y no sirve un archivo cambiado por detrás', async () => {
    const { s, jefe, torno } = await escenario();
    const subir = (nombre: string, texto: string) =>
      s.api('POST', '/api/adjuntos', {
        as: jefe,
        body: { entidad: 'activo', entidad_id: torno, nombre, tipo: 'application/pdf', datos: btoa(texto) },
      });
    const sub = await subir('manual.pdf', '%PDF-1.4 abc');
    expect(sub.data.retenido).toBe('');
    const repetido = await subir('copia.pdf', '%PDF-1.4 abc');
    expect(repetido.status).toBe(409);
    expect(JSON.stringify(repetido.data)).toContain('manual.pdf');

    const lista = await s.api('GET', '/api/adjuntos', { as: jefe, query: { entidad: 'activo', id: torno } });
    // printf '%s' '%PDF-1.4 abc' | sha256sum
    expect(lista.data[0]?.huella).toBe('fbbd78ac134cb95d752e79844b9419b78ba99009e8dfac26934b9b0d3b73634c');
    const ruta = `/api/adjuntos/${sub.data.id}`;
    const uno = await s.request('GET', ruta, { as: jefe });
    expect(uno.headers.get('cache-control')).toBe('private, no-cache');
    expect(uno.headers.get('etag')).toBe(`"${lista.data[0]?.huella}"`);

    await s.db.prepare("UPDATE adjuntos SET datos = x'255044462d' WHERE id = ?").bind(sub.data.id).run();
    expect((await s.request('GET', ruta, { as: jefe })).status).toBe(409);
    const alterado = await s.db.prepare("SELECT 1 FROM auditoria WHERE accion = 'adjunto.alterado'").first();
    expect(alterado).not.toBeNull();
  });

  it('retiene un PDF con programas hasta que alguien con permiso lo libera, y anota cada paso', async () => {
    const { s, jefe, op, torno } = await escenario();
    const o = await s.api('POST', '/api/ordenes', { as: op, body: { activo_id: torno, titulo: 'Fuga' } });
    const sub = await s.api('POST', '/api/adjuntos', {
      as: op,
      body: {
        entidad: 'orden',
        entidad_id: o.data.id,
        nombre: 'raro.pdf',
        tipo: 'application/pdf',
        datos: btoa('%PDF-1.4 << /S /JavaScript >>'),
      },
    });
    expect(sub.data.retenido).toBe('lleva programas dentro');
    const params = { id: sub.data.id };
    const ruta = `/api/adjuntos/${sub.data.id}`;
    expect((await s.request('GET', ruta, { as: jefe })).status).toBe(403);
    const liberar = (as: typeof op, motivo: string) =>
      s.api('POST', '/api/adjuntos/{id}/liberar', { as, params, body: { motivo } });
    expect((await liberar(op, 'Es mío')).status).toBe(403);
    expect((await liberar(jefe, ' ')).status).toBe(400);
    expect((await liberar(jefe, 'Es del fabricante')).status).toBe(200);
    expect((await liberar(jefe, 'Otra vez')).status).toBe(409);
    expect((await s.request('GET', ruta, { as: op })).status).toBe(200);

    // Con la orden cerrada, quien lo subió ya no lo quita.
    await s.db.prepare("UPDATE ordenes SET estado = 'cerrada' WHERE id = ?").bind(o.data.id).run();
    expect((await s.api('DELETE', '/api/adjuntos/{id}', { as: op, params })).status).toBe(409);
    expect((await s.api('DELETE', '/api/adjuntos/{id}', { as: jefe, params })).status).toBe(200);
    const pasos = await s.db
      .prepare('SELECT accion FROM auditoria WHERE objeto = ? ORDER BY id')
      .bind(`adjunto:${sub.data.id}`)
      .all<{ accion: string }>();
    expect(pasos.results.map((p) => p.accion)).toEqual(['adjunto.retenido', 'adjunto.liberado', 'adjunto.borrado']);
  });

  it('lo subido antes de guardar huellas se comprueba la primera vez que se abre', async () => {
    const { s, jefe, torno } = await escenario();
    const viejo = await s.db
      .prepare(
        `INSERT INTO adjuntos (entidad, entidad_id, nombre, tipo, tamano, datos)
         VALUES ('activo', ?, 'viejo.pdf', 'application/pdf', 20, CAST('%PDF-1.4 /S /Launch ' AS BLOB)) RETURNING id`,
      )
      .bind(torno)
      .first<{ id: number }>();
    expect((await s.request('GET', `/api/adjuntos/${viejo!.id}`, { as: jefe })).status).toBe(403);
    const lista = await s.api('GET', '/api/adjuntos', { as: jefe, query: { entidad: 'activo', id: torno } });
    expect(lista.data[0]?.retenido).toBe('intenta abrir otros programas');
    expect(lista.data[0]?.huella).toHaveLength(64);
  });
});

describe('rondas de medida', () => {
  it('una ronda ordena los puntos y dice a cuántos les toca medida', async () => {
    const { s, jefe, tec, torno } = await escenario();
    const punto = (nombre: string) =>
      s.api('POST', '/api/puntos', {
        as: jefe,
        body: { activo_id: torno, nombre, magnitud: 'VIBV', valor_alerta: 2.8, valor_alarma: 4.5, frecuencia_dias: 7 },
      });
    const a = (await punto('Cabezal')).data.id;
    const b = (await punto('Motor')).data.id;
    const r = await s.api('POST', '/api/rondas', {
      as: jefe,
      body: { nombre: 'Vibraciones del lunes', puntos: [b, a] },
    });
    expect(r.status).toBe(201);
    expect((await s.api('POST', '/api/rondas', { as: tec, body: { nombre: 'X', puntos: [a] } })).status).toBe(403);
    await s.api('POST', '/api/puntos/{id}/lecturas', { as: tec, params: { id: b }, body: { valor: 1.2 } });
    const lista = await s.api('GET', '/api/rondas', { as: tec });
    expect(lista.data[0]).toMatchObject({ puntos: 2, toca_medir: 1 });
    const det = await s.api('GET', '/api/rondas/{id}', { as: tec, params: { id: r.data.id } });
    expect(det.data.puntos.map((p) => p.nombre)).toEqual(['Motor', 'Cabezal']);
  });
});

describe('análisis de causa raíz y acciones', () => {
  it('propone analizar lo que se repite, guarda los porqués y la persona responsable cierra su acción', async () => {
    const { s, jefe, tec, op, torno } = await escenario();
    const el = await s.db
      .prepare(
        `SELECT e.id FROM tax_elementos e JOIN tax_subunidades su ON su.id = e.subunidad_id
         JOIN tax_clases c ON c.id = su.clase_id WHERE c.codigo = 'TOR' AND su.codigo = 'CAB' AND e.codigo = 'ROD'`,
      )
      .first<{ id: number }>();
    for (let i = 0; i < 3; i++) {
      const o = await s.api('POST', '/api/ordenes', { as: op, body: { activo_id: torno, titulo: `Ruido ${i}` } });
      await s.db.prepare('UPDATE ordenes SET elemento_id = ? WHERE id = ?').bind(el!.id, o.data.id).run();
    }
    const cand = await s.api('GET', '/api/analisis/candidatos', { as: jefe });
    expect(cand.data).toEqual([expect.objectContaining({ activo_id: torno, elemento_id: el!.id, averias: 3 })]);

    const an = await s.api('POST', '/api/analisis', {
      as: jefe,
      body: {
        titulo: 'Rodamientos del cabezal del TOR-01',
        activo_id: torno,
        elemento_id: el!.id,
        porques: ['Se gripa el rodamiento', 'Le falta grasa', 'La gama no dice cada cuánto engrasar'],
        ishikawa: { metodo: ['Gama incompleta'] },
        ordenes: cand.data[0]!.ordenes,
      },
    });
    expect(an.status).toBe(201);
    expect((await s.api('GET', '/api/analisis/candidatos', { as: jefe })).data).toEqual([]);
    const cerrar = await s.api('PUT', '/api/analisis/{id}', {
      as: jefe,
      params: { id: an.data.id },
      body: { titulo: 'Rodamientos del cabezal del TOR-01', estado: 'cerrado' },
    });
    expect(cerrar.status).toBe(400); // sin causa raíz

    const ac = await s.api('POST', '/api/acciones', {
      as: jefe,
      body: {
        analisis_id: an.data.id,
        titulo: 'Añadir engrase cada 250 h a la gama',
        responsable_id: tec.id,
        fecha_limite: '2027-01-15',
      },
    });
    expect((await misAvisos(s, tec)).lista[0]).toMatchObject({ tipo: 'accion' });
    const cambio = (body: Record<string, unknown>) =>
      s.api('PUT', '/api/acciones/{id}', { as: tec, params: { id: ac.data.id }, body });
    expect((await cambio({ estado: 'hecha', titulo: 'Otra cosa' })).status).toBe(200);
    const mias = await s.api('GET', '/api/acciones', { as: tec, query: { mias: '1' } });
    expect(mias.data[0]).toMatchObject({ estado: 'hecha', titulo: 'Añadir engrase cada 250 h a la gama' });
    const det = await s.api('GET', '/api/analisis/{id}', { as: jefe, params: { id: an.data.id } });
    expect(det.data).toMatchObject({
      porques: expect.arrayContaining(['Le falta grasa']),
      acciones: 1,
      acciones_abiertas: 0,
    });
    expect(det.data.ishikawa.metodo).toEqual(['Gama incompleta']);
    expect(det.data.ordenes).toHaveLength(3);
  });
});

describe('producción y OEE', () => {
  it('el operador apunta su turno y el OEE sale de ello', async () => {
    const { s, jefe, op, torno } = await escenario();
    await s.db.prepare('UPDATE activos SET ciclo_ideal_s = 30 WHERE id = ?').bind(torno).run();
    const turno = {
      activo_id: torno,
      fecha: '2026-12-01',
      turno: 'mañana',
      minutos_planificados: 480,
      minutos_parada: 60,
      piezas: 700,
      piezas_buenas: 665,
    };
    expect((await s.api('POST', '/api/produccion', { as: op, body: turno })).status).toBe(201);
    // Se corrige el mismo turno en vez de duplicarlo.
    await s.api('POST', '/api/produccion', { as: op, body: turno });
    expect((await s.api('POST', '/api/produccion', { as: op, body: { ...turno, piezas_buenas: 800 } })).status).toBe(
      400,
    );
    const oee = await s.api('GET', '/api/oee', { as: jefe, query: { desde: '2026-12-01', hasta: '2026-12-01' } });
    expect(oee.data.maquinas).toEqual([expect.objectContaining({ registros: 1, oee: 0.6927, disponibilidad: 0.875 })]);
    expect(oee.data.planta.oee).toBe(0.6927);
    expect((await s.api('GET', '/api/oee', { as: op })).status).toBe(403);
  });
});

describe('cargar desde una hoja de cálculo', () => {
  it('la simulación no crea nada ni guarda la carga; consolidar la guarda, la concilia y queda en el historial', async () => {
    const { s, admin, jefe } = await escenario();
    await s.api('POST', '/api/ubicaciones', { as: admin, body: { nombre: 'Nave 1' } });
    const filas: Record<string, string>[] = [
      { codigo: 'PR-01', nombre: 'Prensa 1', clase: 'TOR', ubicacion: 'Nave 1' },
      { codigo: 'PR-02', nombre: 'Prensa 2', clase: 'TOR' },
    ];
    const cuantas = () => s.db.prepare("SELECT COUNT(*) AS n FROM activos WHERE codigo LIKE 'PR-%'").first<number>('n');
    const simulada = await s.api('POST', '/api/importar/activos', {
      as: jefe,
      body: { filas, validar: true, archivo: 'prensas.xlsx' },
    });
    expect(simulada.data).toMatchObject({ validas: 2, creadas: 0, importacion_id: null, conciliacion: null });
    expect(await cuantas()).toBe(0);
    expect((await s.api('GET', '/api/importar/historial', { as: jefe })).data).toEqual([]);

    const hecha = await s.api('POST', '/api/importar/activos', { as: jefe, body: { filas, archivo: 'prensas.xlsx' } });
    expect(hecha.data.creadas).toBe(2);
    expect(hecha.data.conciliacion).toEqual({ esperadas: 2, encontradas: 2, faltan: [] });
    expect(await cuantas()).toBe(2);
    const historial = (await s.api('GET', '/api/importar/historial', { as: jefe })).data;
    expect(historial).toEqual([
      expect.objectContaining({
        id: hecha.data.importacion_id,
        tipo: 'activos',
        archivo: 'prensas.xlsx',
        filas: 2,
        creadas: 2,
        encontradas: 2,
        creada_por: expect.any(String),
      }),
    ]);
    // De qué fila salió cada máquina, y quién la cargó en la auditoría.
    const altas = await s.db
      .prepare('SELECT fila, codigo FROM importacion_altas WHERE importacion_id = ? ORDER BY fila')
      .bind(hecha.data.importacion_id)
      .all();
    expect(altas.results).toEqual([
      { fila: 2, codigo: 'PR-01' },
      { fila: 3, codigo: 'PR-02' },
    ]);
    const auditoria = await s.db
      .prepare("SELECT detalle FROM auditoria WHERE accion = 'importacion.consolidar'")
      .first<string>('detalle');
    expect(auditoria).toBe('2 activos desde prensas.xlsx');
  });

  it('con un solo problema no se crea nada; el historial es de la organización y pide permiso', async () => {
    const { s, admin, jefe, op } = await escenario();
    const mal = await s.api('POST', '/api/importar/activos', {
      as: jefe,
      body: {
        filas: [
          { codigo: 'X-1', nombre: 'Bien', clase: 'TOR' },
          { codigo: 'X-2', nombre: 'Mal', clase: 'NADA' },
        ],
      },
    });
    expect(mal.data).toMatchObject({ validas: 1, creadas: 0, importacion_id: null });
    expect(await s.db.prepare("SELECT COUNT(*) AS n FROM activos WHERE codigo = 'X-1'").first<number>('n')).toBe(0);
    expect(await s.db.prepare('SELECT COUNT(*) AS n FROM importaciones').first<number>('n')).toBe(0);
    expect((await s.request('GET', '/api/importar/historial', { as: op })).status).toBe(403);
    expect(
      (await s.request('POST', '/api/importar/activos', { as: jefe, body: { filas: [{}], archivo: 'x'.repeat(201) } }))
        .status,
    ).toBe(400);
    const otra = await s.organizacion({ codigo: 'OTRA', nombre: 'Otra planta' });
    const adminOtra = await s.persona({ rol: 'administrador', organizacion_id: otra, nombre: 'Admin otra' });
    await s.api('POST', '/api/importar/activos', {
      as: jefe,
      body: { filas: [{ codigo: 'X-1', nombre: 'Bien', clase: 'TOR' }] },
    });
    expect((await s.api('GET', '/api/importar/historial', { as: admin })).data).toHaveLength(1);
    expect((await s.api('GET', '/api/importar/historial', { as: adminOtra })).data).toEqual([]);
  });

  it('valida todas las filas y, si están bien, crea todas', async () => {
    const { s, admin, jefe } = await escenario();
    const nave = await s.api('POST', '/api/ubicaciones', { as: admin, body: { nombre: 'Nave 1' } });
    expect(nave.status).toBe(201);
    const filas: Record<string, string>[] = [
      { codigo: 'FRE-01', nombre: 'Fresadora', clase: 'TOR', ubicacion: 'nave 1', anio: '2015', criticidad: 'a' },
      { codigo: 'FRE-02', nombre: 'Fresadora 2', clase: 'Fresadora', ubicacion: 'Nave 9' },
      { codigo: 'fre-01', nombre: 'Repetida', clase: 'FRE' },
      { codigo: 'FRE-03', nombre: 'Sin clase' },
    ];
    const mal = await s.api('POST', '/api/importar/activos', { as: jefe, body: { filas } });
    expect(mal.data).toMatchObject({ total: 4, validas: 1, creadas: 0 });
    expect(mal.data.errores).toEqual([
      { fila: 3, tipo: 'referencia', error: expect.stringContaining('Nave 9') },
      { fila: 4, tipo: 'duplicado', error: expect.stringContaining('fila 2') },
      { fila: 5, tipo: 'dato', error: 'Falta la clase de equipo' },
    ]);
    expect(mal.data.resumen).toEqual({ datos: 1, duplicados: 1, referencias: 1 });
    expect(mal.data.importacion_id).toBeNull();
    const prueba = await s.api('POST', '/api/importar/activos', {
      as: jefe,
      body: { filas: [filas[0]!], validar: true },
    });
    expect(prueba.data).toMatchObject({ validas: 1, creadas: 0, errores: [] });
    const bien = await s.api('POST', '/api/importar/activos', { as: jefe, body: { filas: [filas[0]!] } });
    expect(bien.data.creadas).toBe(1);
    const a = await s.api('GET', '/api/activos/codigo/{codigo}', { as: jefe, params: { codigo: 'FRE-01' } });
    expect(a.data).toMatchObject({ criticidad: 'A', anio: 2015, ubicacion: 'Nave 1' });
    expect(
      (await s.api('POST', '/api/importar/activos', { as: jefe, body: { filas: [filas[0]!] } })).data.errores[0]!.error,
    ).toMatch('Ya hay');
  });

  it('repuestos: no repite la referencia del fabricante', async () => {
    const { s, jefe } = await escenario();
    await s.api('POST', '/api/almacen/repuestos', {
      as: jefe,
      body: { codigo: 'R-1', descripcion: 'Rodamiento', fabricante: 'SKF', referencia_fabricante: '6205-2RSH' },
    });
    const r = await s.api('POST', '/api/importar/repuestos', {
      as: jefe,
      body: {
        filas: [
          { codigo: 'R-2', descripcion: 'Otro', fabricante: 'skf', referencia_fabricante: '6205-2rsh' },
          { codigo: 'R-3', descripcion: 'Correa', familia: 'rodamientos', precio: '12,50', critico: 'sí' },
        ],
      },
    });
    expect(r.data.errores).toEqual([{ fila: 2, tipo: 'duplicado', error: expect.stringContaining('referencia') }]);
    const dup = await s.api('POST', '/api/almacen/repuestos', {
      as: jefe,
      body: { codigo: 'R-9', descripcion: 'Igual', fabricante: 'SKF', referencia_fabricante: '6205-2rsh' },
    });
    expect(dup.status).toBe(409);
  });
});

describe('proveedores', () => {
  it('no admite un NIF con la letra mal', async () => {
    const { s, admin } = await escenario();
    const mal = await s.api('POST', '/api/proveedores', {
      as: admin,
      body: { codigo: 'P1', nombre: 'Uno', nif: 'B12345675' },
    });
    expect(mal.status).toBe(400);
    const bien = await s.api('POST', '/api/proveedores', {
      as: admin,
      body: { codigo: 'P1', nombre: 'Uno', nif: 'b-1234567-4' },
    });
    expect(bien.status).toBe(201);
    const p = await s.api('GET', '/api/proveedores/{id}', { as: admin, params: { id: bien.data.id } });
    expect(p.data.nif).toBe('B12345674');
  });
});

describe('órdenes de un periodo (para el informe mensual)', () => {
  it('trae las creadas hasta «hasta» que no se terminaron antes de «desde»', async () => {
    const { s, jefe, torno } = await escenario();
    const crear = async (titulo: string, creada: string, fin: string | null) => {
      const r = await s.api('POST', '/api/ordenes', { as: jefe, body: { activo_id: torno, titulo } });
      await s.db.prepare('UPDATE ordenes SET creada = ?, fin = ? WHERE id = ?').bind(creada, fin, r.data.id).run();
      return r.data.id;
    };
    const antigua = await crear('Terminada en octubre', '2026-10-01 08:00:00', '2026-10-20 10:00:00');
    const cruza = await crear('De octubre, terminada en noviembre', '2026-10-25 08:00:00', '2026-11-02 10:00:00');
    const pendiente = await crear('Abierta en noviembre', '2026-11-20 08:00:00', null);
    const futura = await crear('De diciembre', '2026-12-03 08:00:00', null);
    const r = await s.api('GET', '/api/ordenes', { as: jefe, query: { desde: '2026-11-01', hasta: '2026-11-30' } });
    const ids = r.data.map((o) => o.id);
    expect(ids).toEqual(expect.arrayContaining([cruza, pendiente]));
    expect(ids).not.toContain(antigua);
    expect(ids).not.toContain(futura);
    const mal = await s.request('GET', '/api/ordenes?desde=noviembre', { as: jefe });
    expect(mal.status).toBe(400);
  });
});
