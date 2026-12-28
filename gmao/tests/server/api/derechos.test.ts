import { describe, expect, it } from 'vitest';
import { medirConsumos } from '../../../apps/server/src/features/derechos/infra/http.ts';
import { createTestServer, GOOD_PASSWORD, type PersonaDePrueba } from '../support/server.ts';

/**
 * Derechos de uso y cuotas: qué puede usar cada organización y cuánto puede crecer, independiente de los roles; al
 * caducar, gracia y luego solo lectura sin borrar nada; cuotas con aviso y límite duro; y que solo los cambie la
 * organización central.
 *
 * Organización central (1) con dos plantas, Norte y Sur, cada una con su administración y una responsable.
 */
async function preparar() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador', nombre: 'Admin central' });
  const norte = await s.organizacion({ codigo: 'NORTE', nombre: 'Planta Norte' });
  const sur = await s.organizacion({ codigo: 'SUR', nombre: 'Planta Sur' });
  const adminNorte = await s.persona({ rol: 'administrador', organizacion_id: norte, nombre: 'Admin Norte' });
  const jefaNorte = await s.persona({ rol: 'responsable', organizacion_id: norte, nombre: 'Jefa Norte' });
  const adminSur = await s.persona({ rol: 'administrador', organizacion_id: sur, nombre: 'Admin Sur' });
  const jefaSur = await s.persona({ rol: 'responsable', organizacion_id: sur, nombre: 'Jefa Sur' });
  return { s, admin, norte, sur, adminNorte, jefaNorte, adminSur, jefaSur };
}
type S = Awaited<ReturnType<typeof preparar>>['s'];

const dia = (dias: number) => new Date(Date.now() + dias * 86_400_000).toISOString().slice(0, 10);
const hoy = () => dia(0);

const poner = (s: S, as: PersonaDePrueba, id: number, body: Record<string, unknown>) =>
  s.request('POST', `/api/organizaciones/${id}/derechos`, {
    as,
    body: { modalidad: 'comercial', motivo: 'Contrato firmado', ...body },
  });
const leer = async (s: S, as: PersonaDePrueba, id: number) =>
  (await s.api('GET', '/api/organizaciones/{id}/derechos', { as, params: { id } })).data;
const yo = async (s: S, as: PersonaDePrueba) => (await s.api('GET', '/api/yo', { as })).data;
const cuota = (s: S, as: PersonaDePrueba, id: number, metrica: string, body: Record<string, unknown>) =>
  s.request('PUT', `/api/organizaciones/${id}/cuotas/${metrica}`, { as, body });
const altaMaquina = async (s: S, as: PersonaDePrueba, codigo: string) => {
  const clase = await s.db.prepare("SELECT id FROM tax_clases WHERE codigo = 'TOR'").first<number>('id');
  return s.request('POST', '/api/activos', { as, body: { codigo, nombre: `Máquina ${codigo}`, clase_id: clase } });
};

describe('sin derecho de uso', () => {
  it('no se restringe nada: así funciona una instalación propia', async () => {
    const { s, norte, adminNorte, jefaNorte } = await preparar();
    expect((await leer(s, adminNorte, norte)).efectivo).toMatchObject({ estado: 'sin_derecho', modulos: null });
    expect((await s.request('GET', '/api/proveedores', { as: jefaNorte })).status).toBe(200);
    expect((await altaMaquina(s, jefaNorte, 'N-1')).status).toBe(201);
    expect((await yo(s, jefaNorte)).derecho).toEqual({
      estado: 'sin_derecho',
      modalidad: null,
      ficticia: false,
      hasta: null,
      fin_gracia: null,
    });
  });
});

