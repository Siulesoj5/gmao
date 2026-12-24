import { describe, expect, it } from 'vitest';
import { aplicarCambiosProgramados } from '../../../apps/server/src/features/organizaciones/infra/configuracion.ts';
import { createTestServer, type PersonaDePrueba } from '../support/server.ts';

/**
 * Configuración versionada: versiones con autor, motivo, antes y después; restaurar; cambios de riesgo que aprueba
 * otra persona; cambios programados; plantillas; y que nada de esto se salga de la organización que se administra.
 *
 * Organización central (1) con dos plantas. Norte tiene dos administradores, para que uno apruebe lo del otro.
 */
async function preparar() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador', nombre: 'Admin central' });
  const norte = await s.organizacion({ codigo: 'NORTE', nombre: 'Planta Norte' });
  const sur = await s.organizacion({ codigo: 'SUR', nombre: 'Planta Sur' });
  const ana = await s.persona({ rol: 'administrador', organizacion_id: norte, nombre: 'Ana, admin Norte' });
  const bruno = await s.persona({ rol: 'administrador', organizacion_id: norte, nombre: 'Bruno, admin Norte' });
  const adminSur = await s.persona({ rol: 'administrador', organizacion_id: sur, nombre: 'Admin Sur' });
  return { s, admin, norte, sur, ana, bruno, adminSur };
}
type S = Awaited<ReturnType<typeof preparar>>['s'];

const hoy = () => new Date().toISOString().slice(0, 10);
const dentroDe = (dias: number) => new Date(Date.now() + dias * 86_400_000).toISOString().slice(0, 10);

const cambiar = (s: S, as: PersonaDePrueba, id: number, body: Record<string, unknown>) =>
  s.request('PUT', `/api/organizaciones/${id}/configuracion`, { as, body });
const leer = async (s: S, as: PersonaDePrueba, id: number) =>
  (await s.api('GET', '/api/organizaciones/{id}/configuracion', { as, params: { id } })).data;
const ajuste = async (s: S, as: PersonaDePrueba, id: number, clave: string) =>
  (await leer(s, as, id)).ajustes.find((a) => a.clave === clave);
const modulo = async (s: S, as: PersonaDePrueba, id: number, m: string) =>
  (await leer(s, as, id)).modulos.find((x) => x.modulo === m);
const versiones = async (s: S, as: PersonaDePrueba, id: number) =>
  (await s.api('GET', '/api/organizaciones/{id}/configuracion/versiones', { as, params: { id } })).data;

