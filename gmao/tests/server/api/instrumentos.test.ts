import { describe, expect, it } from 'vitest';
import { revisarAvisos } from '../../../apps/server/src/features/notificaciones/infra/revisar.ts';
import { sumarDias } from '../../../apps/server/src/features/preventivo/domain/vencimiento.ts';
import { createTestServer } from '../support/server.ts';

const HOY = new Date().toISOString().slice(0, 10);
const hace = (d: number) => sumarDias(HOY, -d);

async function taller() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-01' });
  const lab = (await s.api('POST', '/api/proveedores', { as: admin, body: { codigo: 'LAB', nombre: 'Laboratorio' } }))
    .data.id;
  const punto = (
    await s.api('POST', '/api/puntos', {
      as: jefe,
      body: { activo_id: torno, nombre: 'Rodamiento', magnitud: 'VIBV', valor_alarma: 7 } as never,
    })
  ).data.id;
  const ficha = {
    ...{ codigo: 'VIB-01', nombre: 'Vibrómetro', magnitud: 'VIBV', error_maximo: 0.2 },
    ...{ cada_meses: 12, cada_motivo: 'Lo dice el fabricante' },
  };
  const alta = (b: object = {}, as = jefe) => s.api('POST', '/api/instrumentos', { as, body: { ...ficha, ...b } });
  const actuar = (id: number, b: object = {}, as = jefe) =>
    s.api('POST', '/api/instrumentos/{id}/actuaciones', {
      ...{ as, params: { id } },
      body: {
        ...{ tipo: 'calibracion', fecha: hace(100), proveedor_id: lab, certificado: 'C-1' },
        ...{ resultados: [{ referencia: 5, indicacion: 5.1, incertidumbre: 0.05, factor_k: 2 }], ...b },
      } as never,
    });
  const ver = async (id: number) => (await s.api('GET', '/api/instrumentos/{id}', { as: jefe, params: { id } })).data;
  const medir = (instrumento_id: number, fecha = HOY, valor = 3) =>
    s.api('POST', '/api/puntos/{id}/lecturas', {
      ...{ as: tec, params: { id: punto }, body: { valor, fecha, instrumento_id } },
    });
  return { s, jefe, tec, punto, lab, ficha, alta, actuar, ver, medir };
}

