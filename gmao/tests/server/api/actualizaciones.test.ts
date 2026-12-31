import { describe, expect, it } from 'vitest';
import { revisarVersion } from '../../../apps/server/src/features/version/infra/actualizaciones.ts';
import { createTestServer, type PersonaDePrueba } from '../support/server.ts';

type S = ReturnType<typeof createTestServer>;

/** El próximo martes a las 23:30 (hora de Madrid) que quede a más de dos días. */
function proximoMartes(): string {
  const d = new Date(Date.now() + 3 * 86_400_000);
  while (d.getUTCDay() !== 2) d.setUTCDate(d.getUTCDate() + 1);
  return `${d.toISOString().slice(0, 10)} 23:30`;
}

async function preparar() {
  const s = createTestServer();
  const central = await s.persona({ rol: 'administrador', nombre: 'Central' });
  const norte = await s.organizacion({ nombre: 'Norte', estado: 'activa' });
  const sur = await s.organizacion({ nombre: 'Sur', estado: 'activa' });
  const adminNorte = await s.persona({ rol: 'administrador', nombre: 'Admin Norte', organizacion_id: norte });
  const adminSur = await s.persona({ rol: 'administrador', nombre: 'Admin Sur', organizacion_id: sur });
  return { s, central, norte, sur, adminNorte, adminSur };
}

const avisos = (s: S, p: PersonaDePrueba) =>
  s.db
    .prepare("SELECT texto FROM notificaciones WHERE usuario_id = ? AND tipo = 'actualizacion' ORDER BY id")
    .bind(p.id)
    .all<{ texto: string }>()
    .then((r) => r.results.map((x) => x.texto));

const fijarVentana = (s: S, as: PersonaDePrueba, dias: number[], desde: string, hasta: string) =>
  s.request('POST', '/api/actualizaciones/ventana', { as, body: { dias, desde, hasta } });

const anuncio = {
  version: '0.2.0',
  tipo: 'evolutiva',
  resumen: 'Expedientes de soporte y observabilidad',
  prevalidacion: 'Ensayo de migraciones bien; instalada en pruebas',
};

