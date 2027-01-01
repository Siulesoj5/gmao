import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

const HOY = new Date().toISOString().slice(0, 10);

async function taller() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-01' });
  await s.maquina({ codigo: 'FRE-01' });
  await s.db.prepare('UPDATE activos SET horas_uso = 1200 WHERE id = ?').bind(torno).run();
  await s.db.prepare("INSERT INTO proveedores (codigo, nombre) VALUES ('SAT', 'Servicio del torno')").run();
  const cargar = (filas: Record<string, string | number | null>[], mas: object = {}, as = jefe) =>
    s.api('POST', '/api/importar/planes', { as, body: { filas, archivo: 'planes.xlsx', ...mas } });
  const planes = async () => (await s.api('GET', '/api/planes', { as: jefe })).data;
  return { s, admin, jefe, tec, torno, cargar, planes };
}

describe('traer planes de mantenimiento de una hoja', () => {
  it('se simulan, entran todos de una vez y se vuelven a encontrar', async () => {
    const { s, jefe, cargar, planes } = await taller();
    const filas: Record<string, string | number | null>[] = [
      {
        ...{ maquina: 'tor-01', titulo: 'Engrase de guías', cada: 3, unidad: 'meses', especialidad: 'Lubricación' },
        ...{ ultima_fecha: '31/10/2026', fija: 'sí', antelacion_dias: 7, origen: 'Análisis', gama: null },
      },
      { maquina: 'TOR-01', titulo: 'Cambiar el aceite', cada: '500 horas', proveedor: 'SAT', coste_servicio: '120,50' },
      { maquina: 'FRE-01', titulo: 'Engrase de guías', cada: 'semanal' },
    ];
    const simulada = await cargar(filas, { validar: true });
    expect(simulada.data).toMatchObject({ total: 3, validas: 3, errores: [], creadas: 0 });
    expect(await planes()).toHaveLength(0);

    const r = await cargar(filas);
    expect(r.data).toMatchObject({ creadas: 3, conciliacion: { esperadas: 3, encontradas: 3, faltan: [] } });
    const lista = await planes();
    expect(lista).toHaveLength(3);
    expect(lista.find((p) => p.activo_codigo === 'TOR-01' && p.titulo === 'Engrase de guías')).toMatchObject({
      ...{ frecuencia_tipo: 'meses', frecuencia_valor: 3, ultima_fecha: '2026-10-31', especialidad: 'lubricacion' },
      ...{ antelacion_dias: 7, origen: 'analisis', activo: 1 },
      // Fecha fija del día 31: tres meses después de octubre, el 31 de enero.
      proxima_fecha: '2027-01-31',
    });
    // Sin decir cuándo se hizo, cuenta desde hoy y desde las horas que lleva la máquina: 1200 + 500.
    expect(lista.find((p) => p.titulo === 'Cambiar el aceite')).toMatchObject({
      ...{ ultima_fecha: HOY, ultimas_horas: 1200, proximas_horas: 1700 },
    });
    expect(await s.db.prepare("SELECT coste_servicio FROM planes WHERE titulo = 'Cambiar el aceite'").first()).toEqual({
      coste_servicio: 120.5,
    });
    const historial = (await s.api('GET', '/api/importar/historial', { as: jefe })).data;
    expect(historial[0]).toMatchObject({
      tipo: 'planes',
      archivo: 'planes.xlsx',
      filas: 3,
      creadas: 3,
      encontradas: 3,
    });
  });

  it('dice qué falla en cada fila y, si falla una, no entra ninguna', async () => {
    const { s, cargar, planes } = await taller();
    await cargar([{ maquina: 'FRE-01', titulo: 'Limpieza', cada: 'mensual' }]);
    const baja = await s.maquina({ codigo: 'OLD-01' });
    await s.db.prepare("UPDATE activos SET estado = 'baja' WHERE id = ?").bind(baja).run();
    const r = await cargar([
      { maquina: 'TOR-01', titulo: 'Bien', cada: 'mensual' },
      { maquina: 'NO-99', titulo: 'x', cada: 'mensual' },
      { maquina: 'FRE-01', titulo: 'LIMPIEZA', cada: 'mensual' },
      { maquina: 'TOR-01', titulo: 'bien', cada: 'anual' },
      { maquina: 'TOR-01', titulo: 'Otro', cada: 3 },
      { maquina: 'OLD-01', titulo: 'x', cada: 'mensual' },
      { maquina: 'TOR-01', titulo: 'Sin gama', cada: 'mensual', gama: 'NADA' },
      { maquina: 'TOR-01', titulo: 'Coste suelto', cada: 'mensual', coste_servicio: 10 },
      { maquina: '', titulo: 'x', cada: 'mensual' },
    ]);
    expect(r.data.errores.map((e) => [e.fila, e.tipo])).toEqual([
      [3, 'referencia'],
      [4, 'duplicado'],
      [5, 'duplicado'],
      [6, 'dato'],
      [7, 'dato'],
      [8, 'referencia'],
      [9, 'dato'],
      [10, 'dato'],
    ]);
    expect(r.data).toMatchObject({ validas: 1, creadas: 0 });
    expect(await planes()).toHaveLength(1);
  });

  it('solo los trae quien gestiona el preventivo', async () => {
    const { s, tec, cargar } = await taller();
    const fila = [{ maquina: 'TOR-01', titulo: 'x', cada: 'mensual' }];
    expect((await cargar(fila, {}, tec)).status).toBe(403);
    // De otra organización no se encuentra la máquina.
    const otra = await s.organizacion({ codigo: 'OTRA', nombre: 'Otra' });
    await s.db.prepare("UPDATE activos SET organizacion_id = ? WHERE codigo = 'TOR-01'").bind(otra).run();
    expect((await cargar(fila)).data.errores[0]).toMatchObject({ tipo: 'referencia' });
  });

  it('si los planes se aprueban, entran parados y a la espera, con un solo aviso', async () => {
    const { s, admin, cargar } = await taller();
    await s.db
      .prepare("INSERT INTO organizacion_ajustes (organizacion_id, clave, valor) VALUES (1, 'aprobar_planes', '1')")
      .run();
    expect(
      (
        await cargar([
          { maquina: 'TOR-01', titulo: 'Uno', cada: 'mensual' },
          { maquina: 'TOR-01', titulo: 'Dos', cada: 'mensual' },
        ])
      ).data.creadas,
    ).toBe(2);
    const { results } = await s.db
      .prepare('SELECT p.activo, p.version, v.estado FROM planes p JOIN plan_versiones v ON v.plan_id = p.id')
      .all();
    expect(results).toEqual([
      { activo: 0, version: 0, estado: 'pendiente' },
      { activo: 0, version: 0, estado: 'pendiente' },
    ]);
    const avisos = await s.db
      .prepare("SELECT COUNT(*) AS n FROM notificaciones WHERE usuario_id = ? AND texto LIKE '2 planes nuevos%'")
      .bind(admin.id)
      .first<{ n: number }>();
    expect(avisos!.n).toBe(1);
  });

  it('una correspondencia guardada vale también para los planes de otro programa', async () => {
    const { s, jefe, cargar } = await taller();
    const k = await s.api('POST', '/api/importar/correspondencias', {
      as: jefe,
      body: {
        ...{ tipo: 'planes', nombre: 'GMAO anterior', columnas: { Equipo: 'maquina', Tarea: 'titulo', Ciclo: 'cada' } },
        valores: { cada: { M1: 'mensual' } },
      },
    });
    expect(k.status).toBe(201);
    const r = await cargar([{ equipo: 'TOR-01', tarea: 'Revisar', ciclo: 'M1' }], { correspondencia_id: k.data.id });
    expect(r.data).toMatchObject({ creadas: 1, correspondencia: { nombre: 'GMAO anterior' } });
  });
});
