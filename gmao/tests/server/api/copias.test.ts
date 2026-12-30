import { describe, expect, it } from 'vitest';
import { revisarCopias } from '../../../apps/server/src/features/copias/infra/http.ts';
import { createTestServer } from '../support/server.ts';

type S = ReturnType<typeof createTestServer>;

/** La cuenta técnica del programa de copias, con un rol que gestiona los ajustes. */
async function programaDeCopias(s: S) {
  const admin = await s.persona({ rol: 'administrador' });
  const cuenta = await s.api('POST', '/api/cuentas-tecnicas', {
    as: admin,
    body: { nombre: 'Copias', finalidad: 'Informar de las copias', rol: 'administrador', responsable_id: admin.id },
  });
  expect(cuenta.status).toBe(201);
  return { admin, headers: { authorization: `Bearer ${cuenta.data.credencial}` } };
}
const informar = (s: S, headers: Record<string, string>, body: Record<string, unknown>) =>
  s.request('POST', '/api/v1/copias/registro', { headers, body });
const avisos = (s: S) =>
  s.db
    .prepare("SELECT usuario_id, texto FROM notificaciones WHERE tipo = 'copia'")
    .all<{ usuario_id: number; texto: string }>()
    .then((r) => r.results);

describe('copias de seguridad: registro y aviso', () => {
  it('el programa de copias informa y se ve el estado; si una falla se avisa una vez al día', async () => {
    const s = createTestServer();
    const { admin, headers } = await programaDeCopias(s);
    const vacio = await s.api('GET', '/api/copias', { as: admin });
    expect(vacio.data).toMatchObject({ registro: [], alerta: null });
    // Sin nada informado, no se avisa.
    expect(await revisarCopias(s.db, new Date())).toBe(0);

    const bien = await informar(s, headers, {
      operacion: 'crear',
      resultado: 'bien',
      copia: 'gmao-2026-12-30.copia',
      entorno: 'produccion',
      bytes: 1234,
      segundos: 3.5,
    });
    expect(bien.status).toBe(201);
    expect((await s.api('GET', '/api/copias', { as: admin })).data.alerta).toBeNull();

    expect(
      (await informar(s, headers, { operacion: 'crear', resultado: 'mal', entorno: 'produccion', detalle: 'Sin red' }))
        .status,
    ).toBe(201);
    const estado = await s.api('GET', '/api/copias', { as: admin });
    expect(estado.data.alerta).toBe('La última copia falló: Sin red');
    expect(estado.data.registro.map((r) => r.resultado)).toEqual(['mal', 'bien']);

    const ahora = new Date();
    expect(await revisarCopias(s.db, ahora)).toBeGreaterThan(0);
    expect(await revisarCopias(s.db, ahora)).toBe(0);
    const recibidos = await avisos(s);
    expect(recibidos.some((a) => a.usuario_id === admin.id && a.texto.includes('Sin red'))).toBe(true);
  });

  it('solo informa una cuenta técnica que gestione los ajustes, y con datos válidos', async () => {
    const s = createTestServer();
    const { admin, headers } = await programaDeCopias(s);
    const cookie = await s.request('POST', '/api/v1/copias/registro', {
      as: admin,
      body: { operacion: 'crear', resultado: 'bien', entorno: 'produccion' },
    });
    expect(cookie.status).toBe(403);
    const tecnico = await s.persona({ rol: 'administrador' });
    const sinPermiso = await s.api('POST', '/api/cuentas-tecnicas', {
      as: tecnico,
      body: { nombre: 'Sensores', finalidad: 'Medidas', rol: 'tecnico', responsable_id: tecnico.id },
    });
    const otra = await informar(
      s,
      { authorization: `Bearer ${sinPermiso.data.credencial}` },
      { operacion: 'crear', resultado: 'bien', entorno: 'produccion' },
    );
    expect(otra.status).toBe(403);
    for (const malo of [
      { operacion: 'borrar', resultado: 'bien', entorno: 'produccion' },
      { operacion: 'crear', resultado: 'quizá', entorno: 'produccion' },
      { operacion: 'crear', resultado: 'bien', entorno: 'otro' },
      { operacion: 'crear', resultado: 'bien', entorno: 'produccion', bytes: -1 },
    ])
      expect((await informar(s, headers, malo)).status).toBe(400);
    const n = await s.db.prepare('SELECT COUNT(*) AS n FROM copias_registro').first<number>('n');
    expect(n).toBe(0);
    // Quien no gestiona los ajustes no ve el registro.
    const jefa = await s.persona({ rol: 'responsable' });
    expect((await s.request('GET', '/api/copias', { as: jefa })).status).toBe(403);
  });

  it('avisa si hace demasiado que no hay una copia buena, o si la última comprobación falló', async () => {
    const s = createTestServer();
    const { admin, headers } = await programaDeCopias(s);
    await informar(s, headers, { operacion: 'crear', resultado: 'bien', entorno: 'produccion' });
    await s.db.prepare("UPDATE copias_registro SET creado = datetime('now', '-30 hours')").run();
    expect((await s.api('GET', '/api/copias', { as: admin })).data.alerta).toMatch(
      /^No hay una copia buena desde hace 3\d horas$/,
    );
    await informar(s, headers, { operacion: 'crear', resultado: 'bien', entorno: 'produccion' });
    await informar(s, headers, {
      operacion: 'restaurar',
      resultado: 'mal',
      entorno: 'prueba',
      detalle: 'Esta copia es de una instalación de pruebas: no se restaura sobre producción',
    });
    expect((await s.api('GET', '/api/copias', { as: admin })).data.alerta).toBe(
      'La última restauración falló: Esta copia es de una instalación de pruebas: no se restaura sobre producción',
    );
  });
});
