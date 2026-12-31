import { describe, expect, it } from 'vitest';
import { revisarExpedientes } from '../../../apps/server/src/features/expedientes/infra/http.ts';
import { createTestServer } from '../support/server.ts';

type S = ReturnType<typeof createTestServer>;
type P = Awaited<ReturnType<S['persona']>>;

async function preparar() {
  const s = createTestServer();
  const otra = await s.organizacion({ nombre: 'Otra planta' });
  const tecnico = await s.persona({ rol: 'tecnico', nombre: 'Técnica' });
  const companero = await s.persona({ rol: 'tecnico', nombre: 'Compañero' });
  const admin = await s.persona({ rol: 'administrador', nombre: 'Admin' });
  const ajeno = await s.persona({ rol: 'administrador', nombre: 'Ajeno', organizacion_id: otra });
  const soporte = await s.persona({ rol: 'soporte', nombre: 'Soporte' });
  return { s, otra, tecnico, companero, admin, ajeno, soporte };
}

const abrir = (s: S, as: P, body: Record<string, unknown> = {}) =>
  s.api('POST', '/api/expedientes', {
    as,
    body: { tipo: 'incidencia', titulo: 'No carga el panel de órdenes', prioridad: 2, modulo: 'correctivo', ...body },
  });
/** Fuera de contrato: lo que mandaría alguien sin pasar por la web. */
const mal = (s: S, as: P, body: Record<string, unknown>) =>
  s.request('POST', '/api/expedientes', {
    as,
    body: { tipo: 'incidencia', titulo: 'No carga el panel de órdenes', prioridad: 2, ...body },
  });
const avisos = (s: S, a: P) =>
  s.db
    .prepare("SELECT COUNT(*) AS n FROM notificaciones WHERE usuario_id = ? AND tipo = 'expediente'")
    .bind(a.id)
    .first<number>('n');