describe('versiones de la configuración', () => {
  it('cada cambio deja una versión con quién, cuándo, por qué, antes y después', async () => {
    const { s, norte, ana } = await preparar();
    expect((await leer(s, ana, norte)).version).toBe(0);
    const r = await cambiar(s, ana, norte, { ajustes: { moneda: 'USD' }, motivo: 'Cliente en dólares' });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true, version: 2, pendiente: null });
    await cambiar(s, ana, norte, { ajustes: { dias_aviso_caducidad: '15' } });

    const v = await versiones(s, ana, norte);
    expect(v.map((x) => [x.numero, x.origen, x.autor])).toEqual([
      [3, 'cambio', 'Ana, admin Norte'],
      [2, 'cambio', 'Ana, admin Norte'],
      [1, 'inicial', null],
    ]);
    expect(v[1]).toMatchObject({
      motivo: 'Cliente en dólares',
      cambios: [{ tipo: 'ajuste', clave: 'moneda', antes: null, despues: { valor: 'USD', obligatorio: false } }],
    });
    // La auditoría cuenta el antes y el después, con el motivo.
    const apunte = await s.db
      .prepare("SELECT detalle, motivo FROM auditoria WHERE accion = 'organizacion.configuracion' ORDER BY id LIMIT 1")
      .first<{ detalle: string; motivo: string }>();
    expect(apunte).toEqual({ detalle: 'Moneda: heredado → USD', motivo: 'Cliente en dólares' });
  });

  it('se comparan dos versiones, y restaurar una crea otra nueva sin borrar ninguna', async () => {
    const { s, norte, ana } = await preparar();
    await cambiar(s, ana, norte, { ajustes: { moneda: 'USD' } });
    await cambiar(s, ana, norte, { ajustes: { dias_aviso_caducidad: '15' }, modulos: { almacen: false } });

    const comparar = await s.api('GET', '/api/organizaciones/{id}/configuracion/versiones/comparar', {
      as: ana,
      params: { id: norte },
      query: { desde: 1, hasta: 2 },
    });
    expect(comparar.data.diferencias.map((d) => d.clave)).toEqual(['moneda']);
    const conAhora = await s.api('GET', '/api/organizaciones/{id}/configuracion/versiones/comparar', {
      as: ana,
      params: { id: norte },
      query: { desde: 1 },
    });
    // Lo que haría restaurar la 1: de cómo está ahora a como estaba.
    expect(conAhora.data.diferencias.map((d) => [d.clave, d.antes?.valor, d.despues])).toEqual([
      ['almacen', false, null],
      ['moneda', 'USD', null],
      ['dias_aviso_caducidad', '15', null],
    ]);

    const sinMotivo = await s.request('POST', `/api/organizaciones/${norte}/configuracion/versiones/1/restaurar`, {
      as: ana,
      body: {},
    });
    expect(sinMotivo.status).toBe(400);
    const r = await s.api('POST', '/api/organizaciones/{id}/configuracion/versiones/{numero}/restaurar', {
      as: ana,
      params: { id: norte, numero: 1 },
      body: { motivo: 'Volver a lo de antes de la prueba' },
    });
    expect(r.data).toEqual({ ok: true, version: 4, pendiente: null });
    expect(await ajuste(s, ana, norte, 'moneda')).toMatchObject({ valor: 'EUR', propio: false });
    expect(await modulo(s, ana, norte, 'almacen')).toMatchObject({ activo: true, propio: false });
    const v = await versiones(s, ana, norte);
    expect(v.map((x) => x.origen)).toEqual(['restauracion', 'cambio', 'cambio', 'inicial']);
    expect(v[0]!.motivo).toBe('Volver a lo de antes de la prueba');

    // Restaurar otra vez lo mismo no hace nada, y una versión que no existe no se restaura.
    const otraVez = await s.request('POST', `/api/organizaciones/${norte}/configuracion/versiones/1/restaurar`, {
      as: ana,
      body: { motivo: 'Otra vez' },
    });
    expect(otraVez.status).toBe(400);
    const noExiste = await s.request('POST', `/api/organizaciones/${norte}/configuracion/versiones/99/restaurar`, {
      as: ana,
      body: { motivo: 'Por probar' },
    });
    expect(noExiste.status).toBe(404);
  });

  it('las versiones no se cambian ni se borran, ni siquiera con una sentencia suelta', async () => {
    const { s, norte, ana } = await preparar();
    await cambiar(s, ana, norte, { ajustes: { moneda: 'USD' } });
    await expect(s.db.prepare("UPDATE configuracion_versiones SET motivo = 'otro'").run()).rejects.toThrow(
      /no se puede cambiar/,
    );
    await expect(s.db.prepare('DELETE FROM configuracion_versiones').run()).rejects.toThrow(/no se puede borrar/);
  });

  it('dos administradores que cambian a la vez: el segundo no pisa al primero', async () => {
    const { s, norte, ana, bruno } = await preparar();
    const version = (await leer(s, ana, norte)).version;
    expect((await cambiar(s, ana, norte, { ajustes: { moneda: 'USD' }, version_esperada: version })).status).toBe(200);
    const tarde = await cambiar(s, bruno, norte, { ajustes: { moneda: 'GBP' }, version_esperada: version });
    expect(tarde.status).toBe(409);
    expect((await tarde.json()).error).toMatch(/Vuelve a cargarla/);
    expect(await ajuste(s, ana, norte, 'moneda')).toMatchObject({ valor: 'USD' });
  });
});

