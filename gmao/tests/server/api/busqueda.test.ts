import { describe, expect, it } from 'vitest';
import { createTestServer, type PersonaDePrueba, type TestServer } from '../support/server.ts';

type Tipo = 'maquina' | 'orden' | 'repuesto' | 'persona' | 'documento';

async function buscar(s: TestServer, as: PersonaDePrueba, q: string, tipo?: Tipo) {
  const r = await s.api('GET', '/api/busqueda', { as, query: { q, tipo } });
  expect(r.status).toBe(200);
  return r.data;
}
const titulos = async (s: TestServer, as: PersonaDePrueba, q: string, tipo?: Tipo) =>
  (await buscar(s, as, q, tipo)).grupos.flatMap((g) => g.resultados.map((r) => `${r.tipo}: ${r.titulo}`));

async function taller() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador', nombre: 'Lucía Admin' });
  const jefe = await s.persona({ rol: 'responsable', nombre: 'Jorge Jefe' });
  const tec = await s.persona({ rol: 'tecnico', nombre: 'Tomás Técnico' });
  const op = await s.persona({ rol: 'operador', nombre: 'Olga Operadora' });
  const torno = await s.maquina({ codigo: 'TOR-04', nombre: 'Torno paralelo' });
  const fresa = await s.maquina({ codigo: 'FRE-01', nombre: 'Fresadora de torreta', clase: 'FRE' });
  const orden = async (as: PersonaDePrueba, activo_id: number, titulo: string, mas: object = {}) =>
    (await s.api('POST', '/api/ordenes', { as, body: { activo_id, titulo, ...mas } })).data.id;
  return { s, admin, jefe, tec, op, torno, fresa, orden };
}

describe('búsqueda general', () => {
  it('encuentra la máquina por su código, escrito como sea, y la pone la primera', async () => {
    const { s, jefe, torno, orden } = await taller();
    await orden(jefe, torno, 'Cambiar correas');
    for (const q of ['TOR-04', 'tor 04', 'tor04', 'Tor-04']) {
      const { grupos } = await buscar(s, jefe, q);
      expect(grupos[0]!.resultados[0]).toMatchObject({
        tipo: 'maquina',
        codigo: 'TOR-04',
        enlace: `/activos/${torno}`,
        estado: 'servicio',
      });
      // La orden también sale: su máquina es la TOR-04.
      expect(grupos.map((g) => g.tipo)).toContain('orden');
    }
  });

  it('no distingue tildes, pide todas las palabras y trata los comodines como texto', async () => {
    const { s, jefe, torno, fresa, orden } = await taller();
    await orden(jefe, torno, 'AVERÍA en el variador');
    await orden(jefe, fresa, 'Vibración del husillo al 100 %');
    expect(await titulos(s, jefe, 'averia')).toEqual(['orden: AVERÍA en el variador']);
    expect(await titulos(s, jefe, 'husillo fresadora')).toEqual(['orden: Vibración del husillo al 100 %']);
    expect(await titulos(s, jefe, 'husillo paralelo')).toEqual([]);
    expect(await titulos(s, jefe, '0 %')).toEqual(['orden: Vibración del husillo al 100 %']);
    expect(await titulos(s, jefe, "%'; --")).toEqual([]);
  });

  it('una orden se busca por su número, sin que salgan las que lo contienen', async () => {
    const { s, jefe, torno, orden } = await taller();
    for (let i = 1; i <= 12; i++) await orden(jefe, torno, `Trabajo ${'abcdefghijkl'[i - 1]}`);
    expect(await titulos(s, jefe, '#1')).toEqual(['orden: Trabajo a']);
    expect(await titulos(s, jefe, 'orden 12')).toEqual(['orden: Trabajo l']);
  });

  it('saca cinco de cada tipo y dice si hay más; al elegir un tipo, salen todos', async () => {
    const { s, jefe, torno, orden } = await taller();
    for (let i = 0; i < 7; i++) await orden(jefe, torno, `Engrase ${i}`);
    const todo = (await buscar(s, jefe, 'engrase')).grupos;
    expect(todo).toHaveLength(1);
    expect(todo[0]).toMatchObject({ tipo: 'orden', hay_mas: true });
    expect(todo[0]!.resultados).toHaveLength(5);
    const solo = (await buscar(s, jefe, 'engrase', 'orden')).grupos[0]!;
    expect(solo.resultados).toHaveLength(7);
    expect(solo.hay_mas).toBe(false);
  });

  it('con una sola letra no busca, y un tipo desconocido es un error', async () => {
    const { s, jefe } = await taller();
    const r = await buscar(s, jefe, 't');
    expect(r.grupos).toEqual([]);
    expect(r.tipos).toContain('maquina');
    expect((await s.request('GET', '/api/busqueda?q=torno&tipo=secretos', { as: jefe })).status).toBe(400);
    expect((await s.request('GET', '/api/busqueda?q=torno')).status).toBe(401);
  });

  it('busca también repuestos, pedidos, proveedores, planes, gamas, puntos, rondas, análisis y sugerencias', async () => {
    const { s, admin, torno } = await taller();
    const ejecuta = (sql: string, ...v: (string | number)[]) =>
      s.db
        .prepare(sql)
        .bind(...v)
        .run();
    await ejecuta("INSERT INTO proveedores (codigo, nombre) VALUES ('PZETA', 'Zeta suministros')");
    await ejecuta("INSERT INTO repuestos (codigo, descripcion) VALUES ('R-ZETA', 'Rodamiento zeta')");
    await ejecuta(
      "INSERT INTO pedidos (proveedor_id, referencia) VALUES ((SELECT id FROM proveedores WHERE codigo = 'PZETA'), 'A1')",
    );
    await ejecuta(
      `INSERT INTO planes (activo_id, titulo, frecuencia_tipo, frecuencia_valor, ultima_fecha)
       VALUES (?, 'Plan zeta', 'dias', 30, '2026-01-01')`,
      torno,
    );
    await ejecuta("INSERT INTO gamas (codigo, nombre) VALUES ('G-1', 'Gama zeta')");
    await ejecuta(
      `INSERT INTO puntos_medida (activo_id, nombre, magnitud, valor_alarma)
       VALUES (?, 'Punto zeta', (SELECT codigo FROM magnitudes LIMIT 1), 5)`,
      torno,
    );
    await ejecuta("INSERT INTO rondas (nombre) VALUES ('Ronda zeta')");
    await ejecuta("INSERT INTO analisis (titulo) VALUES ('Análisis zeta')");
    await ejecuta("INSERT INTO sugerencias (organizacion_id, categoria, texto) VALUES (1, 'mejora', 'Idea zeta')");
    const { grupos } = await buscar(s, admin, 'zeta');
    expect(grupos.map((g) => g.tipo)).toEqual([
      'repuesto',
      'pedido',
      'proveedor',
      'plan',
      'gama',
      'punto',
      'ronda',
      'analisis',
      'sugerencia',
    ]);
  });
});