describe('aparatos de medida', () => {
  it('no se mide con él hasta calibrarlo, ni después de que falle', async () => {
    const t = await taller();
    const id = (await t.alta()).data.id;
    expect((await t.ver(id)).aptitud).toBe('pendiente');
    expect((await t.medir(id)).status).toBe(400);
    expect((await t.actuar(id)).data).toMatchObject({ resultado: 'conforme', dudosas: 0 });
    expect((await t.medir(id)).status).toBe(201);
    expect((await t.medir(id, hace(101))).status).toBe(400);
    await t.actuar(id, { tipo: 'verificacion', fecha: HOY, resultados: [{ referencia: 5, indicacion: 5.3 }] });
    expect((await t.medir(id)).status).toBe(400);
  });

  it('si llegó midiendo mal, lo medido desde la última buena se mira de una en una', async () => {
    const t = await taller();
    const id = (await t.alta()).data.id;
    await t.actuar(id);
    await t.medir(id, hace(50));
    await t.medir(id, hace(20));
    const r = await t.actuar(id, {
      fecha: hace(10),
      resultados: [
        { momento: 'antes', referencia: 5, indicacion: 5.4 },
        { momento: 'despues', referencia: 5, indicacion: 5.05 },
      ],
    });
    expect(r.data).toMatchObject({ resultado: 'conforme', dudosas: 2 });
    let f = await t.ver(id);
    expect(f.aptitud).toBe('apto');
    expect(f.actuaciones[0]).toMatchObject({ resultado_antes: 'no_conforme', resultado: 'conforme' });
    expect(f.actuaciones[0]!.resultados.map((x) => x.error)).toEqual([0.4, 0.05]);
    // Ni con retraso se apunta como buena una medida de esos días.
    expect((await t.medir(id, hace(15))).status).toBe(400);
    const evaluar = (nota: string) =>
      t.s.api('PUT', '/api/instrumentos/{id}/impactos/{impacto}', {
        ...{ as: t.jefe, params: { id, impacto: f.impactos[0]!.id }, body: { evaluacion: 'vale', nota } },
      });
    expect((await evaluar('')).status).toBe(400);
    expect((await evaluar('Aun con ese error queda lejos de la alarma')).status).toBe(200);
    f = await t.ver(id);
    expect(f.impactos.map((x) => x.evaluacion)).toEqual([null, 'vale']);
    const p = (await t.s.api('GET', '/api/puntos/{id}', { as: t.jefe, params: { id: t.punto } })).data;
    expect(p.lecturas.map((l) => l.en_duda).toSorted()).toEqual([0, 1]);
    // Si la calibración estaba mal apuntada, deja de haber dudas.
    const params = { id, actuacion: f.actuaciones[0]!.id };
    const anular = await t.s.api('POST', '/api/instrumentos/{id}/actuaciones/{actuacion}/anular', {
      ...{ as: t.jefe, params, body: { motivo: 'Era de otro aparato' } },
    });
    expect(anular.status).toBe(200);
    expect((await t.ver(id)).impactos).toEqual([]);
  });

  it('en casa se calibra con un patrón que valga ese día', async () => {
    const t = await taller();
    const id = (await t.alta()).data.id;
    const patron = (await t.alta({ codigo: 'PAT-01', es_patron: true })).data.id;
    const casa = { proveedor_id: null, certificado: '', fecha: hace(10) };
    expect((await t.actuar(id, casa)).status).toBe(400);
    expect((await t.actuar(id, { ...casa, patron_id: patron })).status).toBe(400);
    await t.actuar(patron);
    expect((await t.actuar(id, { ...casa, patron_id: patron })).status).toBe(201);
    expect((await t.actuar(id, { ...casa, patron_id: id })).status).toBe(400);
  });

  it('cambiar el error permitido no cambia lo decidido: pide calibrar otra vez', async () => {
    const t = await taller();
    const id = (await t.alta()).data.id;
    await t.actuar(id);
    const cambiar = (b: object) =>
      t.s.api('PUT', '/api/instrumentos/{id}', { as: t.jefe, params: { id }, body: { ...t.ficha, ...b } });
    expect((await cambiar({ magnitud: 'VIBA' })).status).toBe(409);
    expect((await cambiar({ error_maximo: 0.05 })).status).toBe(200);
    const f = await t.ver(id);
    expect([f.aptitud, f.actuaciones[0]!.resultado, f.actuaciones[0]!.error_maximo]).toEqual([
      ...['pendiente', 'conforme', 0.2],
    ]);
  });

  it('un código no se repite, sin punto ni resultado no se guarda, y el técnico no calibra', async () => {
    const t = await taller();
    const id = (await t.alta()).data.id;
    expect((await t.alta({ codigo: 'vib-01' })).status).toBe(409);
    expect((await t.actuar(id, { resultados: [] })).status).toBe(400);
    expect((await t.actuar(id, { certificado: '' })).status).toBe(400);
    expect((await t.actuar(id, {}, t.tec)).status).toBe(403);
    expect((await t.actuar(id, { resultados: [], resultado: 'conforme' })).status).toBe(201);
  });

  it('avisa antes de que caduque y sale en el panel', async () => {
    const t = await taller();
    const id = (await t.alta({ custodio_id: t.tec.id })).data.id;
    await t.actuar(id, { fecha: hace(350) });
    await revisarAvisos(t.s.db, HOY);
    const { data } = await t.s.api('GET', '/api/notificaciones', { as: t.tec });
    expect(data.lista.filter((x) => x.enlace === `/instrumentos/${id}`)).toHaveLength(1);
    const panel = await t.s.api('GET', '/api/panel', { as: t.jefe });
    expect(panel.data.caducidades).toContainEqual(expect.objectContaining({ tipo: 'instrumento', id }));
  });
});
