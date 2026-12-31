import { describe, expect, it } from 'vitest';
import { avisosDeNormas } from '../../../apps/server/src/features/normas/infra/avisos.ts';
import { createTestServer } from '../support/server.ts';

type Alcance = {
  activos: number[];
  clases: number[];
  documentos: number[];
  habilitaciones: string[];
  inspecciones: string[];
};
const dia = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const VACIO: Alcance = { activos: [], clases: [], documentos: [], habilitaciones: [], inspecciones: [] };

async function taller() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const alta = (origen: 'ley' | 'norma' = 'ley', codigo = 'RD 614/2001', as = jefe) =>
    s.api('POST', '/api/normas', { as, body: { origen, codigo, titulo: 'Riesgo eléctrico' } });
  const id = (await alta()).data.id;
  const params = { id };
  const version = (edicion: string, desde: string, impacto = 'Nada', as = jefe) =>
    s.api('PUT', '/api/normas/{id}/version', { as, params, body: { edicion, desde, impacto } });
  const ver = async (as = jefe) => (await s.api('GET', '/api/normas/{id}', { as, params })).data;
  const aprobar = async (as = admin) => {
    const v = (await ver()).versiones.find((x) => x.aprobada === null)!;
    const body = { version: v.id, desde: v.desde, impacto: v.impacto };
    return s.api('POST', '/api/normas/{id}/aprobar', { as, params, body });
  };
  return { s, admin, jefe, tec, alta, id, params, version, ver, aprobar };
}

