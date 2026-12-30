import { describe, expect, it } from 'vitest';
import { createTestServer, type PersonaDePrueba } from '../support/server.ts';

/**
 * Maestros gobernados: estados de cada código y validación por otra persona, extensiones locales de cada
 * organización, códigos de otros sistemas, nombres en otros idiomas, posibles duplicados y consolidación, carga desde
 * una hoja y conversión de unidades.
 *
 * Organización central (1) con dos administradores; Norte (con una nave debajo) y Sur, cada una con el suyo.
 */
async function preparar() {
  const s = createTestServer();
  const ana = await s.persona({ rol: 'administrador', nombre: 'Ana, central' });
  const luis = await s.persona({ rol: 'administrador', nombre: 'Luis, central' });
  const norte = await s.organizacion({ codigo: 'NORTE', nombre: 'Planta Norte' });
  const nave = await s.organizacion({ codigo: 'NAVE', nombre: 'Nave Norte', padre_id: norte });
  const sur = await s.organizacion({ codigo: 'SUR', nombre: 'Planta Sur' });
  const adminNorte = await s.persona({ rol: 'administrador', organizacion_id: norte, nombre: 'Admin Norte' });
  const jefaNave = await s.persona({ rol: 'responsable', organizacion_id: nave, nombre: 'Jefa Nave' });
  const adminSur = await s.persona({ rol: 'administrador', organizacion_id: sur, nombre: 'Admin Sur' });
  return { s, ana, luis, norte, nave, sur, adminNorte, jefaNave, adminSur };
}
type S = Awaited<ReturnType<typeof preparar>>['s'];

const alta = (s: S, as: PersonaDePrueba, lista: string, body: Record<string, unknown>) =>
  s.request('POST', `/api/maestros/${lista}`, { as, body });
const estado = (s: S, as: PersonaDePrueba, lista: string, codigo: string, body: Record<string, unknown>) =>
  s.request('POST', `/api/maestros/${lista}/${codigo}/estado`, { as, body });
const fila = async (s: S, as: PersonaDePrueba, codigo: string, lista = 'familias', query = {}) =>
  (await s.api('GET', '/api/maestros/{lista}', { as, params: { lista: lista as 'familias' }, query })).data.filas.find(
    (f) => f.codigo === codigo,
  );
const politica = (s: S, as: PersonaDePrueba, validar: boolean) =>
  s.request('PUT', '/api/ajustes', { as, body: { validar_maestros: validar } });

describe('validación de los códigos nuevos', () => {
  it('con la política puesta, el código nuevo queda pendiente y lo valida otra persona', async () => {
    const { s, ana, luis } = await preparar();
    expect((await politica(s, ana, true)).status).toBe(200);
    expect((await s.api('GET', '/api/ajustes', { as: ana })).data.validar_maestros).toBe(true);
    const r = await alta(s, ana, 'familias', { codigo: 'SEL', nombre: 'Sellantes' });
    expect(await r.json()).toEqual({ ok: true, estado: 'pendiente' });
    // Pendiente no se ofrece.
    expect(await fila(s, ana, 'SEL')).toMatchObject({ estado: 'pendiente', activo: 0, propuesto_por: 'Ana, central' });
    const yo = await estado(s, ana, 'familias', 'SEL', { estado: 'activo' });
    expect(yo.status).toBe(409);
    expect(((await yo.json()) as { error: string }).error).toContain('lo valida otra persona');
    expect((await estado(s, luis, 'familias', 'SEL', { estado: 'activo' })).status).toBe(200);
    expect(await fila(s, ana, 'SEL')).toMatchObject({ estado: 'activo', activo: 1 });
    const validado = await s.db
      .prepare("SELECT validado_por FROM maestro_fichas WHERE lista = 'familias' AND codigo = 'SEL'")
      .first<number>('validado_por');
    expect(validado).toBe(luis.id);
    // Sin la política, entra activo.
    await politica(s, ana, false);
    expect(await (await alta(s, ana, 'familias', { codigo: 'PIN', nombre: 'Pinturas' })).json()).toMatchObject({
      estado: 'activo',
    });
  });

  it('quien administra una planta propone al catálogo común; la central lo valida o lo rechaza con motivo', async () => {
    const { s, ana, luis, adminNorte } = await preparar();
    const r = await alta(s, adminNorte, 'familias', { codigo: 'ADH', nombre: 'Adhesivos' });
    expect(await r.json()).toEqual({ ok: true, estado: 'pendiente' });
    // Se avisa a la central.
    const aviso = await s.db
      .prepare('SELECT texto FROM notificaciones WHERE usuario_id = ?')
      .bind(luis.id)
      .first<string>('texto');
    expect(aviso).toContain('Se ha propuesto «Adhesivos» en «Familias de repuestos»');
    expect((await estado(s, adminNorte, 'familias', 'ADH', { estado: 'activo' })).status).toBe(403);
    expect((await estado(s, ana, 'familias', 'ADH', { estado: 'archivado' })).status).toBe(400);
    expect((await estado(s, ana, 'familias', 'ADH', { estado: 'archivado', motivo: 'Ya está en Varios' })).status).toBe(
      200,
    );
    // Lo archivado no sale en la lista, salvo que se pida.
    expect(await fila(s, ana, 'ADH')).toBeUndefined();
    expect(await fila(s, ana, 'ADH', 'familias', { archivados: '1' })).toMatchObject({ estado: 'archivado' });
    expect((await estado(s, ana, 'familias', 'ADH', { estado: 'activo' })).status).toBe(409);
  });

  it('quien no administra nada no añade códigos', async () => {
    const { s, jefaNave } = await preparar();
    expect((await alta(s, jefaNave, 'familias', { codigo: 'X', nombre: 'Equis' })).status).toBe(403);
  });
});