describe('quién pone los derechos', () => {
  it('solo la organización central; la administración de una planta lo ve, pero no se lo amplía', async () => {
    const { s, admin, norte, adminNorte } = await preparar();
    const r = await poner(s, adminNorte, norte, { modulos: null });
    expect(r.status).toBe(403);
    expect((await leer(s, adminNorte, norte)).puede_gestionar).toBe(false);
    expect((await cuota(s, adminNorte, norte, 'personas', { limite: 100 })).status).toBe(403);

    const ok = await poner(s, admin, norte, { modulos: ['preventivo', 'almacen'], hasta: dia(90), dias_gracia: 10 });
    expect(ok.status).toBe(201);
    expect(await ok.json()).toMatchObject({ version: 1, heredan: [] });
    const d = await leer(s, adminNorte, norte);
    expect(d.efectivo).toMatchObject({
      estado: 'vigente',
      modalidad: 'comercial',
      modulos: ['preventivo', 'almacen'],
      de: 'Planta Norte',
      propio: true,
    });
    expect(d.versiones).toMatchObject([{ version: 1, motivo: 'Contrato firmado', autor: 'Admin central' }]);
    // Queda en la auditoría y se avisa a quien administra la planta.
    const apunte = await s.db
      .prepare("SELECT organizacion_id, motivo FROM auditoria WHERE accion = 'derecho.cambio'")
      .first<{ organizacion_id: number; motivo: string }>();
    expect(apunte).toEqual({ organizacion_id: norte, motivo: 'Contrato firmado' });
    const aviso = await s.db
      .prepare('SELECT texto FROM notificaciones WHERE usuario_id = ?')
      .bind(adminNorte.id)
      .first<{ texto: string }>();
    expect(aviso?.texto).toContain('Ha cambiado el derecho de uso de Planta Norte');
  });

  it('pide motivo, modalidad de la tabla, módulos completos y fechas con sentido', async () => {
    const { s, admin, norte } = await preparar();
    expect((await poner(s, admin, norte, { motivo: '' })).status).toBe(400);
    expect((await poner(s, admin, norte, { modalidad: 'gratis' })).status).toBe(400);
    expect((await poner(s, admin, norte, { modulos: ['rondas'] })).status).toBe(409);
    expect((await poner(s, admin, norte, { desde: dia(10), hasta: dia(5) })).status).toBe(400);
    expect((await poner(s, admin, norte, { efectivo_desde: dia(-1) })).status).toBe(400);
    expect((await poner(s, admin, norte, { dias_gracia: 400 })).status).toBe(400);
    expect((await leer(s, admin, norte)).versiones).toEqual([]);
  });

  it('una planta no ve los derechos de otra', async () => {
    const { s, admin, norte, adminSur } = await preparar();
    await poner(s, admin, norte, {});
    expect((await s.request('GET', `/api/organizaciones/${norte}/derechos`, { as: adminSur })).status).toBe(404);
    expect((await s.request('GET', `/api/organizaciones/${norte}/consumo`, { as: adminSur })).status).toBe(404);
  });

  it('cada cambio es una versión nueva; las anteriores no se cambian ni se borran', async () => {
    const { s, admin, norte } = await preparar();
    await poner(s, admin, norte, {});
    await poner(s, admin, norte, { modulos: ['preventivo'], motivo: 'Reducción pactada' });
    expect((await leer(s, admin, norte)).versiones.map((v) => [v.version, v.vigente])).toEqual([
      [2, true],
      [1, false],
    ]);
    await expect(s.db.prepare("UPDATE derechos_uso SET motivo = 'otro'").run()).rejects.toThrow();
    await expect(s.db.prepare('DELETE FROM derechos_uso').run()).rejects.toThrow();
  });

  it('con fecha de efecto futura queda programado y aún vale el anterior', async () => {
    const { s, admin, norte } = await preparar();
    await poner(s, admin, norte, {});
    await poner(s, admin, norte, { modulos: ['preventivo'], efectivo_desde: dia(30), motivo: 'Fin de la ampliación' });
    const d = await leer(s, admin, norte);
    expect(d.efectivo.modulos).toBeNull();
    expect(d.versiones[0]).toMatchObject({ version: 2, programada: true, vigente: false });
  });

  it('la de debajo sin derecho propio hereda el de arriba; el impacto lo dice', async () => {
    const { s, admin, norte } = await preparar();
    const nave = await s.organizacion({ codigo: 'NAVE', nombre: 'Nave Norte', padre_id: norte });
    const r = await poner(s, admin, norte, { modulos: ['preventivo'] });
    expect((await r.json()).heredan).toEqual(['Nave Norte']);
    expect((await leer(s, admin, nave)).efectivo).toMatchObject({ de: 'Planta Norte', propio: false });
  });
});

