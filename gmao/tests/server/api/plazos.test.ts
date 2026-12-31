import { describe, expect, it } from 'vitest';
import { revisarPlazos } from '../../../apps/server/src/features/atencion/infra/plazos.ts';
import { createTestServer } from '../support/server.ts';

const MATRIZ = [
  [1, 1, 1, 2],
  [1, 2, 2, 3],
  [2, 3, 3, 4],
  [3, 3, 4, 4],
];
const PLAZOS = [
  { prioridad: 1, hito: 'revisar' as const, horas: 1, laboral: false, especialidad: '' },
  { prioridad: 1, hito: 'resolver' as const, horas: 8, laboral: false, especialidad: '' },
  { prioridad: 3, hito: 'revisar' as const, horas: 24, laboral: false, especialidad: '' },
  { prioridad: 3, hito: 'resolver' as const, horas: 100, laboral: false, especialidad: '' },
];

async function taller() {
  const s = await createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-1' });
  const guardar = (version = 0, as = admin, mas: object = {}) =>
    s.api('PUT', '/api/plazos-atencion', {
      as,
      body: { version, matriz: MATRIZ, plazos: PLAZOS, motivo: 'Acordado', ...mas },
    });
  const avisar = async (mas: object = {}) =>
    (await s.api('POST', '/api/ordenes', { as: tec, body: { activo_id: torno, titulo: 'Pierde aceite', ...mas } })).data
      .id;
  const ver = async (id: number, as = jefe) =>
    (await s.api('GET', '/api/ordenes/{id}/prioridad', { as, params: { id } })).data;
  const poner = (id: number, body: { prioridad: number; [k: string]: unknown }, as = jefe) =>
    s.api('PUT', '/api/ordenes/{id}/prioridad', { as, params: { id }, body });
  const accion = (id: number, accion: string, as = jefe, mas: object = {}) =>
    s.request('POST', `/api/ordenes/${id}/acciones`, { as, body: { accion, ...mas } });
  const envejecer = (id: number, horas: number) =>
    s.db.batch([
      s.db.prepare(`UPDATE ordenes SET creada = datetime(creada, '-${horas} hours') WHERE id = ?`).bind(id),
      s.db.prepare(`UPDATE orden_plazos SET vence = datetime(vence, '-${horas} hours') WHERE orden_id = ?`).bind(id),
    ]);
  const avisos = async (de: { id: number }) =>
    (
      await s.db
        .prepare("SELECT texto FROM notificaciones WHERE tipo = 'plazo' AND usuario_id = ? ORDER BY id")
        .bind(de.id)
        .all<{ texto: string }>()
    ).results.map((x) => x.texto);
  return { s, admin, jefe, tec, torno, guardar, avisar, ver, poner, accion, envejecer, avisos };
}

describe('plazos de atención', () => {
  it('no hay ninguno hasta que los pone quien administra, y cada cambio es una versión', async () => {
    const { s, jefe, tec, guardar, avisar, ver } = await taller();
    const leer = (as = jefe) => s.api('GET', '/api/plazos-atencion', { as });
    expect((await leer()).data).toMatchObject({ version: 0, plazos: [], puede_cambiar: false });
    expect((await leer(tec)).status).toBe(403);
    expect((await ver(await avisar())).plazos).toEqual([]);
    expect((await guardar(0, jefe)).status).toBe(403);
    expect((await guardar()).status).toBe(200);
    expect((await guardar(0)).status).toBe(409);
    expect((await guardar((await leer()).data.version)).status).toBe(200);
    expect((await leer()).data.plazos).toHaveLength(4);
  });

  it('se cumplen al hacer cada paso y vuelven a contar al deshacerlo', async () => {
    const { s, jefe, guardar, avisar, ver, accion } = await taller();
    await guardar();
    const id = await avisar();
    expect((await ver(id)).plazos.map((p) => p.hito).sort()).toEqual(['resolver', 'revisar']);
    const orden = async () => (await s.api('GET', '/api/ordenes/{id}', { as: jefe, params: { id } })).data;
    const primero = (await orden()).vence!;
    await accion(id, 'aprobar');
    const revisar = async () => (await ver(id)).plazos.find((p) => p.hito === 'revisar')!;
    expect((await revisar()).cumplido).not.toBeNull();
    expect((await orden()).vence! > primero).toBe(true);
    await s.api('POST', '/api/ordenes/{id}/deshacer', { as: jefe, params: { id } });
    expect((await revisar()).cumplido).toBeNull();
    await accion(id, 'rechazar', jefe, { comentario: 'No es nada', motivo_rechazo: 'falsa_alarma' });
    expect((await orden()).vence).toBeNull();
  });

  it('avisa una sola vez al acercarse, al pasarse y al día siguiente a quien administra', async () => {
    const { s, admin, jefe, guardar, avisar, envejecer, avisos } = await taller();
    await guardar();
    const id = await avisar();
    await revisarPlazos(s.db);
    expect(await avisos(jefe)).toEqual([]);
    await envejecer(id, 20);
    await revisarPlazos(s.db);
    await revisarPlazos(s.db);
    expect(await avisos(jefe)).toEqual(['TOR-1: se acaba el plazo para mirar el aviso. Pierde aceite']);
    await envejecer(id, 5);
    await revisarPlazos(s.db);
    expect(await avisos(jefe)).toHaveLength(2);
    const antes = (await avisos(admin)).length;
    await envejecer(id, 24);
    await revisarPlazos(s.db);
    await revisarPlazos(s.db);
    expect(await avisos(jefe)).toHaveLength(2);
    expect((await avisos(admin)).length).toBe(antes + 1);
  });
});