describe('extensiones locales', () => {
  it('un código propio de Norte lo ven Norte y las de debajo, no Sur; Sur puede tener el suyo igual', async () => {
    const { s, ana, adminNorte, jefaNave, adminSur } = await preparar();
    const r = await alta(s, adminNorte, 'familias', { codigo: 'N-SOLD', nombre: 'Soldadura', local: true });
    expect(await r.json()).toEqual({ ok: true, estado: 'activo' });
    expect(await fila(s, adminNorte, 'N-SOLD')).toMatchObject({ local: 'Planta Norte', puede_cambiar: true });
    expect(await fila(s, jefaNave, 'N-SOLD')).toMatchObject({ local: 'Planta Norte', puede_cambiar: false });
    expect(await fila(s, adminSur, 'N-SOLD')).toBeUndefined();
    expect(await fila(s, ana, 'N-SOLD')).toBeUndefined();
    // Sur no lo ve ni lo toca.
    expect(
      (await s.request('PUT', '/api/maestros/familias/N-SOLD', { as: adminSur, body: { nombre: 'Mía' } })).status,
    ).toBe(404);
    // Sur puede tener uno con el mismo nombre (el código no se repite en toda la instalación).
    expect((await alta(s, adminSur, 'familias', { codigo: 'S-SOLD', nombre: 'Soldadura', local: true })).status).toBe(
      201,
    );
    expect((await alta(s, adminSur, 'familias', { codigo: 'N-SOLD', nombre: 'Otra', local: true })).status).toBe(409);
    // Un nombre del catálogo común no se repite como propio.
    expect(
      (await alta(s, adminNorte, 'familias', { codigo: 'N-ROD', nombre: 'Rodamientos', local: true })).status,
    ).toBe(409);
    // Norte lo cambia, no la central.
    expect(
      (
        await s.request('PUT', '/api/maestros/familias/N-SOLD', {
          as: adminNorte,
          body: { nombre: 'Soldadura y corte' },
        })
      ).status,
    ).toBe(200);
  });
});

describe('estados y referencias', () => {
  it('un código en uso se deja obsoleto con motivo; conserva sus referencias y no se borra', async () => {
    const { s, ana } = await preparar();
    await alta(s, ana, 'familias', { codigo: 'VIE', nombre: 'Viejos' });
    const rep = await s.api('POST', '/api/almacen/repuestos', {
      as: ana,
      body: { codigo: 'R-1', descripcion: 'Junta antigua', familia: 'VIE' },
    });
    expect(rep.status).toBe(201);
    expect((await estado(s, ana, 'familias', 'VIE', { estado: 'obsoleto' })).status).toBe(400);
    expect((await estado(s, ana, 'familias', 'VIE', { estado: 'obsoleto', motivo: 'Ya no se compran' })).status).toBe(
      200,
    );
    expect(await fila(s, ana, 'VIE')).toMatchObject({ estado: 'obsoleto', activo: 0, usos: 1 });
    expect((await s.request('DELETE', '/api/maestros/familias/VIE', { as: ana })).status).toBe(409);
    // El interruptor de baja no se salta los estados.
    expect(
      (await s.request('PUT', '/api/maestros/familias/VIE', { as: ana, body: { nombre: 'Viejos', activo: true } }))
        .status,
    ).toBe(409);
    const r = await s.db.prepare("SELECT familia FROM repuestos WHERE codigo = 'R-1'").first<string>('familia');
    expect(r).toBe('VIE');
  });

  it('un código que el programa necesita no se deja de usar', async () => {
    const { s, ana } = await preparar();
    const r = await estado(s, ana, 'reparaciones', 'SUS', { estado: 'obsoleto', motivo: 'x' });
    expect(r.status).toBe(409);
  });
});