describe('cambios de riesgo con aprobación', () => {
  /** Norte pide que otra persona apruebe los cambios de riesgo. */
  async function conAprobacion() {
    const p = await preparar();
    const r = await cambiar(p.s, p.ana, p.norte, {
      ajustes: { aprobar_cambios_de_riesgo: '1' },
      motivo: 'Doble control',
    });
    expect(r.status).toBe(200);
    return p;
  }

  it('un cambio de riesgo queda pendiente y no se aplica hasta que lo aprueba otra persona', async () => {
    const { s, norte, ana, bruno } = await conAprobacion();
    expect((await leer(s, ana, norte)).aprobar_cambios_de_riesgo).toBe(true);
    const sinMotivo = await cambiar(s, ana, norte, { modulos: { sugerencias: false } });
    expect(sinMotivo.status).toBe(400);
    expect((await sinMotivo.json()).error).toMatch(/motivo.*apagar «Buzón de sugerencias»/);

    const r = await cambiar(s, ana, norte, { modulos: { sugerencias: false }, motivo: 'No se usa' });
    const pedido = (await r.json()) as { pendiente: { id: number; estado: string }; version: number | null };
    expect(pedido).toMatchObject({ version: null, pendiente: { estado: 'pendiente' } });
    // Mientras tanto no cambia nada: el módulo sigue encendido y responde.
    expect(await modulo(s, ana, norte, 'sugerencias')).toMatchObject({ activo: true });
    // A Bruno le llega el aviso; a Ana, que lo pidió, no.
    const avisos = await s.db
      .prepare("SELECT usuario_id FROM notificaciones WHERE texto LIKE '%falta aprobarlo%'")
      .all<{ usuario_id: number }>();
    expect(avisos.results.map((x) => x.usuario_id)).toContain(bruno.id);
    expect(avisos.results.map((x) => x.usuario_id)).not.toContain(ana.id);

    // Un cambio que no es de riesgo se aplica en el momento, aunque haya otro pendiente.
    expect((await cambiar(s, ana, norte, { ajustes: { dias_aviso_caducidad: '20' } })).status).toBe(200);

    const id = pedido.pendiente.id;
    const propio = await s.request('POST', `/api/organizaciones/${norte}/configuracion/cambios/${id}/aprobar`, {
      as: ana,
      body: {},
    });
    expect(propio.status).toBe(409);
    const ok = await s.api('POST', '/api/organizaciones/{id}/configuracion/cambios/{cambio}/aprobar', {
      as: bruno,
      params: { id: norte, cambio: id },
      body: { nota: 'De acuerdo' },
    });
    expect(ok.data).toMatchObject({ estado: 'aplicado' });
    expect(await modulo(s, ana, norte, 'sugerencias')).toMatchObject({ activo: false, propio: true });
    const [ultima] = await versiones(s, ana, norte);
    expect(ultima).toMatchObject({ autor: 'Ana, admin Norte', origen: 'cambio', motivo: 'No se usa' });
    // Aprobar dos veces no aplica dos veces.
    const otraVez = await s.request('POST', `/api/organizaciones/${norte}/configuracion/cambios/${id}/aprobar`, {
      as: bruno,
      body: {},
    });
    expect(otraVez.status).toBe(409);
    const lista = await s.api('GET', '/api/organizaciones/{id}/configuracion/cambios', {
      as: ana,
      params: { id: norte },
    });
    expect(lista.data[0]).toMatchObject({ id, estado: 'aplicado', revisor: 'Bruno, admin Norte', propio: true });
  });

  it('otra persona lo rechaza con motivo, o quien lo pidió lo anula; resuelto, ya no se aprueba', async () => {
    const { s, norte, ana, bruno } = await conAprobacion();
    const pedir = async (umbral: string) => {
      const r = await cambiar(s, ana, norte, { ajustes: { umbral_aprobacion_gasto: umbral }, motivo: 'Más agilidad' });
      return ((await r.json()) as { pendiente: { id: number } }).pendiente.id;
    };
    const uno = await pedir('500');
    const sinMotivo = await s.request('POST', `/api/organizaciones/${norte}/configuracion/cambios/${uno}/rechazar`, {
      as: bruno,
      body: {},
    });
    expect(sinMotivo.status).toBe(400);
    const rechazo = await s.api('POST', '/api/organizaciones/{id}/configuracion/cambios/{cambio}/rechazar', {
      as: bruno,
      params: { id: norte, cambio: uno },
      body: { motivo: 'Demasiado alto' },
    });
    expect(rechazo.data.estado).toBe('rechazado');
    const tarde = await s.request('POST', `/api/organizaciones/${norte}/configuracion/cambios/${uno}/aprobar`, {
      as: bruno,
      body: {},
    });
    expect(tarde.status).toBe(409);

    const dos = await pedir('300');
    const anulado = await s.api('POST', '/api/organizaciones/{id}/configuracion/cambios/{cambio}/rechazar', {
      as: ana,
      params: { id: norte, cambio: dos },
      body: {},
    });
    expect(anulado.data.estado).toBe('anulado');
    expect(await ajuste(s, ana, norte, 'umbral_aprobacion_gasto')).toMatchObject({ valor: '0', propio: false });
  });

  it('quitar la aprobación también lo tiene que aprobar otra persona', async () => {
    const { s, norte, ana } = await conAprobacion();
    const r = await cambiar(s, ana, norte, { ajustes: { aprobar_cambios_de_riesgo: '0' }, motivo: 'Me estorba' });
    expect(await r.json()).toMatchObject({ pendiente: { estado: 'pendiente' } });
    expect((await leer(s, ana, norte)).aprobar_cambios_de_riesgo).toBe(true);
  });
});