describe('leyes, normas y requisitos', () => {
  it('una versión nueva no vale hasta que otra persona la aprueba y llega su día', async () => {
    const t = await taller();
    expect((await t.ver()).situacion).toBe('sin_aprobar');
    await t.version('2001', '2001-06-21');
    expect((await t.ver()).no_puede_aprobar).not.toBe('');
    expect((await t.aprobar(t.jefe)).status).toBe(403);
    expect((await t.aprobar()).status).toBe(200);
    const vale = (await t.ver()).vale;
    await t.version('2027', dia(30));
    expect(await t.ver()).toMatchObject({ vale, situacion: 'vale' });
    await t.aprobar();
    expect(await t.ver()).toMatchObject({ vale, situacion: 'vale' });
    const [fila] = (await t.s.api('GET', '/api/normas', { as: t.tec })).data;
    expect(fila).toMatchObject({ edicion: '2001', por_aprobar: false, mirada: dia(0) });
  });

  it('se aprueba lo que se ha leído, y diciendo qué hay que hacer', async () => {
    const t = await taller();
    await t.version('2001', '2001-06-21', '');
    expect((await t.aprobar()).status).toBe(409);
    await t.version('2001', '2001-06-21', 'Revisar los cuadros');
    const v = (await t.ver()).versiones[0]!;
    const body = { version: v.id, desde: v.desde, impacto: 'Nada' };
    expect((await t.s.api('POST', '/api/normas/{id}/aprobar', { as: t.admin, params: t.params, body })).status).toBe(
      409,
    );
    // Lo aprobado no se toca: el siguiente cambio es otra versión.
    await t.aprobar();
    await t.version('2002', '2002-01-01');
    expect((await t.ver()).versiones.map((x) => x.edicion)).toEqual(['2002', '2001']);
    expect((await t.s.api('DELETE', '/api/normas/{id}/version', { as: t.jefe, params: t.params })).status).toBe(200);
    expect((await t.ver()).versiones.map((x) => x.edicion)).toEqual(['2001']);
  });

  it('lo que no es una ley lo puede aprobar quien lo prepara, y no se cambia el origen para saltárselo', async () => {
    const t = await taller();
    const { id } = (await t.alta('norma', 'UNE 1')).data;
    const params = { id };
    await t.s.api('PUT', '/api/normas/{id}/version', {
      ...{ as: t.jefe, params, body: { edicion: '2010', desde: '2010-01-01', impacto: 'Nada' } },
    });
    const { versiones } = (await t.s.api('GET', '/api/normas/{id}', { as: t.jefe, params })).data;
    const body = { version: versiones[0]!.id, desde: '2010-01-01', impacto: 'Nada' };
    expect((await t.s.api('POST', '/api/normas/{id}/aprobar', { as: t.jefe, params, body })).status).toBe(200);
    expect((await t.alta('norma', 'UNE 1')).status).toBe(409);
    await t.version('2001', '2001-06-21');
    const cambio = { origen: 'norma', codigo: 'RD 614/2001', titulo: 'Riesgo eléctrico' } as const;
    const cambiar = (as = t.jefe) => t.s.api('PUT', '/api/normas/{id}', { as, params: t.params, body: cambio });
    expect((await cambiar()).status).toBe(409);
    expect((await cambiar(t.admin)).status).toBe(200);
  });

  it('dice a qué máquinas, planes, documentos y personas afecta', async () => {
    const t = await taller();
    const trafo = await t.s.maquina({ codigo: 'CT-01' });
    const otra = await t.s.maquina({ codigo: 'TOR-01' });
    for (const m of [trafo, otra])
      await t.s.db
        .prepare(
          `INSERT INTO planes (activo_id, titulo, frecuencia_tipo, frecuencia_valor, ultima_fecha)
           VALUES (?, 'Revisión', 'dias', 30, '2026-01-01')`,
        )
        .bind(m)
        .run();
    await t.s.db
      .prepare("INSERT INTO usuario_habilitaciones (usuario_id, tipo) VALUES (?, 'ELEC-CUA')")
      .bind(t.tec.id)
      .run();
    const poner = (body: Partial<Alcance>, as = t.jefe) =>
      t.s.api('PUT', '/api/normas/{id}/alcance', { as, params: t.params, body: { ...VACIO, ...body } });
    expect((await poner({ activos: [trafo], habilitaciones: ['ELEC-CUA'] })).status).toBe(200);
    const { afecta, alcance } = await t.ver();
    expect(alcance.activos).toEqual([trafo]);
    expect(afecta.maquinas.map((m) => m.id)).toEqual([trafo]);
    expect(afecta.planes.map((p) => p.nombre)).toEqual(['CT-01 · Revisión']);
    expect(afecta.habilitaciones).toMatchObject([{ codigo: 'ELEC-CUA', personas: 1 }]);
    expect((await poner({ activos: [999] })).status).toBe(400);
    // Sustituye, y la máquina de otra organización no se puede poner.
    const ajena = await t.s.maquina({ codigo: 'X-1', organizacion_id: await t.s.organizacion() });
    expect((await poner({ activos: [ajena] })).status).toBe(400);
    await poner({});
    expect((await t.ver()).afecta.maquinas).toEqual([]);
  });

  it('avisa cuando toca mirarla y cuando empieza a aplicarse', async () => {
    const t = await taller();
    expect(await avisosDeNormas(t.s.db, dia(0))).toEqual([]);
    const [toca] = await avisosDeNormas(t.s.db, dia(370));
    expect(toca).toMatchObject({ para: 'documentos.editar', enlace: `/normas/${t.id}` });
    await t.version('2027', dia(10));
    await t.aprobar();
    expect((await avisosDeNormas(t.s.db, dia(10))).map((x) => x.texto)).toEqual(['Ya se aplica RD 614/2001, 2027']);
    const body = { nota: 'En el BOE: igual' };
    expect(
      (await t.s.api('POST', '/api/normas/{id}/comprobaciones', { as: t.jefe, params: t.params, body })).status,
    ).toBe(201);
  });

  it('dejar de aplicarla no la borra, y en otra organización no existe', async () => {
    const t = await taller();
    const retirar = (as = t.admin) =>
      t.s.api('POST', '/api/normas/{id}/retirar', { as, params: t.params, body: { motivo: 'Derogada' } });
    const ajeno = await t.s.persona({ rol: 'administrador', organizacion_id: await t.s.organizacion() });
    expect((await retirar(ajeno)).status).toBe(404);
    expect((await retirar(t.tec)).status).toBe(403);
    expect((await retirar()).status).toBe(200);
    expect((await retirar()).status).toBe(409);
    expect(await t.ver()).toMatchObject({ situacion: 'retirada', retirada_motivo: 'Derogada' });
    expect((await t.version('x', dia(1))).status).toBe(409);
  });
});