describe('duplicados y consolidación', () => {
  it('se enseñan las parejas parecidas; consolidar deja una obsoleta apuntando a la otra sin cambiar lo usado', async () => {
    const { s, ana } = await preparar();
    await alta(s, ana, 'familias', { codigo: 'COR-T', nombre: 'Correas trapezoidales' });
    await alta(s, ana, 'familias', { codigo: 'COR-T2', nombre: 'Trapezoidales, correas' });
    await s.api('POST', '/api/almacen/repuestos', {
      as: ana,
      body: { codigo: 'R-9', descripcion: 'Correa A-42', familia: 'COR-T2' },
    });
    const { data } = await s.api('GET', '/api/maestros/{lista}/duplicados', { as: ana, params: { lista: 'familias' } });
    expect(data).toContainEqual(
      expect.objectContaining({
        a: expect.objectContaining({ codigo: 'COR-T' }),
        b: expect.objectContaining({ codigo: 'COR-T2' }),
      }),
    );
    // Nada se ha juntado solo.
    expect(await fila(s, ana, 'COR-T2')).toMatchObject({ estado: 'activo' });

    const consolidar = (body: Record<string, unknown>) =>
      s.request('POST', '/api/maestros/familias/COR-T2/consolidar', { as: ana, body });
    expect((await consolidar({ en: 'COR-T2', motivo: 'x' })).status).toBe(400);
    expect((await consolidar({ en: 'COR-T' })).status).toBe(400);
    expect((await consolidar({ en: 'COR-T', motivo: 'Es la misma familia' })).status).toBe(200);
    expect(await fila(s, ana, 'COR-T2')).toMatchObject({ estado: 'obsoleto', sustituido_por: 'COR-T', usos: 1 });
    const r = await s.db.prepare("SELECT familia FROM repuestos WHERE codigo = 'R-9'").first<string>('familia');
    expect(r).toBe('COR-T2');
    // Ya no sale como duplicado, y el que la sustituye no se borra.
    const otra = await s.api('GET', '/api/maestros/{lista}/duplicados', { as: ana, params: { lista: 'familias' } });
    expect(otra.data.some((d) => d.b.codigo === 'COR-T2' || d.a.codigo === 'COR-T2')).toBe(false);
    expect((await s.request('DELETE', '/api/maestros/familias/COR-T', { as: ana })).status).toBe(409);
  });
});

describe('códigos de otros sistemas e idiomas', () => {
  it('cada código externo es de un solo código propio y cada código tiene uno por sistema', async () => {
    const { s, ana, adminNorte } = await preparar();
    const externo = (codigo: string, body: Record<string, unknown>, as = ana) =>
      s.request('POST', `/api/maestros/familias/${codigo}/externos`, { as, body });
    expect((await externo('ROD', { sistema: 'SAP', codigo_externo: '4711' })).status).toBe(201);
    expect((await externo('ROD', { sistema: 'SAP', codigo_externo: '4712' })).status).toBe(409);
    const otro = await externo('JUN', { sistema: 'SAP', codigo_externo: '4711' });
    expect([404, 409]).toContain(otro.status);
    expect((await externo('ROD', { sistema: 'SAP', codigo_externo: '1' }, adminNorte)).status).toBe(403);
    const c = await s.api('GET', '/api/maestros/{lista}/correspondencia', {
      as: adminNorte,
      params: { lista: 'familias' },
      query: { sistema: 'SAP', codigo: '4711' },
    });
    expect(c.data).toEqual({ codigo: 'ROD' });
    expect(await fila(s, ana, 'ROD')).toMatchObject({ externos: 1 });
    expect((await s.request('DELETE', '/api/maestros/familias/ROD/externos/SAP', { as: ana })).status).toBe(200);
    expect(
      (await s.request('GET', '/api/maestros/familias/correspondencia?sistema=SAP&codigo=4711', { as: ana })).status,
    ).toBe(404);
  });

  it('el nombre en otro idioma no cambia el código', async () => {
    const { s, ana } = await preparar();
    const r = await s.request('PUT', '/api/maestros/familias/ROD/traducciones/en', {
      as: ana,
      body: { nombre: 'Bearings' },
    });
    expect(r.status).toBe(200);
    expect(await fila(s, ana, 'ROD', 'familias', { idioma: 'en' })).toMatchObject({
      codigo: 'ROD',
      nombre: 'Bearings',
    });
    expect((await fila(s, ana, 'ROD'))?.nombre).not.toBe('Bearings');
    expect(
      (await s.request('PUT', '/api/maestros/familias/ROD/traducciones/es', { as: ana, body: { nombre: 'x' } })).status,
    ).toBe(400);
  });

  it('quien elige otro idioma en sus preferencias ve los nombres en ese idioma, con los mismos códigos', async () => {
    const { s, ana, jefaNave } = await preparar();
    await s.api('PUT', '/api/maestros/{lista}/{codigo}/traducciones/{idioma}', {
      as: ana,
      params: { lista: 'familias', codigo: 'ROD', idioma: 'en' },
      body: { nombre: 'Bearings' },
    });
    const antes = await fila(s, jefaNave, 'ROD');
    expect((await s.request('PUT', '/api/yo/preferencias', { as: jefaNave, body: { idioma: 'en' } })).status).toBe(200);
    const despues = await fila(s, jefaNave, 'ROD');
    expect(despues).toMatchObject({ codigo: antes!.codigo, nombre: 'Bearings' });
    // Lo que no tiene traducción sale con su nombre de siempre, y quien no ha elegido idioma no ve el cambio.
    expect((await fila(s, ana, 'ROD'))?.nombre).toBe(antes!.nombre);
    // Pedir el español a propósito da el nombre propio.
    expect((await fila(s, jefaNave, 'ROD', 'familias', { idioma: 'es' }))?.nombre).toBe(antes!.nombre);
    // Un idioma que la interfaz no tiene no se acepta como preferencia.
    expect((await s.request('PUT', '/api/yo/preferencias', { as: jefaNave, body: { idioma: 'fr' } })).status).toBe(400);
  });
});

