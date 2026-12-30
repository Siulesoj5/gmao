import { describe, expect, it } from 'vitest';
import { createTestServer, type PersonaDePrueba } from '../support/server.ts';

/**
 * Cambiar el nombre de un código que ya se usa: el código no cambia; si la instalación pide validar los maestros, el
 * nombre nuevo se propone y lo acepta (o rechaza, con motivo) otra persona que pueda cambiar el código. Quien
 * administra otra organización también puede proponer un nombre para un código del catálogo común.
 *
 * Organización central (1) con dos administradores; Norte con el suyo y una responsable.
 */
async function preparar({ validar = true, usado = true } = {}) {
  const s = createTestServer();
  const ana = await s.persona({ rol: 'administrador', nombre: 'Ana, central' });
  const luis = await s.persona({ rol: 'administrador', nombre: 'Luis, central' });
  const norte = await s.organizacion({ codigo: 'NORTE', nombre: 'Planta Norte' });
  const adminNorte = await s.persona({ rol: 'administrador', organizacion_id: norte, nombre: 'Admin Norte' });
  const jefaNorte = await s.persona({ rol: 'responsable', organizacion_id: norte, nombre: 'Jefa Norte' });
  expect(
    (await s.request('POST', '/api/maestros/familias', { as: ana, body: { codigo: 'MEM', nombre: 'Membranas' } }))
      .status,
  ).toBe(201);
  if (usado)
    expect(
      (
        await s.api('POST', '/api/almacen/repuestos', {
          as: ana,
          body: { codigo: 'R-1', descripcion: 'Membrana de bomba', familia: 'MEM' },
        })
      ).status,
    ).toBe(201);
  if (validar) await s.request('PUT', '/api/ajustes', { as: ana, body: { validar_maestros: true } });
  return { s, ana, luis, norte, adminNorte, jefaNorte };
}
type S = Awaited<ReturnType<typeof preparar>>['s'];

const proponer = (s: S, as: PersonaDePrueba, body: Record<string, unknown>, codigo = 'MEM') =>
  s.request('POST', `/api/maestros/familias/${codigo}/renombre`, { as, body });
const resolver = (s: S, as: PersonaDePrueba, id: number, body: Record<string, unknown>) =>
  s.request('POST', `/api/maestros/familias/renombres/${id}/resolver`, { as, body });
const pendientes = async (s: S, as: PersonaDePrueba) =>
  (await s.api('GET', '/api/maestros/{lista}/renombres', { as, params: { lista: 'familias' } })).data;
const nombre = async (s: S, as: PersonaDePrueba) =>
  (await s.api('GET', '/api/maestros/{lista}', { as, params: { lista: 'familias' } })).data.filas.find(
    (f) => f.codigo === 'MEM',
  )?.nombre;
const error = async (r: Response) => ((await r.json()) as { error: string }).error;