describe('cambios programados', () => {
  it('se aplican en su fecha con la tarea programada, que apunta como «sistema»', async () => {
    const { s, norte, ana } = await preparar();
    const manana = dentroDe(1);
    const sinMotivo = await cambiar(s, ana, norte, { ajustes: { moneda: 'USD' }, efectivo_desde: manana });
    expect(sinMotivo.status).toBe(400);
    const r = await cambiar(s, ana, norte, { ajustes: { moneda: 'USD' }, efectivo_desde: manana, motivo: 'Año nuevo' });
    expect(await r.json()).toMatchObject({ version: null, pendiente: { estado: 'aprobado' } });
    expect(await ajuste(s, ana, norte, 'moneda')).toMatchObject({ valor: 'EUR' });

    expect(await aplicarCambiosProgramados(s.db, hoy())).toBe(0);
    expect(await ajuste(s, ana, norte, 'moneda')).toMatchObject({ valor: 'EUR' });
    expect(await aplicarCambiosProgramados(s.db, manana)).toBe(1);
    expect(await ajuste(s, ana, norte, 'moneda')).toMatchObject({ valor: 'USD', propio: true });
    const [ultima] = await versiones(s, ana, norte);
    expect(ultima).toMatchObject({ origen: 'programado', autor: 'Ana, admin Norte', motivo: 'Año nuevo' });
    const apunte = await s.db
      .prepare("SELECT iniciador, usuario_id FROM auditoria WHERE accion = 'organizacion.configuracion'")
      .first<{ iniciador: string; usuario_id: number | null }>();
    expect(apunte).toEqual({ iniciador: 'sistema', usuario_id: null });
    // Pasar otra vez no lo aplica dos veces.
    expect(await aplicarCambiosProgramados(s.db, manana)).toBe(0);
  });

  it('si al llegar la fecha ya no se puede aplicar, queda «no se pudo» con el motivo y no toca nada', async () => {
    const { s, admin, norte, ana } = await preparar();
    const manana = dentroDe(1);
    await cambiar(s, ana, norte, { ajustes: { moneda: 'GBP' }, efectivo_desde: manana, motivo: 'Proveedor inglés' });
    // Entretanto, la central impone el euro a todas.
    expect((await cambiar(s, admin, 1, { ajustes: { moneda: 'EUR' }, obligatorios: { moneda: true } })).status).toBe(
      200,
    );
    expect(await aplicarCambiosProgramados(s.db, manana)).toBe(0);
    expect(await ajuste(s, ana, norte, 'moneda')).toMatchObject({ valor: 'EUR', propio: false });
    const [k] = (
      await s.api('GET', '/api/organizaciones/{id}/configuracion/cambios', { as: ana, params: { id: norte } })
    ).data;
    expect(k).toMatchObject({ estado: 'fallido', nota: expect.stringMatching(/obligatorio/) });
  });

  it('la fecha es a partir de mañana y como mucho dentro de un año', async () => {
    const { s, norte, ana } = await preparar();
    for (const fecha of [hoy(), dentroDe(-3), dentroDe(400), 'mañana'])
      expect(
        (await cambiar(s, ana, norte, { ajustes: { moneda: 'USD' }, efectivo_desde: fecha, motivo: 'x' })).status,
        fecha,
      ).toBe(400);
  });
});

