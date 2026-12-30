import { describe, expect, it } from 'vitest';
import { revisarAvisos } from '../../../apps/server/src/features/notificaciones/infra/revisar.ts';
import { createTestServer, type PersonaDePrueba } from '../support/server.ts';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]).toString('base64');
const HOY = new Date().toISOString().slice(0, 10);
const enDias = (n: number) => new Date(Date.parse(HOY) + n * 86_400_000).toISOString().slice(0, 10);

async function taller() {
  const s = await createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const otro = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-1', clase: 'TOR' });
  const sierra = await s.maquina({ codigo: 'SIE-1', clase: 'SIE' });
  const ver = async (id: number, as = jefe) =>
    (await s.api('GET', '/api/documentos/{id}', { as, params: { id } })).data;
  const crear = async (mas: object = {}) =>
    (
      await s.api('POST', '/api/documentos', {
        as: jefe,
        body: {
          ...{ codigo: 'MAN-1', titulo: 'Manual del torno', tipo: 'manual', procedencia: 'fabricante' },
          activos: [torno],
          ...mas,
        },
      })
    ).data.id;
  /** Escribe algo en el borrador y lo envía a aprobar. */
  const enviar = async (id: number, as = jefe) => {
    const d = await ver(id, as);
    const params = { id };
    await s.api('PUT', '/api/documentos/{id}/borrador', {
      as,
      params,
      body: { cambios: 'x', contenido: 'Pasos', version: d.version },
    });
    return s.api('POST', '/api/documentos/{id}/enviar', { as, params, body: { version: d.version + 1 } });
  };
  const aprobar = async (id: number, as: PersonaDePrueba = otro, mas: object = {}) =>
    s.api('POST', '/api/documentos/{id}/aprobar', {
      as,
      params: { id },
      body: { version: (await ver(id)).version, ...mas },
    });
  const nueva = async (id: number, copiar = false) =>
    s.api('POST', '/api/documentos/{id}/revisiones', {
      as: jefe,
      params: { id },
      body: { cambios: 'Otra', copiar, version: (await ver(id)).version },
    });
  const subir = (revision: number, as = jefe) =>
    s.api('POST', '/api/adjuntos', {
      as,
      body: { entidad: 'revision', entidad_id: revision, nombre: 'm.png', tipo: 'image/png', datos: PNG },
    });
  return { s, jefe, otro, tec, torno, sierra, ver, crear, enviar, aprobar, nueva, subir };
}