describe('módulos que no entran en el derecho', () => {
  it('no se usan aunque se tenga el permiso, y no se pueden activar; los datos siguen ahí', async () => {
    const { s, admin, norte, adminNorte, jefaNorte } = await preparar();
    const sim = await s.api('POST', '/api/organizaciones/{id}/derechos/simular', {
      as: admin,
      params: { id: norte },
      body: { modalidad: 'comercial', modulos: ['preventivo', 'almacen'] },
    });
    // Simular no guarda nada y dice qué se pierde (proveedores está activado por defecto).
    expect(sim.data.pierde).toContainEqual({ modulo: 'proveedores', nombre: 'Proveedores', activado: true });
    expect(sim.data.nota).toContain('no borra ningún dato');
    expect((await leer(s, admin, norte)).versiones).toEqual([]);

    await poner(s, admin, norte, { modulos: ['preventivo', 'almacen'] });
    const r = await s.request('GET', '/api/proveedores', { as: jefaNorte });
    expect(r.status).toBe(403);
    expect(((await r.json()) as { error: string }).error).toContain('no entra en el derecho de uso');
    expect((await yo(s, jefaNorte)).modulos).not.toContain('proveedores');
    expect((await s.request('GET', '/api/almacen/repuestos', { as: jefaNorte })).status).not.toBe(403);

    const activar = await s.request('PUT', `/api/organizaciones/${norte}/configuracion`, {
      as: adminNorte,
      body: { modulos: { proveedores: true } },
    });
    expect(activar.status).toBe(409);
    expect(((await activar.json()) as { error: string }).error).toContain('no entra en el derecho de uso');
    // Apagarlo sí se puede (con el de servicios externos, que lo necesita).
    const apagar = await s.request('PUT', `/api/organizaciones/${norte}/configuracion`, {
      as: adminNorte,
      body: { modulos: { proveedores: false, externos: false } },
    });
    expect(apagar.status).toBe(200);
  });
});

describe('vigencia: gracia y solo lectura', () => {
  it('en gracia se sigue trabajando y se avisa', async () => {
    const { s, admin, norte, jefaNorte } = await preparar();
    await poner(s, admin, norte, { desde: dia(-60), hasta: dia(-1), dias_gracia: 10 });
    expect((await yo(s, jefaNorte)).derecho).toMatchObject({ estado: 'gracia', fin_gracia: dia(9) });
    expect((await altaMaquina(s, jefaNorte, 'N-1')).status).toBe(201);
  });

  it('caducado: se mira y se exporta, no se cambia ni se borra nada; se arregla desde la administración', async () => {
    const { s, admin, norte, jefaNorte, jefaSur } = await preparar();
    const m = await s.maquina({ codigo: 'N-0', organizacion_id: norte });
    await poner(s, admin, norte, { desde: dia(-60), hasta: dia(-11), dias_gracia: 10 });
    const y = await yo(s, jefaNorte);
    expect(y.derecho.estado).toBe('caducado');
    expect(y.organizacion?.solo_lectura).toBe(true);

    const r = await altaMaquina(s, jefaNorte, 'N-1');
    expect(r.status).toBe(403);
    expect(((await r.json()) as { error: string }).error).toContain('caducado');
    expect((await s.request('GET', `/api/activos/${m}`, { as: jefaNorte })).status).toBe(200);
    expect((await s.request('GET', '/api/datos/activos/exportar', { as: jefaNorte })).status).not.toBe(403);
    // Sur no tiene derecho puesto: sigue igual.
    expect((await altaMaquina(s, jefaSur, 'S-1')).status).toBe(201);

    // La central lo renueva (la administración sigue funcionando en solo lectura) y se vuelve a trabajar.
    expect((await poner(s, admin, norte, { hasta: dia(365), motivo: 'Renovación' })).status).toBe(201);
    expect((await altaMaquina(s, jefaNorte, 'N-1')).status).toBe(201);
    expect(
      await s.db.prepare('SELECT COUNT(*) AS n FROM activos WHERE organizacion_id = ?').bind(norte).first('n'),
    ).toBe(2);
  });

  it('suspendido o por empezar, también solo lectura', async () => {
    const { s, admin, norte, sur, jefaNorte, jefaSur } = await preparar();
    await poner(s, admin, norte, { estado: 'suspendido', motivo: 'Impago' });
    await poner(s, admin, sur, { desde: dia(5) });
    expect((await altaMaquina(s, jefaNorte, 'N-1')).status).toBe(403);
    expect((await yo(s, jefaSur)).derecho.estado).toBe('por_empezar');
    expect((await altaMaquina(s, jefaSur, 'S-1')).status).toBe(403);
  });
});