describe('horario del taller', () => {
  const J = [{ de: '08:00', a: '16:00' }];
  const poner = (t: Awaited<ReturnType<typeof taller>>, version = 0, as = t.admin) =>
    t.s.api('PUT', '/api/calendario', {
      as,
      body: {
        ...{ version, zona: 'Europe/Madrid', semana: [J, J, J, J, J, [], []], motivo: 'El de siempre' },
        dias: [{ desde: '2026-12-07', hasta: '2026-12-08', nombre: 'Puente', tramos: [] }],
      },
    });
  const laborales = (t: Awaited<ReturnType<typeof taller>>, version = 0) =>
    t.s.api('PUT', '/api/plazos-atencion', {
      as: t.admin,
      body: {
        ...{ version, matriz: MATRIZ, motivo: 'Sin noches' },
        plazos: PLAZOS.map((p) => ({ ...p, laboral: p.prioridad === 3 })),
      },
    });

  it('solo lo cambia quien administra, y hace falta antes de contar con él', async () => {
    const t = await taller();
    expect((await laborales(t)).status).toBe(409);
    expect((await poner(t, 0, t.jefe)).status).toBe(403);
    expect((await poner(t)).status).toBe(200);
    expect((await poner(t)).status).toBe(409);
    expect((await laborales(t)).status).toBe(200);
    const { data } = await t.s.api('GET', '/api/calendario', { as: t.jefe });
    expect(data).toMatchObject({ heredado_de: null, puede_cambiar: false, dias: [{ nombre: 'Puente' }] });
  });

  it('lo urgente cuenta seguido y lo normal salta el fin de semana y el puente', async () => {
    const t = await taller();
    await poner(t);
    await laborales(t);
    const id = await t.avisar();
    // Se ha avisado el viernes 4 de diciembre de 2026 a las 15:00, hora de la península.
    await t.s.db.prepare("UPDATE ordenes SET creada = '2026-12-04 14:00:00' WHERE id = ?").bind(id).run();
    await t.s.db.prepare('DELETE FROM orden_plazos').run();
    const vence = async () =>
      Object.fromEntries((await t.ver(id)).plazos.filter((p) => !p.sustituido).map((p) => [p.hito, p.vence]));
    await t.poner(id, { prioridad: 1 });
    expect(await vence()).toEqual({ revisar: '2026-12-04 15:00:00', resolver: '2026-12-04 22:00:00' });
    await t.poner(id, { prioridad: 3 });
    // Revisar en 24 h: 1 el viernes, 8 el miércoles 9, 8 el jueves y 7 el viernes 11, a las 15:00.
    expect((await vence()).revisar).toBe('2026-12-11 14:00:00');
  });

  it('una avería nueva guarda con qué horario se calculó', async () => {
    const t = await taller();
    await poner(t);
    await laborales(t);
    await t.avisar();
    const { results } = await t.s.db.prepare('SELECT calendario_id FROM orden_plazos').all();
    expect(results).toEqual([{ calendario_id: 1 }, { calendario_id: 1 }]);
  });
});