describe('documentos con revisiones', () => {
  it('un técnico solo ve lo aprobado que vale, y solo sus archivos', async () => {
    const { s, jefe, tec, torno, sierra, ver, crear, enviar, aprobar, nueva, subir } = await taller();
    const id = await crear();
    const lista = async (activo_id?: number) =>
      (await s.api('GET', '/api/documentos', { as: tec, query: { activo_id } })).data.map((d) => d.codigo);
    const abrir = async (n: number) => (await s.request('GET', `/api/adjuntos/${n}`, { as: tec })).status;
    const a1 = (await subir((await ver(id)).revisiones[0]!.id)).data.id;
    expect([await lista(), await abrir(a1)]).toEqual([[], 404]);
    expect((await s.api('GET', '/api/documentos/{id}', { as: tec, params: { id } })).status).toBe(404);
    expect((await enviar(id)).status).toBe(200);
    expect((await aprobar(id)).status).toBe(200);
    expect([await lista(), await lista(torno), await lista(sierra)]).toEqual([['MAN-1'], ['MAN-1'], []]);
    expect(await abrir(a1)).toBe(200);

    // La segunda se prepara sin que cambie lo que ve el técnico, y al aprobarla la primera deja de valer.
    await nueva(id, true);
    const d = await ver(id);
    expect(d.revisiones.map((r) => [r.numero, r.vale, r.archivos.length])).toEqual([
      [2, false, 1],
      [1, true, 1],
    ]);
    expect((await ver(id, tec)).revisiones.map((r) => r.numero)).toEqual([1]);
    await enviar(id);
    await aprobar(id);
    expect((await ver(id, tec)).revisiones.map((r) => r.numero)).toEqual([2]);
    expect(await abrir(a1)).toBe(404);
    expect((await s.request('GET', `/api/adjuntos/${a1}`, { as: jefe })).status).toBe(200);
    const manifiesto = await s.db
      .prepare('SELECT manifiesto FROM documento_revisiones WHERE numero = 2')
      .first<{ manifiesto: string }>();
    expect(JSON.parse(manifiesto!.manifiesto)).toEqual([
      { nombre: 'm.png', huella: expect.stringMatching(/^[0-9a-f]{64}$/) as string },
    ]);
  });

  it('lo enviado y lo aprobado no se cambia', async () => {
    const { s, jefe, otro, tec, ver, crear, enviar, aprobar, subir } = await taller();
    const id = await crear();
    const params = { id };
    const vacio = await s.api('POST', '/api/documentos/{id}/enviar', { as: jefe, params, body: { version: 1 } });
    expect(vacio.status).toBe(409);
    const rev = (await ver(id)).revisiones[0]!.id;
    const archivo = (await subir(rev)).data.id;
    await enviar(id);
    const tocar = async () => {
      const version = (await ver(id)).version;
      return [
        (await subir(rev)).status,
        (await s.api('DELETE', '/api/adjuntos/{id}', { as: jefe, params: { id: archivo } })).status,
        (await s.api('PUT', '/api/documentos/{id}/borrador', { as: jefe, params, body: { cambios: 'y', version } }))
          .status,
      ];
    };
    expect(await tocar()).toEqual([409, 409, 409]);
    const devolver = (as: PersonaDePrueba, version: number) =>
      s.api('POST', '/api/documentos/{id}/devolver', { as, params, body: { motivo: 'Falta la página 3', version } });
    const { version } = await ver(id);
    expect((await devolver(tec, version)).status).toBe(403);
    expect((await devolver(otro, version - 1)).status).toBe(409);
    expect((await devolver(otro, version)).status).toBe(200);
    expect((await s.api('GET', '/api/notificaciones', { as: jefe })).data).toMatchObject({
      lista: [{ texto: expect.stringContaining('Falta la página 3') as string }],
    });
    await enviar(id);
    await aprobar(id);
    expect(await tocar()).toEqual([409, 409, 409]);
    expect((await ver(id)).eventos.map((e) => e.tipo)).toEqual(['publicada', 'enviada', 'devuelta', 'enviada']);
  });

  it('uno de seguridad lo aprueba otra persona', async () => {
    const { s, jefe, otro, ver, crear, enviar, aprobar, subir } = await taller();
    const id = await crear({ critico: true });
    await subir((await ver(id)).revisiones[0]!.id, jefe);
    await enviar(id, otro);
    // El jefe solo subió el archivo, y el otro lo escribió y lo envió: ninguno de los dos puede.
    expect((await aprobar(id, jefe)).status).toBe(403);
    expect((await aprobar(id, otro)).status).toBe(403);
    expect((await ver(id)).no_puede_aprobar).toContain('otra persona');
    expect((await aprobar(id, await s.persona({ rol: 'responsable' }))).status).toBe(200);
    // Uno normal sí lo puede aprobar quien lo prepara.
    const normal = await crear({ codigo: 'MAN-2' });
    await enviar(normal);
    expect((await aprobar(normal, jefe)).status).toBe(200);
  });

  it('una revisión con fecha futura espera a su día', async () => {
    const { ver, crear, enviar, aprobar, nueva } = await taller();
    const id = await crear();
    await enviar(id);
    await aprobar(id);
    await nueva(id);
    await enviar(id);
    expect((await aprobar(id, undefined, { vigor_desde: enDias(-1) })).status).toBe(400);
    expect((await aprobar(id, undefined, { vigor_desde: enDias(10) })).status).toBe(200);
    expect((await ver(id)).revisiones.map((r) => [r.numero, r.vale, r.vigor_hasta])).toEqual([
      [2, false, null],
      [1, true, enDias(10)],
    ]);
    await nueva(id);
    await enviar(id);
    expect((await aprobar(id)).status).toBe(409);
  });

  it('al retirarlo por riesgo deja de verse y se avisa a quien trabaja en esas máquinas', async () => {
    const { s, jefe, otro, tec, torno, sierra, ver, crear, enviar, aprobar, nueva } = await taller();
    const lejos = await s.persona({ rol: 'tecnico' });
    for (const [persona, maquina] of [
      [tec, torno],
      [lejos, sierra],
    ] as const)
      await s.db
        .prepare(
          "INSERT INTO ordenes (titulo, tipo, activo_id, estado, asignado_id) VALUES ('x', 'correctiva', ?, 'en_curso', ?)",
        )
        .bind(maquina, persona.id)
        .run();
    const id = await crear();
    await enviar(id);
    await aprobar(id);
    const params = { id };
    const { version } = await ver(id);
    const r = await s.api('POST', '/api/documentos/{id}/retirar', {
      as: otro,
      params,
      body: { motivo: 'Par de apriete equivocado', riesgo: true, version },
    });
    expect(r.data).toEqual({ ok: true, avisados: 1 });
    const avisos = async (as: PersonaDePrueba) =>
      (
        await s.db
          .prepare("SELECT COUNT(*) AS n FROM notificaciones WHERE usuario_id = ? AND texto LIKE 'NO USAR%'")
          .bind(as.id)
          .first<{ n: number }>()
      )?.n;
    expect([await avisos(tec), await avisos(lejos), await avisos(jefe)]).toEqual([1, 0, 1]);
    expect((await s.api('GET', '/api/documentos/{id}', { as: tec, params })).status).toBe(404);
    expect(await ver(id)).toMatchObject({ situacion: 'retirado', retirado_motivo: 'Par de apriete equivocado' });
    // No vuelve solo: hace falta aprobar otra revisión.
    await nueva(id, true);
    expect((await ver(id)).situacion).toBe('retirado');
    await enviar(id);
    await aprobar(id);
    expect((await ver(id, tec)).situacion).toBe('vigente');
  });

  it('avisa un mes antes de revisarlo o de que caduque, una sola vez', async () => {
    const { s, jefe, tec, crear, enviar, aprobar } = await taller();
    const id = await crear({ responsable_id: tec.id });
    await enviar(id);
    await aprobar(id, jefe, { revisar: enDias(40), caduca: enDias(90) });
    expect(await revisarAvisos(s.db, enDias(9))).toBe(0);
    expect(await revisarAvisos(s.db, enDias(10))).toBe(1);
    await revisarAvisos(s.db, enDias(11));
    const { results } = await s.db.prepare('SELECT texto FROM notificaciones WHERE usuario_id = ?').bind(tec.id).all();
    expect(results).toEqual([{ texto: `MAN-1 «Manual del torno»: hay que revisarlo el ${enDias(40)}` }]);
  });

  it('valida la ficha, no mezcla organizaciones y borra lo que nunca se aprobó', async () => {
    const { s, jefe, tec, torno, ver, crear } = await taller();
    const otra = await s.organizacion();
    const id = await crear();
    const alta = (mas: object, as = jefe) =>
      s
        .api('POST', '/api/documentos', {
          as,
          body: { codigo: 'X-1', titulo: 'X', tipo: 'plano', procedencia: 'interno', activos: [torno], ...mas },
        })
        .then((r) => r.status);
    expect(await alta({}, tec)).toBe(403);
    expect(await alta({ codigo: 'man-1' })).toBe(409);
    expect(await alta({ activos: [] })).toBe(400);
    expect(await alta({ activos: [9999] })).toBe(400);
    expect(await alta({ responsable_id: 9999 })).toBe(400);
    expect(await alta({ activos: [], general: true })).toBe(201);
    const deOtra = await s.persona({ rol: 'responsable', organizacion_id: otra });
    expect((await s.api('GET', '/api/documentos', { as: deOtra })).data).toEqual([]);
    expect((await s.api('GET', '/api/documentos/{id}', { as: deOtra, params: { id } })).status).toBe(404);
    expect(await alta({ codigo: 'MAN-1', activos: [], general: true }, deOtra)).toBe(201);

    const d = await ver(id);
    const ficha = (version: number) =>
      s.api('PUT', '/api/documentos/{id}', {
        as: jefe,
        params: { id },
        body: { codigo: 'MAN-9', titulo: 'Nuevo', tipo: 'manual', procedencia: 'interno', activos: [torno], version },
      });
    expect((await ficha(d.version)).status).toBe(200);
    expect((await ficha(d.version)).status).toBe(409);
    expect(await ver(id)).toMatchObject({ codigo: 'MAN-9', activos: [{ codigo: 'TOR-1' }] });
    const borrar = await s.api('DELETE', '/api/documentos/{id}/borrador', { as: jefe, params: { id } });
    expect(borrar.data).toEqual({ borrado: true });
    expect((await s.api('GET', '/api/documentos/{id}', { as: jefe, params: { id } })).status).toBe(404);
  });

  it('quien solo tiene algunas máquinas no ve los documentos de otras', async () => {
    const { s, tec, torno, sierra, crear, enviar, aprobar } = await taller();
    for (const [codigo, mas] of [
      ['A', { activos: [torno] }],
      ['B', { activos: [sierra] }],
      ['C', { activos: [], general: true }],
    ] as const) {
      const id = await crear({ codigo, titulo: codigo, ...mas });
      await enviar(id);
      await aprobar(id);
    }
    await s.db.prepare('INSERT INTO usuario_activos (usuario_id, activo_id) VALUES (?, ?)').bind(tec.id, sierra).run();
    const docs = (await s.api('GET', '/api/documentos', { as: tec })).data;
    expect(docs.map((d) => d.codigo).sort()).toEqual(['B', 'C']);
    const b = (await s.api('GET', '/api/busqueda', { as: tec, query: { q: 'MAN' } })).data;
    expect(b.grupos.filter((g) => g.tipo === 'documentacion')).toEqual([]);
  });
});
