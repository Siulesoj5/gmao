import { describe, expect, it } from 'vitest';
import { createTestServer, type PersonaDePrueba } from '../support/server.ts';

/**
 * Restricciones por campo. Norte (con una nave debajo) restringe el número de serie y el valor de reposición de las
 * máquinas. Un responsable con un rol propio sin costes puede cambiar las máquinas, pero no ve esos campos ni los
 * cambia; Sur no tiene restricción.
 */
async function preparar() {
  const s = createTestServer();
  const norte = await s.organizacion({ codigo: 'NORTE', nombre: 'Planta Norte' });
  const nave = await s.organizacion({ codigo: 'NAVE', nombre: 'Nave Norte', padre_id: norte });
  const sur = await s.organizacion({ codigo: 'SUR', nombre: 'Planta Sur' });
  const admin = await s.persona({ rol: 'administrador', organizacion_id: norte, nombre: 'Admin Norte' });
  const adminNave = await s.persona({ rol: 'administrador', organizacion_id: nave, nombre: 'Admin Nave' });
  const jefe = await s.persona({ rol: 'responsable', organizacion_id: norte, nombre: 'Jefe Norte' });
  const jefeSur = await s.persona({ rol: 'responsable', organizacion_id: sur, nombre: 'Jefe Sur' });
  // El jefe de Norte tiene un rol propio: responsable sin costes. Sigue pudiendo cambiar las máquinas.
  const rol = await s.request('POST', '/api/roles', {
    as: admin,
    body: {
      nombre: 'Responsable sin costes',
      plantilla: 'responsable',
      cambios: [
        { permiso: 'costes.ver', concedido: false },
        { permiso: 'costes.gestionar', concedido: false },
      ],
    },
  });
  const rolId = ((await rol.json()) as { id: number }).id;
  expect(
    (await s.request('PATCH', `/api/usuarios/${jefe.id}`, { as: admin, body: { rol_propio_id: rolId } })).status,
  ).toBe(200);
  const torno = await s.maquina({ codigo: 'TOR-N', nombre: 'Torno Norte', organizacion_id: norte });
  const tornoSur = await s.maquina({ codigo: 'TOR-S', nombre: 'Torno Sur', organizacion_id: sur });
  await s.db
    .prepare("UPDATE activos SET numero_serie = 'SN-4711', valor_reposicion = 85000 WHERE id IN (?, ?)")
    .bind(torno, tornoSur)
    .run();
  return { s, norte, nave, sur, admin, adminNave, jefe, jefeSur, torno, tornoSur };
}
type S = Awaited<ReturnType<typeof preparar>>['s'];

const restringir = (s: S, as: PersonaDePrueba, campo: string, body: Record<string, unknown>) =>
  s.request('PUT', `/api/restricciones/activos/${campo}`, { as, body });
const ficha = async (s: S, as: PersonaDePrueba, id: number) =>
  (await s.api('GET', '/api/activos/{id}', { as, params: { id } })).data;
const guardar = async (s: S, as: PersonaDePrueba, id: number, cambios: Record<string, unknown>) => {
  const f = await ficha(s, as, id);
  return s.request('PUT', `/api/activos/${id}`, {
    as,
    body: {
      codigo: f.codigo,
      nombre: f.nombre,
      clase_id: f.clase_id,
      criticidad: f.criticidad,
      estado: f.estado,
      numero_serie: f.numero_serie,
      valor_reposicion: f.valor_reposicion,
      ...cambios,
    },
  });
};
const enBase = (s: S, id: number) =>
  s.db.prepare('SELECT nombre, numero_serie, valor_reposicion FROM activos WHERE id = ?').bind(id).first();

async function conRestricciones() {
  const x = await preparar();
  const { s, admin } = x;
  expect((await restringir(s, admin, 'numero_serie', { ver: 'costes.ver', motivo: 'Lo pide el seguro' })).status).toBe(
    200,
  );
  expect(
    (await restringir(s, admin, 'valor_reposicion', { cambiar: 'costes.gestionar', motivo: 'Lo fija Compras' })).status,
  ).toBe(200);
  return x;
}