describe('prioridad', () => {
  it('al cambiar recalcula los plazos desde el aviso y conserva el que ya se había pasado', async () => {
    const { guardar, avisar, ver, poner, envejecer, tec } = await taller();
    await guardar();
    const id = await avisar();
    await envejecer(id, 30);
    expect((await poner(id, { prioridad: 1 }, tec)).status).toBe(403);
    expect((await poner(id, { prioridad: 1, gravedad: 1, urgencia: 1 })).status).toBe(200);
    const d = await ver(id);
    expect(d).toMatchObject({ gravedad: 1, urgencia: 1 });
    expect(d.cambios).toMatchObject([{ de: 3, a: 1 }]);
    expect(d.plazos.filter((p) => p.sustituido)).toMatchObject([{ hito: 'revisar', prioridad: 3, tarde: 1 }]);
    expect(d.plazos.filter((p) => !p.sustituido).every((p) => p.prioridad === 1 && p.tarde)).toBe(true);
    expect((await poner(id, { prioridad: 4, gravedad: 1, urgencia: 1 })).status).toBe(400);
    expect((await poner(id, { prioridad: 4, gravedad: 1, urgencia: 1, motivo: 'Hay repuesto' })).status).toBe(200);
  });

  it('un peligro declarado entra como urgente y no se baja sin explicarlo, tampoco desde la planificación', async () => {
    const { s, jefe, avisar, poner, accion } = await taller();
    const id = await avisar({ riesgo: true, prioridad: 4 });
    const ver = async () => (await s.api('GET', '/api/ordenes/{id}', { as: jefe, params: { id } })).data;
    expect(await ver()).toMatchObject({ prioridad: 1, riesgo: 1 });
    await accion(id, 'aprobar');
    const plan = await s.api('PUT', '/api/ordenes/{id}/planificacion', {
      as: jefe,
      params: { id },
      body: { prioridad: 3 },
    });
    expect(plan.status).toBe(400);
    expect((await poner(id, { prioridad: 1, riesgo: false })).status).toBe(400);
    expect((await poner(id, { prioridad: 2, riesgo: false, motivo: 'Ya está vallado' })).status).toBe(200);
    expect(await ver()).toMatchObject({ prioridad: 2, riesgo: 0 });
  });

  it('al unir un aviso, la avería hereda lo más grave y sus plazos', async () => {
    const { s, jefe, guardar, avisar, ver, poner } = await taller();
    await guardar();
    const una = await avisar();
    const otra = await avisar({ riesgo: true });
    await s.api('POST', '/api/ordenes/{id}/unir', { as: jefe, params: { id: otra }, body: { orden_id: una } });
    const d = await ver(una);
    expect(d.cambios).toMatchObject([{ de: 3, a: 1 }]);
    expect(d.plazos.every((p) => p.prioridad === 1)).toBe(true);
    expect((await poner(otra, { prioridad: 1 })).status).toBe(409);
  });
});