describe('cada persona encuentra solo lo que puede abrir', () => {
  it('quien solo avisa encuentra sus órdenes, no las de otros, ni a las personas', async () => {
    const { s, admin, jefe, op, torno, orden } = await taller();
    await orden(op, torno, 'Ruido en el cabezal');
    const ajena = await orden(jefe, torno, 'Ruido en la caja');
    expect(await titulos(s, op, 'ruido')).toEqual(['orden: Ruido en el cabezal']);
    expect(await titulos(s, op, `#${ajena}`)).toEqual([]);
    expect(await titulos(s, jefe, 'ruido')).toHaveLength(2);
    expect(await titulos(s, op, 'jorge')).toEqual([]);
    expect(await titulos(s, admin, 'jorge')).toEqual(['persona: Jorge Jefe']);
    // Pedir el tipo a propósito tampoco lo saca.
    expect(await titulos(s, op, 'jorge', 'persona')).toEqual([]);
    expect((await buscar(s, op, 'ruido')).tipos).not.toContain('repuesto');
  });

  it('los documentos siguen a la máquina o a la orden a la que están unidos', async () => {
    const { s, jefe, op, torno, orden } = await taller();
    const suya = await orden(op, torno, 'Pierde aceite');
    const ajena = await orden(jefe, torno, 'Revisar guías');
    const unir = (entidad: string, id: number, nombre: string) =>
      s.db
        .prepare(
          "INSERT INTO adjuntos (entidad, entidad_id, nombre, tipo, tamano, datos) VALUES (?, ?, ?, 'image/png', 1, x'00')",
        )
        .bind(entidad, id, nombre)
        .run();
    await unir('orden', suya, 'foto-suya.png');
    await unir('orden', ajena, 'foto-ajena.png');
    await unir('activo', torno, 'foto-torno.png');
    expect(await titulos(s, op, 'foto', 'documento')).toEqual([
      'documento: foto-torno.png',
      'documento: foto-suya.png',
    ]);
    expect(await titulos(s, jefe, 'foto', 'documento')).toHaveLength(3);
  });

  it('no sale nada de otra organización, de las máquinas que no tiene ni de un módulo apagado', async () => {
    const { s, admin, jefe, torno, orden } = await taller();
    const otra = await s.organizacion();
    const lejos = await s.maquina({ codigo: 'TOR-99', nombre: 'Torno de otra planta', organizacion_id: otra });
    await s.db
      .prepare(
        "INSERT INTO ordenes (activo_id, tipo, estado, titulo) VALUES (?, 'correctiva', 'aviso', 'Torno lejano')",
      )
      .bind(lejos)
      .run();
    await s.persona({ nombre: 'Tornero lejano', organizacion_id: otra });
    await orden(jefe, torno, 'Torno cercano');
    expect(await titulos(s, admin, 'torn')).toEqual(['maquina: Torno paralelo', 'orden: Torno cercano']);

    await s.db.prepare("INSERT INTO repuestos (codigo, descripcion) VALUES ('R1', 'Plato de torno')").run();
    expect(await titulos(s, jefe, 'plato')).toEqual(['repuesto: Plato de torno']);
    await s.db
      .prepare("INSERT INTO organizacion_modulos (organizacion_id, modulo, activo) VALUES (1, 'almacen', 0)")
      .run();
    expect(await titulos(s, jefe, 'plato')).toEqual([]);
  });
});

describe('recomendaciones antes de escribir', () => {
  const claves = async (s: TestServer, as: PersonaDePrueba) =>
    Object.fromEntries(
      (await s.api('GET', '/api/busqueda/recomendaciones', { as })).data.map((g) => [
        g.clave,
        g.resultados.map((r) => r.titulo),
      ]),
    );

  it('mis órdenes abiertas, las urgentes de los demás y las máquinas paradas', async () => {
    const { s, jefe, tec, op, torno, fresa, orden } = await taller();
    await orden(jefe, torno, 'Para el técnico', { asignado_id: tec.id });
    await orden(op, fresa, 'No arranca', { maquina_parada: true });
    expect(await claves(s, tec)).toEqual({
      mis_ordenes: ['Para el técnico'],
      urgentes: ['No arranca'],
      paradas: ['Fresadora de torreta'],
    });
    expect(await claves(s, op)).toEqual({ mis_ordenes: ['No arranca'], paradas: ['Fresadora de torreta'] });
  });

  it('sin nada pendiente no recomienda nada', async () => {
    const { s, op } = await taller();
    expect(await claves(s, op)).toEqual({});
  });
});