describe('actualizaciones anunciadas', () => {
  it('cada organización elige su ventana dentro de la de la instalación', async () => {
    const { s, central, adminNorte } = await preparar();
    const tecnico = await s.persona({ rol: 'tecnico' });
    expect((await fijarVentana(s, tecnico, [1], '22:00', '23:00')).status).toBe(403);
    // La de la central es el límite de todas.
    expect((await fijarVentana(s, central, [1, 2, 3, 4, 5], '22:00', '06:00')).status).toBe(200);
    expect((await fijarVentana(s, adminNorte, [2], '21:00', '23:00')).status).toBe(400);
    expect((await fijarVentana(s, adminNorte, [2], '23:00', '01:00')).status).toBe(200);
    const r = await s.api('GET', '/api/actualizaciones', { as: adminNorte });
    expect(r.data).toMatchObject({
      zona: 'Europe/Madrid',
      instalada: '0.1.0',
      limite: { dias: [1, 2, 3, 4, 5], desde: '22:00', hasta: '06:00' },
      ventana: { dias: [2], desde: '23:00', hasta: '01:00' },
      ventana_cabe: true,
      puede_anunciar: false,
    });
    expect((await s.api('GET', '/api/actualizaciones', { as: tecnico })).status).toBe(403);
  });

  it('se anuncia con aviso, comprobada y en la ventana, y avisa a cada organización', async () => {
    const { s, central, adminNorte, adminSur } = await preparar();
    await fijarVentana(s, central, [1, 2, 3, 4, 5], '22:00', '06:00');
    await fijarVentana(s, adminNorte, [2], '23:00', '01:00');
    // Sur prefiere los lunes: el martes le cae fuera.
    await fijarVentana(s, adminSur, [1], '22:00', '23:00');
    const anunciar = (as: PersonaDePrueba, body: Record<string, unknown>) =>
      s.request('POST', '/api/actualizaciones', { as, body });
    const previsto = proximoMartes();
    expect((await anunciar(adminNorte, { ...anuncio, previsto })).status).toBe(403);
    expect((await anunciar(central, { ...anuncio, previsto, prevalidacion: '' })).status).toBe(400);
    expect((await anunciar(central, { ...anuncio, previsto: previsto.replace('23:30', '12:00') })).status).toBe(400);
    expect((await anunciar(central, { ...anuncio, version: '0.1.0', previsto })).status).toBe(409);
    const r = await anunciar(central, { ...anuncio, previsto });
    expect(r.status).toBe(201);
    const { id, fuera_de_ventana } = (await r.json()) as { id: number; fuera_de_ventana: { nombre: string }[] };
    expect(fuera_de_ventana.map((o) => o.nombre)).toEqual(['Sur']);
    expect((await anunciar(central, { ...anuncio, previsto })).status).toBe(409);
    const [n] = await avisos(s, adminNorte);
    expect(n).toMatch(/^Actualización a la versión 0\.2\.0 el \d\d\/\d\d\/\d{4} a las 23:30: Expedientes/);
    expect((await avisos(s, adminSur))[0]).toContain('fuera de vuestra ventana');
    expect((await avisos(s, central)).length).toBe(1);
    const visto = await s.api('GET', '/api/actualizaciones', { as: adminNorte });
    expect(visto.data.anuncios[0]).toMatchObject({ id, estado: 'anunciada', en_mi_ventana: true });
    // Se cancela con motivo, y solo si no está instalada.
    const cancelar = await s.request('POST', `/api/actualizaciones/${id}/cancelar`, {
      as: central,
      body: { motivo: 'Falla en pruebas' },
    });
    expect(cancelar.status).toBe(200);
    expect(
      (await s.request('POST', `/api/actualizaciones/${id}/cancelar`, { as: central, body: { motivo: 'Otra vez' } }))
        .status,
    ).toBe(409);
    expect((await avisos(s, adminNorte)).at(-1)).toBe(
      'Se cancela la actualización a la versión 0.2.0: Falla en pruebas',
    );
  });

  it('una de emergencia es de seguridad o urgente, lleva motivo y queda en la auditoría', async () => {
    const { s, central } = await preparar();
    await fijarVentana(s, central, [1, 2, 3, 4, 5], '22:00', '06:00');
    const anunciar = (body: Record<string, unknown>) =>
      s.request('POST', '/api/actualizaciones', { as: central, body });
    expect((await anunciar({ ...anuncio, emergencia: true, motivo_emergencia: 'Ya' })).status).toBe(400);
    expect((await anunciar({ ...anuncio, tipo: 'seguridad', emergencia: true })).status).toBe(400);
    const r = await anunciar({
      version: '0.1.1',
      tipo: 'seguridad',
      resumen: 'Corrige el acceso a los adjuntos',
      emergencia: true,
      motivo_emergencia: 'Vulnerabilidad publicada',
    });
    expect(r.status).toBe(201);
    const a = await s.db
      .prepare("SELECT motivo FROM auditoria WHERE accion = 'actualizacion.emergencia'")
      .first<string>('motivo');
    expect(a).toBe('Vulnerabilidad publicada');
  });

  it('la versión en marcha da por hecha la actualización, y avisa de la que se retrasa', async () => {
    const { s, central, adminNorte } = await preparar();
    const ahora = new Date();
    // Anunciadas antes de desplegar: la 0.1.0 (la que está en marcha) y una 9.0.0 que tenía que estar hace tres días.
    const hace = (h: number) => new Date(ahora.getTime() - h * 3_600_000).toISOString().replace('T', ' ').slice(0, 19);
    await s.db
      .prepare(
        `INSERT INTO actualizaciones (version, tipo, resumen, previsto, creada) VALUES
           ('0.1.0', 'evolutiva', 'Primera', ?1, ?1), ('9.0.0', 'evolutiva', 'Lejana', ?2, ?2)`,
      )
      .bind(hace(2), hace(72))
      .run();
    const env = { DB: s.db, CF_VERSION_METADATA: { id: 'despliegue-1' } };
    expect(await revisarVersion(env, ahora)).toBe(2); // la versión nueva en el historial y la 0.1.0 instalada
    expect(await revisarVersion(env, ahora)).toBe(0);
    const estados = await s.db
      .prepare('SELECT version, estado FROM actualizaciones ORDER BY version')
      .all<{ version: string; estado: string }>();
    expect(estados.results).toEqual([
      { version: '0.1.0', estado: 'instalada' },
      { version: '9.0.0', estado: 'anunciada' },
    ]);
    expect(await avisos(s, adminNorte)).toEqual(['Ya está instalada la versión 0.1.0']);
    expect((await avisos(s, central)).filter((t) => t.includes('9.0.0'))).toHaveLength(1);
    const r = await s.api('GET', '/api/actualizaciones', { as: central });
    expect(r.data.historial).toEqual([{ version: '0.1.0', despliegue: 'despliegue-1', vista: expect.any(String) }]);
    await expect(s.db.prepare('DELETE FROM versiones_instaladas').run()).rejects.toThrow('no se borra');
  });
});