describe('carga desde una hoja', () => {
  it('enseña errores y posibles duplicados antes de crear nada', async () => {
    const { s, ana } = await preparar();
    const cargar = (filas: Record<string, string>[], validar = false) =>
      s.api('POST', '/api/maestros/{lista}/importar', {
        as: ana,
        params: { lista: 'familias' },
        body: { filas, validar },
      });
    const mal = await cargar([
      { nombre: 'Filtros de aire' },
      { codigo: 'ROD', nombre: 'Otra' },
      { codigo: 'X1', nombre: '' },
      { nombre: 'Filtro de aire' },
    ]);
    expect(mal.data).toMatchObject({ total: 4, validas: 2, creadas: 0 });
    expect(mal.data.errores).toEqual([
      { fila: 3, error: 'Ya existe el código ROD' },
      { fila: 4, error: expect.stringContaining('nombre') },
    ]);
    expect(mal.data.avisos).toEqual([{ fila: 5, aviso: expect.stringContaining('«Filtros de aire» (fila 2)') }]);

    const filas = [{ nombre: 'Filtros de aire' }, { nombre: 'Filtros de aceite' }];
    expect((await cargar(filas, true)).data).toMatchObject({ validas: 2, creadas: 0, errores: [] });
    expect(await fila(s, ana, 'FILTROS-DE-AIRE')).toBeUndefined();
    const bien = await cargar(filas);
    expect(bien.data).toMatchObject({ creadas: 2, estado: 'activo' });
    expect(await fila(s, ana, 'FILTROS-DE-AIRE')).toMatchObject({ nombre: 'Filtros de aire', estado: 'activo' });
  });
});

describe('unidades', () => {
  it('convierte dentro de la misma magnitud y se niega entre magnitudes distintas', async () => {
    const { s, ana, adminNorte } = await preparar();
    const conv = (valor: string, desde: string, hasta: string) =>
      s.request(
        'GET',
        `/api/maestros/unidades/conversion?valor=${valor}&desde=${encodeURIComponent(desde)}&hasta=${encodeURIComponent(hasta)}`,
        {
          as: adminNorte,
        },
      );
    expect(await (await conv('2.5', 'm', 'mm')).json()).toEqual({
      valor: 2.5,
      desde: 'm',
      hasta: 'mm',
      resultado: 2500,
    });
    expect(((await (await conv('25', '°C', 'K')).json()) as { resultado: number }).resultado).toBe(298.15);
    expect((await conv('1', 'm', 'kg')).status).toBe(409);
    expect((await conv('1', 'ud', 'caja')).status).toBe(409);
    expect((await conv('1', 'm', 'pulgada')).status).toBe(400);
    expect((await fila(s, ana, 'MM', 'unidades'))?.conversion).toEqual({
      dimension: 'longitud',
      factor: 0.001,
      desplazamiento: 0,
    });
    // La magnitud de una unidad del catálogo común la cambia la central.
    const poner = (as: PersonaDePrueba) =>
      s.request('PUT', '/api/maestros/unidades/CAJA/conversion', { as, body: { dimension: 'longitud', factor: 0 } });
    expect((await poner(adminNorte)).status).toBe(403);
    expect((await poner(ana)).status).toBe(400);
  });
});