describe('plantillas de configuración', () => {
  it('se guardan, se revisan las diferencias antes de aplicarlas y se aplican como un cambio más', async () => {
    const { s, norte, ana } = await preparar();
    await cambiar(s, ana, norte, {
      ajustes: { moneda: 'USD', dias_aviso_caducidad: '10' },
      modulos: { rondas: false },
    });
    const creada = await s.api('POST', '/api/organizaciones/{id}/configuracion/plantillas', {
      as: ana,
      params: { id: norte },
      body: { nombre: 'Planta tipo', descripcion: 'Lo de siempre' },
    });
    const pid = creada.data.id;
    const repetida = await s.request('POST', `/api/organizaciones/${norte}/configuracion/plantillas`, {
      as: ana,
      body: { nombre: 'Planta tipo' },
    });
    expect(repetida.status).toBe(409);

    // Se cambia la planta y luego se vuelve a la plantilla, revisando antes qué cambiaría.
    await cambiar(s, ana, norte, { ajustes: { dias_aviso_caducidad: '45' }, modulos: { rondas: null, costes: false } });
    const previa = await s.api('GET', '/api/organizaciones/{id}/configuracion/plantillas/{plantilla}/diferencias', {
      as: ana,
      params: { id: norte, plantilla: pid },
    });
    // Solo lo que trae la plantilla: el módulo de costes, que no lo trae, se queda como está.
    expect(previa.data.diferencias.map((d) => [d.clave, d.despues?.valor])).toEqual([
      ['rondas', false],
      ['dias_aviso_caducidad', '10'],
    ]);
    expect(previa.data.omitidos).toEqual([]);
    const r = await s.api('POST', '/api/organizaciones/{id}/configuracion/plantillas/{plantilla}/aplicar', {
      as: ana,
      params: { id: norte, plantilla: pid },
      body: {},
    });
    expect(r.data.version).toBeGreaterThan(0);
    expect(await ajuste(s, ana, norte, 'dias_aviso_caducidad')).toMatchObject({ valor: '10' });
    expect(await modulo(s, ana, norte, 'costes')).toMatchObject({ activo: false });
    const [ultima] = await versiones(s, ana, norte);
    expect(ultima).toMatchObject({ origen: 'plantilla', motivo: 'Plantilla «Planta tipo»' });
  });

  it('lo que impone una organización de arriba se deja fuera, y se dice por qué', async () => {
    const { s, admin, norte, ana } = await preparar();
    await cambiar(s, ana, norte, { ajustes: { moneda: 'USD', dias_aviso_caducidad: '10' } });
    const pid = (
      await s.api('POST', '/api/organizaciones/{id}/configuracion/plantillas', {
        as: ana,
        params: { id: norte },
        body: { nombre: 'Dólares' },
      })
    ).data.id;
    await cambiar(s, ana, norte, { ajustes: { moneda: null, dias_aviso_caducidad: null } });
    await cambiar(s, admin, 1, { ajustes: { moneda: 'EUR' }, obligatorios: { moneda: true } });
    const previa = await s.api('GET', '/api/organizaciones/{id}/configuracion/plantillas/{plantilla}/diferencias', {
      as: ana,
      params: { id: norte, plantilla: pid },
    });
    expect(previa.data.diferencias.map((d) => d.clave)).toEqual(['dias_aviso_caducidad']);
    expect(previa.data.omitidos).toEqual([
      { clave: 'moneda', nombre: 'Moneda', motivo: expect.stringMatching(/Lo impone/) },
    ]);
  });

  it('una plantilla se usa en su organización y en las de debajo, no en las de al lado', async () => {
    const { s, admin, norte, sur, ana } = await preparar();
    await cambiar(s, ana, norte, { ajustes: { moneda: 'USD' } });
    const pid = (
      await s.api('POST', '/api/organizaciones/{id}/configuracion/plantillas', {
        as: ana,
        params: { id: norte },
        body: { nombre: 'De Norte' },
      })
    ).data.id;
    const enSur = await s.api('GET', '/api/organizaciones/{id}/configuracion/plantillas', {
      as: admin,
      params: { id: sur },
    });
    expect(enSur.data.map((p) => p.nombre)).not.toContain('De Norte');
    const aplicarEnSur = await s.request('POST', `/api/organizaciones/${sur}/configuracion/plantillas/${pid}/aplicar`, {
      as: admin,
      body: {},
    });
    expect(aplicarEnSur.status).toBe(404);
    // Sur no tiene nada propio: no hay nada que guardar como plantilla.
    const vacia = await s.request('POST', `/api/organizaciones/${sur}/configuracion/plantillas`, {
      as: admin,
      body: { nombre: 'Vacía' },
    });
    expect(vacia.status).toBe(409);
    // Archivada, deja de ofrecerse.
    await s.api('POST', '/api/organizaciones/{id}/configuracion/plantillas/{plantilla}/archivar', {
      as: ana,
      params: { id: norte, plantilla: pid },
    });
    const quedan = await s.api('GET', '/api/organizaciones/{id}/configuracion/plantillas', {
      as: ana,
      params: { id: norte },
    });
    expect(quedan.data).toEqual([]);
  });
});