describe('cuotas', () => {
  it('con el límite duro lleno no se da de alta otra máquina ni se carga una hoja; no se borra nada', async () => {
    const { s, admin, norte, adminNorte, jefaNorte } = await preparar();
    await s.maquina({ organizacion_id: norte });
    expect((await cuota(s, admin, norte, 'maquinas', { aviso: 1, limite: 2 })).status).toBe(200);
    expect((await leer(s, adminNorte, norte)).cuotas).toEqual([
      {
        metrica: 'maquinas',
        nombre: 'Máquinas y equipos',
        de: 'Planta Norte',
        propia: true,
        aviso: 1,
        limite: 2,
        duro: true,
        consumo: 1,
        nivel: 'aviso',
      },
    ]);
    expect((await altaMaquina(s, jefaNorte, 'N-2')).status).toBe(201);
    const r = await altaMaquina(s, jefaNorte, 'N-3');
    expect(r.status).toBe(409);
    expect(((await r.json()) as { error: string }).error).toContain('no se ha borrado nada');
    const hoja = await s.request('POST', '/api/importar/activos', {
      as: jefaNorte,
      body: { filas: [{ codigo: 'N-4', nombre: 'Otra', clase: 'TOR' }] },
    });
    expect(hoja.status).toBe(409);
    expect(
      await s.db.prepare('SELECT COUNT(*) AS n FROM activos WHERE organizacion_id = ?').bind(norte).first('n'),
    ).toBe(2);
    // Con el límite solo informativo, se avisa pero se deja.
    await cuota(s, admin, norte, 'maquinas', { aviso: 1, limite: 2, duro: false });
    expect((await altaMaquina(s, jefaNorte, 'N-3')).status).toBe(201);
  });

  it('la cuota de arriba cuenta lo de todas las de debajo', async () => {
    const { s, admin, norte, sur, adminNorte, jefaSur } = await preparar();
    await s.maquina({ organizacion_id: norte });
    await s.maquina({ organizacion_id: 1 });
    await cuota(s, admin, 1, 'maquinas', { limite: 3 });
    expect((await altaMaquina(s, jefaSur, 'S-1')).status).toBe(201);
    expect((await altaMaquina(s, jefaSur, 'S-2')).status).toBe(409);
    // Norte ve la cuota que le toca, puesta arriba, con el consumo de todo lo de debajo.
    expect((await leer(s, adminNorte, norte)).cuotas).toMatchObject([{ propia: false, consumo: 3, nivel: 'lleno' }]);
    expect(await s.db.prepare('SELECT COUNT(*) AS n FROM activos WHERE organizacion_id = ?').bind(sur).first('n')).toBe(
      1,
    );
  });

  it('con el límite de personas lleno no se da de alta, ni se invita, a nadie más', async () => {
    const { s, admin, norte, adminNorte } = await preparar();
    // Norte tiene a su administración y a su responsable: 2.
    await cuota(s, admin, norte, 'personas', { limite: 2 });
    const alta = await s.request('POST', '/api/usuarios', {
      as: adminNorte,
      body: { nombre: 'Marta', email: 'marta@taller.test', password: GOOD_PASSWORD, rol: 'consulta' },
    });
    expect(alta.status).toBe(409);
    const invitar = await s.request('POST', '/api/invitaciones', {
      as: adminNorte,
      body: { email: 'luis@taller.test', rol: 'consulta' },
    });
    expect(invitar.status).toBe(409);
    // Las cuentas técnicas tienen su propia cuota.
    await cuota(s, admin, norte, 'cuentas_tecnicas', { limite: 0 });
    const tecnica = await s.request('POST', '/api/cuentas-tecnicas', {
      as: adminNorte,
      body: { nombre: 'Lector', finalidad: 'Subir lecturas', rol: 'operador', responsable_id: adminNorte.id },
    });
    expect(tecnica.status).toBe(409);
    await cuota(s, admin, norte, 'personas', { limite: 3 });
    expect(
      (
        await s.request('POST', '/api/usuarios', {
          as: adminNorte,
          body: { nombre: 'Marta', email: 'marta@taller.test', password: GOOD_PASSWORD, rol: 'consulta' },
        })
      ).status,
    ).toBe(201);
  });

  it('una organización de formación o demostración no cuenta en el consumo ni cambia catálogos comunes', async () => {
    const { s, admin, sur, jefaSur } = await preparar();
    await poner(s, admin, sur, { modalidad: 'educativa', motivo: 'Curso de mantenimiento' });
    await cuota(s, admin, 1, 'maquinas', { limite: 1 });
    await s.maquina({ organizacion_id: 1 });
    // La central ya está en su límite, pero lo de Sur (ficticia) no cuenta.
    expect((await altaMaquina(s, jefaSur, 'S-1')).status).toBe(201);
    expect((await altaMaquina(s, jefaSur, 'S-2')).status).toBe(201);
    expect((await leer(s, admin, 1)).cuotas[0]).toMatchObject({ consumo: 1, nivel: 'lleno' });
    expect((await yo(s, jefaSur)).derecho).toMatchObject({ modalidad: 'educativa', ficticia: true });
    const modelo = await s.request('POST', '/api/modelos', {
      as: jefaSur,
      body: { fabricante: 'Haas', nombre: 'VF-2' },
    });
    expect(modelo.status).toBe(403);
    expect(((await modelo.json()) as { error: string }).error).toContain('formación o de demostración');
  });

  it('la cuota se pide bien: aviso no mayor que el límite; vacía, se quita', async () => {
    const { s, admin, norte } = await preparar();
    expect((await cuota(s, admin, norte, 'maquinas', { aviso: 5, limite: 2 })).status).toBe(400);
    expect((await cuota(s, admin, norte, 'nada', { limite: 2 })).status).toBe(404);
    await cuota(s, admin, norte, 'maquinas', { limite: 2 });
    await cuota(s, admin, norte, 'maquinas', { aviso: null, limite: null });
    expect((await leer(s, admin, norte)).cuotas).toEqual([]);
  });
});