describe('restricciones por campo', () => {
  it('quien no puede ver un campo lo recibe vacío, en la ficha, en la lista y por el código QR', async () => {
    const { s, admin, jefe, torno } = await conRestricciones();
    expect(await ficha(s, admin, torno)).toMatchObject({ numero_serie: 'SN-4711', valor_reposicion: 85000 });
    const suya = await ficha(s, jefe, torno);
    expect(suya.numero_serie).toBe('');
    // El valor sí lo ve (solo cambiarlo está restringido).
    expect(suya.valor_reposicion).toBe(85000);
    const lista = (await s.api('GET', '/api/activos', { as: jefe })).data;
    expect(lista.find((a) => a.id === torno)!.numero_serie).toBe('');
    const qr = (await s.api('GET', '/api/activos/codigo/{codigo}', { as: jefe, params: { codigo: 'TOR-N' } })).data;
    expect(qr.numero_serie).toBe('');
    expect(JSON.stringify(lista)).not.toContain('SN-4711');
    const mias = (await s.api('GET', '/api/restricciones/mias', { as: jefe })).data;
    expect(mias.activos).toEqual({ ocultos: ['numero_serie'], fijos: ['numero_serie', 'valor_reposicion'] });
  });

  it('puede cambiar la máquina, pero lo restringido se queda como estaba y cambiarlo da 403', async () => {
    const { s, jefe, torno } = await conRestricciones();
    expect((await guardar(s, jefe, torno, { nombre: 'Torno CNC Norte' })).status).toBe(200);
    expect(await enBase(s, torno)).toEqual({
      nombre: 'Torno CNC Norte',
      numero_serie: 'SN-4711',
      valor_reposicion: 85000,
    });
    const serie = await guardar(s, jefe, torno, { numero_serie: 'OTRO-1' });
    expect(serie.status).toBe(403);
    expect(await serie.text()).toContain('Número de serie');
    expect((await guardar(s, jefe, torno, { valor_reposicion: 1 })).status).toBe(403);
    // Ni siquiera con el valor de verdad sin verlo: si no, podría adivinarlo probando.
    expect((await guardar(s, jefe, torno, { numero_serie: 'SN-4711' })).status).toBe(403);
    expect(await enBase(s, torno)).toMatchObject({ numero_serie: 'SN-4711', valor_reposicion: 85000 });
    // En un alta solo puede dejarlos vacíos.
    const alta = await s.request('POST', '/api/activos', {
      as: jefe,
      body: { codigo: 'FRE-N', nombre: 'Fresadora', clase_id: 1, numero_serie: 'SN-9' },
    });
    expect(alta.status).toBe(403);
    const importar = await s.api('POST', '/api/importar/activos', {
      as: jefe,
      body: { filas: [{ codigo: 'FRE-N', nombre: 'Fresadora', clase: 'TOR', numero_serie: 'SN-9' }], validar: true },
    });
    expect(importar.data.errores[0]?.error).toContain('restringido');
  });

  it('no sale en los datos ni se encuentra buscando por él', async () => {
    const { s, admin, jefe } = await conRestricciones();
    const columnas = async (as: PersonaDePrueba) =>
      (await s.api('GET', '/api/datos/{tabla}', { as, params: { tabla: 'activos' } })).data.columnas.map(
        (c) => c.nombre,
      );
    expect(await columnas(admin)).toContain('Número de serie');
    expect(await columnas(jefe)).not.toContain('Número de serie');
    const buscar = async (as: PersonaDePrueba) =>
      (await s.api('GET', '/api/busqueda', { as, query: { q: 'SN-4711' } })).data.grupos.length;
    expect(await buscar(admin)).toBe(1);
    expect(await buscar(jefe)).toBe(0);
  });

  it('vale en la organización y en las de debajo; otra no se ve afectada y una de debajo puede poner la suya', async () => {
    const { s, adminNave, jefeSur, tornoSur, norte, nave } = await conRestricciones();
    expect((await ficha(s, jefeSur, tornoSur)).numero_serie).toBe('SN-4711');
    const enNave = (await s.api('GET', '/api/restricciones', { as: adminNave })).data.campos;
    expect(enNave.find((x) => x.campo === 'numero_serie')).toMatchObject({
      ver: 'costes.ver',
      heredada: true,
      organizacion_id: norte,
    });
    // La nave pone la suya, solo para cambiarlo; la de Norte no se quita desde allí.
    expect((await s.request('DELETE', '/api/restricciones/activos/numero_serie', { as: adminNave })).status).toBe(404);
    expect(
      (await restringir(s, adminNave, 'numero_serie', { cambiar: 'activos.editar', motivo: 'En la nave lo ven todos' }))
        .status,
    ).toBe(200);
    const tecNave = await s.persona({ rol: 'tecnico', organizacion_id: nave });
    const enLaNave = await s.maquina({ codigo: 'TOR-NV', organizacion_id: nave });
    await s.db.prepare("UPDATE activos SET numero_serie = 'SN-77' WHERE id = ?").bind(enLaNave).run();
    expect((await ficha(s, tecNave, enLaNave)).numero_serie).toBe('SN-77');
  });

  it('las pone quien administra, con motivo, con permisos que valen aquí, y queda en la auditoría', async () => {
    const { s, admin, jefe } = await preparar();
    expect((await restringir(s, jefe, 'numero_serie', { ver: 'costes.ver', motivo: 'x' })).status).toBe(403);
    expect((await restringir(s, admin, 'numero_serie', { ver: 'costes.ver' })).status).toBe(400);
    expect((await restringir(s, admin, 'numero_serie', { motivo: 'Nada' })).status).toBe(400);
    expect((await restringir(s, admin, 'numero_serie', { ver: 'catalogos.gestionar', motivo: 'x' })).status).toBe(400);
    expect((await restringir(s, admin, 'numero_serie', { ver: 'nada', motivo: 'x' })).status).toBe(400);
    expect(
      (
        await s.request('PUT', '/api/restricciones/activos/nombre', {
          as: admin,
          body: { ver: 'costes.ver', motivo: 'x' },
        })
      ).status,
    ).toBe(404);
    expect(
      (await restringir(s, admin, 'numero_serie', { ver: 'costes.ver', motivo: 'Lo pide el seguro' })).status,
    ).toBe(200);
    expect((await s.request('DELETE', '/api/restricciones/activos/numero_serie', { as: admin })).status).toBe(200);
    const { results } = await s.db
      .prepare("SELECT accion, detalle, motivo FROM auditoria WHERE accion LIKE 'restriccion.%' ORDER BY id")
      .all<{ accion: string; detalle: string; motivo: string }>();
    expect(results).toEqual([
      {
        accion: 'restriccion.puesta',
        detalle: 'Número de serie de la máquina: sin restricción → ver con costes.ver',
        motivo: 'Lo pide el seguro',
      },
      {
        accion: 'restriccion.quitada',
        detalle: 'Número de serie de la máquina: ver con costes.ver → sin restricción',
        motivo: '',
      },
    ]);
  });

  it('el coste por hora de una persona: quien gestiona personas sin el permiso no lo ve ni lo cambia', async () => {
    const { s, norte, admin } = await preparar();
    const jefa = await s.persona({ rol: 'responsable', organizacion_id: norte, nombre: 'Jefa Norte' });
    await s.db
      .prepare(
        "INSERT INTO usuario_permisos (usuario_id, organizacion_id, permiso, concedido, motivo) VALUES (?, ?, 'usuarios.gestionar', 1, 'prueba')",
      )
      .bind(jefa.id, norte)
      .run();
    await s.conSegundoFactor(jefa.id);
    const op = await s.persona({ rol: 'operador', organizacion_id: norte, nombre: 'Operaria' });
    await s.db.prepare('UPDATE usuarios SET coste_hora = 31.5 WHERE id = ?').bind(op.id).run();
    expect(
      (
        await s.request('PUT', '/api/restricciones/personas/coste_hora', {
          as: admin,
          body: { ver: 'compras.aprobar', motivo: 'Dato de nómina' },
        })
      ).status,
    ).toBe(200);
    const ve = async (as: PersonaDePrueba) =>
      (await s.api('GET', '/api/usuarios', { as })).data.find((p) => p.id === op.id)!.coste_hora;
    expect(await ve(admin)).toBe(31.5);
    expect(await ve(jefa)).toBeNull();
    expect((await s.request('PATCH', `/api/usuarios/${op.id}`, { as: jefa, body: { coste_hora: 20 } })).status).toBe(
      403,
    );
    // Lo demás sí lo cambia, y el coste sigue como estaba.
    expect((await s.request('PATCH', `/api/usuarios/${op.id}`, { as: jefa, body: { puesto: 'Torno' } })).status).toBe(
      200,
    );
    expect(await ve(admin)).toBe(31.5);
  });
});