describe('expedientes de soporte', () => {
  it('abre un expediente con la versión, el entorno y los plazos, y avisa al soporte', async () => {
    const { s, tecnico, soporte } = await preparar();
    const r = await abrir(s, tecnico, { descripcion: 'Sale en blanco desde esta mañana' });
    expect(r.status).toBe(201);
    const e = await s.api('GET', '/api/expedientes/{id}', { params: { id: r.data.id }, as: tecnico });
    expect(e.status).toBe(200);
    expect(e.data).toMatchObject({
      estado: 'abierto',
      prioridad: 2,
      version: '0.1.0',
      entorno: 'produccion',
      nivel: 1,
    });
    // Prioridad alta: 4 h para responder y 24 h para resolver.
    const horas = (a: string, b: string) => (Date.parse(`${b}Z`) - Date.parse(`${a}Z`)) / 3_600_000;
    expect(horas(e.data.creado, e.data.vence_respuesta)).toBe(4);
    expect(horas(e.data.creado, e.data.vence_resolucion)).toBe(24);
    expect(await avisos(s, soporte)).toBe(1);
    const a = await s.db
      .prepare("SELECT COUNT(*) AS n FROM auditoria WHERE accion = 'expediente.abrir'")
      .first<number>('n');
    expect(a).toBe(1);
  });

  it('cada uno ve lo suyo; quien administra, los de su organización; el soporte, todos', async () => {
    const { s, tecnico, companero, admin, ajeno, soporte } = await preparar();
    const mio = (await abrir(s, tecnico)).data.id;
    const deOtra = (await abrir(s, ajeno)).data.id;
    const ids = async (as: P) => (await s.api('GET', '/api/expedientes', { as })).data.map((e) => e.id).sort();
    expect(await ids(tecnico)).toEqual([mio]);
    expect(await ids(companero)).toEqual([]);
    expect(await ids(admin)).toEqual([mio]);
    expect(await ids(ajeno)).toEqual([deOtra]);
    expect(await ids(soporte)).toEqual([mio, deOtra].sort());
    expect((await s.api('GET', '/api/expedientes/{id}', { params: { id: mio }, as: companero })).status).toBe(404);
    expect((await s.api('GET', '/api/expedientes/{id}', { params: { id: mio }, as: ajeno })).status).toBe(404);
    expect(
      (
        await s.api('POST', '/api/expedientes/{id}/entradas', {
          params: { id: mio },
          as: ajeno,
          body: { tipo: 'mensaje', texto: 'Hola' },
        })
      ).status,
    ).toBe(404);
  });

  it('las notas internas solo las ve el soporte, y su primera respuesta cuenta para el plazo', async () => {
    const { s, tecnico, soporte } = await preparar();
    const id = (await abrir(s, tecnico)).data.id;
    const escribir = (as: P, tipo: string, texto: string) =>
      s.api('POST', '/api/expedientes/{id}/entradas', {
        params: { id: id },
        as,
        body: { tipo: tipo as 'mensaje', texto },
      });
    expect((await escribir(tecnico, 'interna', 'Nota mía')).status).toBe(403);
    expect((await escribir(soporte, 'interna', 'Parece la caché')).status).toBe(201);
    let e = (await s.api('GET', '/api/expedientes/{id}', { params: { id: id }, as: soporte })).data;
    expect(e.respondido).toBeNull();
    expect((await escribir(soporte, 'mensaje', '¿Qué navegador usas?')).status).toBe(201);
    e = (await s.api('GET', '/api/expedientes/{id}', { params: { id: id }, as: soporte })).data;
    expect(e.respondido).not.toBeNull();
    expect(e.entradas.map((x) => x.tipo)).toEqual(['interna', 'mensaje']);
    const visto = (await s.api('GET', '/api/expedientes/{id}', { params: { id: id }, as: tecnico })).data;
    expect(visto.entradas.map((x) => x.texto)).toEqual(['¿Qué navegador usas?']);
    expect(await avisos(s, tecnico)).toBe(1);
  });

  it('resolver pide la solución; quien lo abrió lo cierra o lo reabre, y la solución puede quedar como conocimiento', async () => {
    const { s, tecnico, soporte, ajeno } = await preparar();
    const id = (await abrir(s, tecnico)).data.id;
    const estado = (as: P, body: Record<string, unknown>) =>
      s.api('POST', '/api/expedientes/{id}/estado', { params: { id: id }, as, body: body as { estado: 'abierto' } });
    expect((await estado(tecnico, { estado: 'resuelto', solucion: 'Lo arreglé' })).status).toBe(409);
    expect((await estado(soporte, { estado: 'resuelto' })).status).toBe(400);
    expect(
      (await estado(soporte, { estado: 'resuelto', solucion: 'Borrar la caché del navegador', conocimiento: true }))
        .status,
    ).toBe(200);
    // Quien lo abrió no está conforme y lo reabre; el soporte lo vuelve a resolver con lo ya escrito.
    expect((await estado(tecnico, { estado: 'en_curso', motivo: 'Vuelve a pasar' })).status).toBe(200);
    expect((await estado(soporte, { estado: 'resuelto' })).status).toBe(200);
    expect((await estado(tecnico, { estado: 'cerrado' })).status).toBe(200);
    expect((await estado(soporte, { estado: 'en_curso' })).status).toBe(409);
    expect(
      (
        await s.api('POST', '/api/expedientes/{id}/entradas', {
          params: { id: id },
          as: tecnico,
          body: { tipo: 'mensaje', texto: 'Otra' },
        })
      ).status,
    ).toBe(409);
    const k = await s.api('GET', '/api/expedientes/conocimiento', { as: ajeno });
    expect(k.data).toEqual([expect.objectContaining({ id, solucion: 'Borrar la caché del navegador' })]);
    // Sin la organización, ni quién, ni la descripción.
    expect(Object.keys(k.data[0]!).sort()).toEqual([
      'causa_raiz',
      'id',
      'modulo',
      'resuelto',
      'solucion',
      'tipo',
      'titulo',
    ]);
    const e = (await s.api('GET', '/api/expedientes/{id}', { params: { id: id }, as: tecnico })).data;
    expect(e.entradas.filter((x) => x.tipo === 'estado').map((x) => x.texto)).toEqual(
      ['abierto → resuelto', 'en_curso → en_curso', 'en_curso → resuelto', 'resuelto → cerrado'].map((t, i) =>
        i === 1 ? 'resuelto → en_curso: Vuelve a pasar' : t,
      ),
    );
  });

  it('un problema se resuelve con la causa raíz; escalar sube de nivel hasta el último', async () => {
    const { s, tecnico, soporte } = await preparar();
    const problema = (await abrir(s, soporte, { tipo: 'problema', titulo: 'Lentitud en las consultas' })).data.id;
    const id = (await abrir(s, tecnico)).data.id;
    const escalar = (as: P, body: Record<string, unknown>) =>
      s.api('POST', '/api/expedientes/{id}/escalar', { params: { id: id }, as, body: body as { motivo: string } });
    expect((await escalar(tecnico, { motivo: 'Quiero que lo vea alguien más' })).status).toBe(403);
    expect((await escalar(soporte, { motivo: 'Pasa a desarrollo', problema_id: id })).status).toBe(400);
    expect((await escalar(soporte, { motivo: 'Pasa a desarrollo', problema_id: problema })).data).toEqual({
      id,
      nivel: 2,
    });
    expect((await escalar(soporte, { motivo: 'Al proveedor' })).data.nivel).toBe(3);
    expect((await escalar(soporte, { motivo: 'Más' })).status).toBe(409);
    expect((await s.api('GET', '/api/expedientes/{id}', { params: { id: id }, as: soporte })).data.problema_id).toBe(
      problema,
    );
    const p = (body: Record<string, unknown>) =>
      s.api('POST', '/api/expedientes/{id}/estado', {
        params: { id: problema },
        as: soporte,
        body: body as { estado: 'abierto' },
      });
    expect((await p({ estado: 'resuelto', solucion: 'Índice nuevo' })).status).toBe(400);
    expect(
      (await p({ estado: 'resuelto', solucion: 'Índice nuevo', causa_raiz: 'Faltaba un índice', correccion: '0.1.1' }))
        .status,
    ).toBe(200);
  });

  it('asigna solo a quien atiende y le avisa a él', async () => {
    const { s, tecnico, soporte, admin } = await preparar();
    const otro = await s.persona({ rol: 'soporte', nombre: 'Segundo nivel' });
    const id = (await abrir(s, tecnico)).data.id;
    const asignar = (as: P, asignado_id: number) =>
      s.api('POST', '/api/expedientes/{id}/asignar', { params: { id: id }, as, body: { asignado_id } });
    expect((await asignar(admin, otro.id)).status).toBe(403);
    expect((await asignar(soporte, tecnico.id)).status).toBe(400);
    expect((await asignar(soporte, otro.id)).status).toBe(200);
    expect(await avisos(s, otro)).toBe(2); // el expediente nuevo y la asignación
    // A partir de ahora, las novedades le llegan solo a él.
    await s.api('POST', '/api/expedientes/{id}/entradas', {
      params: { id: id },
      as: tecnico,
      body: { tipo: 'mensaje', texto: 'Más datos' },
    });
    expect(await avisos(s, otro)).toBe(3);
    expect(await avisos(s, soporte)).toBe(1);
  });

  it('las intervenciones técnicas las apunta el soporte, con su ámbito y su clase', async () => {
    const { s, admin, soporte } = await preparar();
    const cuerpo = {
      tipo: 'mantenimiento',
      titulo: 'Renovar el certificado',
      ambito: 'certificados',
      clase: 'preventivo',
    };
    expect((await abrir(s, admin, cuerpo)).status).toBe(403);
    expect((await abrir(s, soporte, { ...cuerpo, clase: '' })).status).toBe(400);
    expect((await abrir(s, admin, { ambito: 'certificados' })).status).toBe(400);
    const r = await abrir(s, soporte, { ...cuerpo, modulo: '' });
    expect(r.status).toBe(201);
    expect(
      (await s.api('GET', '/api/expedientes/{id}', { params: { id: r.data.id }, as: soporte })).data,
    ).toMatchObject({
      ambito: 'certificados',
      clase: 'preventivo',
    });
  });

  it('no abren expedientes la consulta ni las cuentas técnicas, y se revisan los datos', async () => {
    const { s, admin } = await preparar();
    const consulta = await s.persona({ rol: 'consulta' });
    expect((await abrir(s, consulta)).status).toBe(403);
    const cuenta = await s.api('POST', '/api/cuentas-tecnicas', {
      as: admin,
      body: { nombre: 'Integración', finalidad: 'Leer órdenes', rol: 'consulta', responsable_id: admin.id },
    });
    expect(cuenta.status).toBe(201);
    const r = await s.request('POST', '/api/expedientes', {
      headers: { authorization: `Bearer ${cuenta.data.credencial}` },
      body: { tipo: 'incidencia', titulo: 'x1', prioridad: 3 },
    });
    expect(r.status).toBe(403);
    expect((await mal(s, admin, { prioridad: 7 })).status).toBe(400);
    expect((await mal(s, admin, { tipo: 'queja' })).status).toBe(400);
    expect((await mal(s, admin, { modulo: 'inventado' })).status).toBe(400);
    expect((await mal(s, admin, { titulo: '' })).status).toBe(400);
  });

  it('avisa una sola vez de cada plazo vencido', async () => {
    const { s, tecnico, soporte } = await preparar();
    const id = (await abrir(s, tecnico, { prioridad: 1 })).data.id;
    expect(await revisarExpedientes(s.db, new Date())).toBe(0);
    // Dos horas después se ha pasado la primera respuesta (1 h); nueve horas después, también la resolución (8 h).
    const luego = (h: number) => new Date(Date.now() + h * 3_600_000);
    expect(await revisarExpedientes(s.db, luego(2))).toBe(1);
    expect(await revisarExpedientes(s.db, luego(3))).toBe(0);
    expect(await revisarExpedientes(s.db, luego(9))).toBe(1);
    expect(await avisos(s, soporte)).toBe(3);
    const lista = (await s.api('GET', '/api/expedientes', { as: soporte })).data;
    expect(lista.find((e) => e.id === id)?.fuera_de_plazo).toBe(false);
    await s.api('POST', '/api/expedientes/{id}/estado', {
      params: { id: id },
      as: soporte,
      body: { estado: 'resuelto', solucion: 'Hecho' },
    });
    expect(await revisarExpedientes(s.db, luego(48))).toBe(0);
  });
});