describe('reglas de atención', () => {
  it('una especialidad con sus plazos y, en lo que no los tiene, los generales', async () => {
    const { s, admin, guardar, avisar, poner } = await taller();
    const suyos = [
      ...PLAZOS,
      { prioridad: 3, hito: 'resolver' as const, horas: 48, laboral: false, especialidad: 'electrica' },
    ];
    expect((await guardar(0, admin, { plazos: [...suyos, { ...suyos[4]!, especialidad: 'nada' }] })).status).toBe(400);
    expect((await guardar(0, admin, { plazos: [...suyos, suyos[4]!] })).status).toBe(400);
    // Resolver en 12 h no cabe con las 24 h que hay para mirar el aviso.
    expect((await guardar(0, admin, { plazos: [...PLAZOS, { ...suyos[4]!, horas: 12 }] })).status).toBe(400);
    expect((await guardar(0, admin, { plazos: suyos })).status).toBe(200);
    const id = await avisar({ especialidad: 'electrica' });
    const otra = await avisar({ especialidad: 'mecanica' });
    const horas = async (n: number) => {
      const { results } = await s.db
        .prepare(
          `SELECT h.hito, (unixepoch(h.vence) - unixepoch(o.creada)) / 3600 AS horas FROM orden_plazos h
           JOIN ordenes o ON o.id = h.orden_id WHERE o.id = ? AND h.sustituido IS NULL ORDER BY h.hito DESC`,
        )
        .bind(n)
        .all<{ hito: string; horas: number }>();
      return results.map((x) => [x.hito, x.horas]);
    };
    expect(await horas(id)).toEqual([
      ['revisar', 24],
      ['resolver', 48],
    ]);
    expect(await horas(otra)).toEqual([
      ['revisar', 24],
      ['resolver', 100],
    ]);
    await poner(id, { prioridad: 1 });
    expect(await horas(id)).toEqual([
      ['revisar', 1],
      ['resolver', 8],
    ]);
  });

  it('una máquina crítica sube la prioridad y no la baja', async () => {
    const { s, admin, jefe, guardar, avisar, ver, poner } = await taller();
    await guardar(0, admin, { tope_a: 2 });
    const critica = await s.maquina({ codigo: 'CNC-1', criticidad: 'A' });
    const orden = async (id: number) => (await s.api('GET', '/api/ordenes/{id}', { as: jefe, params: { id } })).data;
    const id = await avisar({ activo_id: critica });
    expect((await orden(id)).prioridad).toBe(2);
    expect((await orden(await avisar())).prioridad).toBe(3);
    expect((await orden(await avisar({ activo_id: critica, riesgo: true }))).prioridad).toBe(1);
    expect((await ver(id)).tope).toBe(2);
    // Leve y sin prisa daría 4: en esta máquina, 2.
    expect((await poner(id, { prioridad: 4, gravedad: 4, urgencia: 4 })).status).toBe(400);
    expect((await poner(id, { prioridad: 2, gravedad: 4, urgencia: 4 })).status).toBe(200);
  });

  it('solo quita un peligro quien tiene permiso', async () => {
    const { s, admin, jefe, avisar, poner, ver } = await taller();
    const id = await avisar({ riesgo: true });
    const r = await s.api('PUT', '/api/usuarios/{id}/permisos', {
      as: admin,
      params: { id: jefe.id },
      body: { permisos: [{ permiso: 'ordenes.quitar_peligro', concedido: false }] },
    });
    expect(r.status).toBe(200);
    expect((await ver(id)).puede_quitar_peligro).toBe(false);
    const quitar = { prioridad: 1, riesgo: false, motivo: 'Ya está vallado' };
    expect((await poner(id, quitar)).status).toBe(403);
    expect((await poner(id, { prioridad: 2, riesgo: true, motivo: 'No corre prisa' })).status).toBe(403);
    expect((await poner(id, { prioridad: 1, riesgo: true, gravedad: 1 })).status).toBe(200);
    expect((await poner(id, quitar, admin)).status).toBe(200);
  });

  it('una espera acordada para el plazo, y al seguir corre el tiempo que faltaba', async () => {
    const t = await taller();
    const { s, admin, jefe, tec } = t;
    await t.guardar(0, admin, { pausan: ['material'] });
    const empezar = async (mas: object = {}) => {
      const id = await t.avisar(mas);
      await t.accion(id, 'aprobar', jefe, { asignado_id: tec.id });
      await t.accion(id, 'iniciar', tec);
      return id;
    };
    const resolver = async (id: number) => (await t.ver(id)).plazos.find((p) => p.hito === 'resolver')!;
    const pausar = (id: number, motivo_espera: string) => t.accion(id, 'pausar', tec, { motivo_espera });
    const hace = (id: number, horas: number) =>
      s.db
        .prepare(`UPDATE orden_esperas SET desde = datetime('now', '-${horas} hours') WHERE orden_id = ?`)
        .bind(id)
        .run();
    const id = await empezar();
    const antes = (await resolver(id)).vence;
    await pausar(id, 'material');
    // Aunque pase la fecha mientras se espera, no está fuera de plazo ni se avisa.
    await s.db.batch([
      s.db.prepare("UPDATE orden_esperas SET desde = datetime('now', '-120 hours') WHERE orden_id = ?").bind(id),
      s.db.prepare("UPDATE orden_plazos SET vence = datetime('now', '-20 hours') WHERE orden_id = ?").bind(id),
    ]);
    expect(await resolver(id)).toMatchObject({ parado: 1, tarde: 0 });
    await revisarPlazos(s.db);
    expect(await t.avisos(jefe)).toEqual([]);
    await s.db.prepare('UPDATE orden_plazos SET vence = ? WHERE orden_id = ?').bind(antes, id).run();
    await hace(id, 10);
    await t.accion(id, 'reanudar', tec);
    const p = await resolver(id);
    expect(p).toMatchObject({ parado: 0, sin_pausas: antes });
    expect((Date.parse(p.vence) - Date.parse(antes)) / 3_600_000).toBeCloseTo(10, 2);
    await s.api('POST', '/api/ordenes/{id}/deshacer', { as: tec, params: { id } });
    expect(await resolver(id)).toMatchObject({ parado: 1, vence: antes, sin_pausas: null });

    // Otro motivo, o un peligro, no lo paran.
    const otra = await empezar();
    await pausar(otra, 'personal');
    expect((await resolver(otra)).parado).toBe(0);
    const peligro = await empezar({ riesgo: true });
    await pausar(peligro, 'material');
    expect((await resolver(peligro)).parado).toBe(0);
  });
});