describe('cada organización, lo suyo', () => {
  it('quien administra Norte no ve ni toca las versiones, los cambios ni las plantillas de Sur', async () => {
    const { s, norte, sur, ana, adminSur } = await preparar();
    await cambiar(s, adminSur, sur, { ajustes: { moneda: 'USD' } });
    await cambiar(s, adminSur, sur, { ajustes: { moneda: 'GBP' }, efectivo_desde: dentroDe(2), motivo: 'Luego' });
    const idSur = (
      await s.api('GET', '/api/organizaciones/{id}/configuracion/cambios', { as: adminSur, params: { id: sur } })
    ).data[0]!.id;
    for (const ruta of [
      `/api/organizaciones/${sur}/configuracion/versiones`,
      `/api/organizaciones/${sur}/configuracion/versiones/comparar?desde=1`,
      `/api/organizaciones/${sur}/configuracion/cambios`,
      `/api/organizaciones/${sur}/configuracion/plantillas`,
    ])
      expect((await s.request('GET', ruta, { as: ana })).status, ruta).toBe(404);
    // Ni a través de su propia organización: el cambio de Sur no existe para Norte.
    for (const accion of ['aprobar', 'rechazar'])
      expect(
        (
          await s.request('POST', `/api/organizaciones/${norte}/configuracion/cambios/${idSur}/${accion}`, {
            as: ana,
            body: { motivo: 'x' },
          })
        ).status,
      ).toBe(404);
    expect(
      (
        await s.request('POST', `/api/organizaciones/${sur}/configuracion/versiones/1/restaurar`, {
          as: ana,
          body: { motivo: 'x' },
        })
      ).status,
    ).toBe(404);
  });
});