describe('cambio de nombre de un código en uso', () => {
  it('con la política puesta, no se cambia directamente: se propone y lo acepta otra persona', async () => {
    const { s, ana, luis } = await preparar();
    const directo = await s.request('PUT', '/api/maestros/familias/MEM', {
      as: ana,
      body: { nombre: 'Membranas y diafragmas' },
    });
    expect(directo.status).toBe(409);
    expect(await error(directo)).toContain('propón el nombre nuevo');
    const r = await proponer(s, ana, {
      nombre: 'Membranas y diafragmas',
      motivo: 'También se guardan aquí los retenes',
    });
    expect(r.status).toBe(201);
    const { id } = (await r.json()) as { id: number };
    // Hasta que se acepta, el nombre es el de siempre.
    expect(await nombre(s, ana)).toBe('Membranas');
    expect(await pendientes(s, ana)).toEqual([
      expect.objectContaining({
        id,
        codigo: 'MEM',
        nombre_antes: 'Membranas',
        nombre_nuevo: 'Membranas y diafragmas',
        usos: 1,
        puede_aceptar: false,
        puede_retirar: true,
      }),
    ]);
    expect(await pendientes(s, luis)).toMatchObject([{ puede_aceptar: true, puede_retirar: false }]);
    // Quien lo propone no lo acepta.
    const yo = await resolver(s, ana, id, { decision: 'aceptar' });
    expect(yo.status).toBe(409);
    expect(await error(yo)).toContain('otra persona');
    // Luis tiene un aviso, y lo acepta.
    expect(
      await s.db
        .prepare("SELECT COUNT(*) AS n FROM notificaciones WHERE usuario_id = ? AND texto LIKE '%falta aceptarlo%'")
        .bind(luis.id)
        .first('n'),
    ).toBe(1);
    expect((await resolver(s, luis, id, { decision: 'aceptar' })).status).toBe(200);
    expect(await nombre(s, ana)).toBe('Membranas y diafragmas');
    expect(await pendientes(s, ana)).toEqual([]);
    // El repuesto sigue con su código, y queda en la auditoría quién lo aceptó.
    expect(await s.db.prepare("SELECT familia FROM repuestos WHERE codigo = 'R-1'").first('familia')).toBe('MEM');
    const apunte = await s.db
      .prepare(
        "SELECT usuario_id, detalle FROM auditoria WHERE accion = 'maestros.cambio' AND objeto = 'familias_repuesto:MEM'",
      )
      .first<{ usuario_id: number; detalle: string }>();
    expect(apunte).toMatchObject({ usuario_id: luis.id });
    expect(apunte!.detalle).toContain('Membranas → Membranas y diafragmas (propuesta aceptada)');
    // Y Ana sabe que se ha aceptado.
    expect(
      await s.db
        .prepare("SELECT COUNT(*) AS n FROM notificaciones WHERE usuario_id = ? AND texto LIKE 'Se ha aceptado%'")
        .bind(ana.id)
        .first('n'),
    ).toBe(1);
  });

  it('rechazar pide motivo; retirar solo lo hace quien la propuso; solo una pendiente por código', async () => {
    const { s, ana, luis } = await preparar();
    const { id } = (await (await proponer(s, ana, { nombre: 'Retenes', motivo: 'Más claro' })).json()) as {
      id: number;
    };
    expect((await proponer(s, luis, { nombre: 'Sellos', motivo: 'Otra idea' })).status).toBe(409);
    expect((await resolver(s, luis, id, { decision: 'rechazar' })).status).toBe(400);
    expect((await resolver(s, luis, id, { decision: 'retirar' })).status).toBe(403);
    expect((await resolver(s, luis, id, { decision: 'rechazar', motivo: 'Los retenes van aparte' })).status).toBe(200);
    expect(await nombre(s, ana)).toBe('Membranas');
    // Ya resuelta, no se vuelve a resolver.
    expect((await resolver(s, luis, id, { decision: 'aceptar' })).status).toBe(404);
    const otra = (await (
      await proponer(s, ana, { nombre: 'Membranas de goma', motivo: 'Solo hay de goma' })
    ).json()) as {
      id: number;
    };
    expect((await resolver(s, ana, otra.id, { decision: 'retirar' })).status).toBe(200);
    expect(await pendientes(s, luis)).toEqual([]);
  });

  it('no se propone un nombre repetido ni el mismo; si el nombre cambió entretanto, no se acepta', async () => {
    const { s, ana, luis } = await preparar({ validar: false });
    await s.request('POST', '/api/maestros/familias', { as: ana, body: { codigo: 'RET', nombre: 'Retenes' } });
    expect((await proponer(s, ana, { nombre: 'retenes', motivo: 'x' })).status).toBe(409);
    expect((await proponer(s, ana, { nombre: 'Membranas', motivo: 'x' })).status).toBe(400);
    expect((await proponer(s, ana, { nombre: 'Membranas planas' })).status).toBe(400);
    const { id } = (await (await proponer(s, ana, { nombre: 'Membranas planas', motivo: 'Solo planas' })).json()) as {
      id: number;
    };
    // Sin la política, Ana lo cambia directamente mientras tanto.
    expect(
      (await s.request('PUT', '/api/maestros/familias/MEM', { as: ana, body: { nombre: 'Membranas de caucho' } }))
        .status,
    ).toBe(200);
    const r = await resolver(s, luis, id, { decision: 'aceptar' });
    expect(r.status).toBe(409);
    expect(await error(r)).toContain('Membranas de caucho');
    expect(await nombre(s, ana)).toBe('Membranas de caucho');
  });

  it('quien administra otra organización propone para el catálogo común y lo acepta la central; quien no administra, no', async () => {
    const { s, ana, adminNorte, jefaNorte } = await preparar();
    // Cambiarlo directamente no puede: es del catálogo común.
    expect(
      (
        await s.request('PUT', '/api/maestros/familias/MEM', {
          as: adminNorte,
          body: { nombre: 'Membranas y diafragmas' },
        })
      ).status,
    ).toBe(403);
    expect((await proponer(s, jefaNorte, { nombre: 'Membranas y diafragmas', motivo: 'x' })).status).toBe(403);
    const r = await proponer(s, adminNorte, {
      nombre: 'Membranas y diafragmas',
      motivo: 'En Norte los guardamos juntos',
    });
    expect(r.status).toBe(201);
    const { id } = (await r.json()) as { id: number };
    // Norte no puede aceptar su propia propuesta ni ninguna del catálogo común.
    expect(await pendientes(s, adminNorte)).toMatchObject([{ puede_aceptar: false, puede_retirar: true }]);
    expect(
      await s.db
        .prepare("SELECT COUNT(*) AS n FROM notificaciones WHERE usuario_id = ? AND texto LIKE '%falta aceptarlo%'")
        .bind(ana.id)
        .first('n'),
    ).toBe(1);
    expect((await resolver(s, ana, id, { decision: 'aceptar' })).status).toBe(200);
    expect(await nombre(s, adminNorte)).toBe('Membranas y diafragmas');
  });

  it('sin usos, o sin la política, se cambia directamente como siempre', async () => {
    const sinUsos = await preparar({ usado: false });
    expect(
      (
        await sinUsos.s.request('PUT', '/api/maestros/familias/MEM', {
          as: sinUsos.ana,
          body: { nombre: 'Membranas planas' },
        })
      ).status,
    ).toBe(200);
    const sinPolitica = await preparar({ validar: false });
    expect(
      (
        await sinPolitica.s.request('PUT', '/api/maestros/familias/MEM', {
          as: sinPolitica.ana,
          body: { nombre: 'Membranas planas' },
        })
      ).status,
    ).toBe(200);
  });
});