describe('medición del consumo', () => {
  it('la tarea mide cada mes y avisa una sola vez al llegar al aviso', async () => {
    const { s, admin, norte, adminNorte } = await preparar();
    await s.maquina({ organizacion_id: norte });
    await s.maquina({ organizacion_id: norte });
    await cuota(s, admin, norte, 'maquinas', { aviso: 2, limite: 5 });
    await medirConsumos(s.db, hoy());
    await medirConsumos(s.db, hoy());
    const { data } = await s.api('GET', '/api/organizaciones/{id}/consumo', { as: adminNorte, params: { id: norte } });
    const maquinas = data.find((m) => m.metrica === 'maquinas')!;
    expect(maquinas.ahora).toBe(2);
    expect(maquinas.periodos).toEqual([{ periodo: hoy().slice(0, 7), medido: 2, correcciones: 0, total: 2 }]);
    const avisos = await s.db
      .prepare("SELECT COUNT(*) AS n FROM notificaciones WHERE usuario_id = ? AND texto LIKE '%se acerca al límite%'")
      .bind(adminNorte.id)
      .first('n');
    expect(avisos).toBe(1);
  });

  it('una corrección se añade con motivo y queda auditada; no se cambia lo medido', async () => {
    const { s, admin, norte, adminNorte } = await preparar();
    await s.maquina({ organizacion_id: norte });
    await cuota(s, admin, norte, 'maquinas', { limite: 5 });
    await medirConsumos(s.db, hoy());
    const mes = hoy().slice(0, 7);
    const corregir = (as: PersonaDePrueba, body: Record<string, unknown>) =>
      s.request('POST', `/api/organizaciones/${norte}/consumo/ajustes`, { as, body });
    expect((await corregir(adminNorte, { metrica: 'maquinas', periodo: mes, cantidad: -1, motivo: 'x' })).status).toBe(
      403,
    );
    expect((await corregir(admin, { metrica: 'maquinas', periodo: '2026-13', cantidad: 1, motivo: 'x' })).status).toBe(
      400,
    );
    expect((await corregir(admin, { metrica: 'maquinas', periodo: mes, cantidad: 0, motivo: 'x' })).status).toBe(400);
    expect((await corregir(admin, { metrica: 'maquinas', periodo: mes, cantidad: 1, motivo: '' })).status).toBe(400);
    const ok = await corregir(admin, {
      metrica: 'maquinas',
      periodo: mes,
      cantidad: -1,
      motivo: 'Máquina de pruebas dada de alta por error',
    });
    expect(ok.status).toBe(201);
    const { data } = await s.api('GET', '/api/organizaciones/{id}/consumo', { as: adminNorte, params: { id: norte } });
    const m = data.find((x) => x.metrica === 'maquinas')!;
    expect(m.periodos[0]).toEqual({ periodo: mes, medido: 1, correcciones: -1, total: 0 });
    expect(m.ajustes[0]).toMatchObject({ cantidad: -1, autor: 'Admin central' });
    expect(await s.db.prepare("SELECT COUNT(*) AS n FROM auditoria WHERE accion = 'derecho.consumo'").first('n')).toBe(
      1,
    );
    await expect(s.db.prepare('DELETE FROM consumo_ajustes').run()).rejects.toThrow();
  });
});
