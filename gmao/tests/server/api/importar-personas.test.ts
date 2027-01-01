import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

type Celda = string | number | null;

async function taller() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador', nombre: 'Ana Jefa' });
  const jefe = await s.persona({ rol: 'responsable' });
  const cargar = (filas: Record<string, Celda>[], mas: object = {}, as = admin) =>
    s.api('POST', '/api/importar/personas', { as, body: { filas, archivo: 'personal.xlsx', ...mas } });
  const personas = async () => (await s.api('GET', '/api/usuarios', { as: admin })).data;
  return { s, admin, jefe, cargar, personas };
}

const MARTA = { nombre: 'Marta Ruiz', email: 'Marta@Taller.es', rol: 'Técnico', especialidad: 'Mecánica' };

describe('traer personas de una hoja', () => {
  it('se simulan, entran todas con su ficha y no pueden abrir el programa hasta que se les da contraseña', async () => {
    const { s, admin, cargar, personas } = await taller();
    const filas = [
      {
        ...MARTA,
        telefono: 961234567,
        coste_hora: '18,50',
        horas_semana: 37.5,
        funciones: 'Tornos',
        puesto: 'Oficial',
      },
      {
        ...{ nombre: 'Luis Gil', email: 'luis@fuera.es', rol: 'operador de máquina', tipologia: 'externo' },
        ...{ fin_acceso: '31/12/2099', responsable: 'Ana Jefa' },
      },
    ];
    const antes = (await personas()).length;
    expect((await cargar(filas, { validar: true })).data).toMatchObject({ validas: 2, errores: [], creadas: 0 });
    expect(await personas()).toHaveLength(antes);

    const r = (await cargar(filas)).data;
    expect(r).toMatchObject({ creadas: 2, conciliacion: { esperadas: 2, encontradas: 2, faltan: [] } });
    const lista = await personas();
    const marta = lista.find((p) => p.email === 'marta@taller.es')!;
    expect(marta).toMatchObject({
      ...{ nombre: 'Marta Ruiz', rol: 'tecnico', especialidad: 'mecanica', telefono: '961234567', coste_hora: 18.5 },
      ...{ horas_semana: 37.5, funciones: 'Tornos', puesto: 'Oficial', tipologia: 'interno', sin_contrasena: 1 },
    });
    expect(lista.find((p) => p.email === 'luis@fuera.es')).toMatchObject({
      ...{ rol: 'operador', especialidad: 'general', tipologia: 'externo', vigente_hasta: '2099-12-31 23:59:59' },
      ...{ responsable_id: admin.id, horas_semana: 40 },
    });
    expect(
      await s.db.prepare('SELECT desde, coste_hora FROM tarifas_persona WHERE usuario_id = ?').bind(marta.id).first(),
    ).toEqual({ desde: '2000-01-01', coste_hora: 18.5 });

    const entrar = (password: string) => s.api('POST', '/api/entrar', { body: { email: 'marta@taller.es', password } });
    expect((await entrar('')).status).not.toBe(200);
    expect((await entrar('cualquiera-123')).status).toBe(401);
    await s.api('POST', '/api/usuarios/{id}/contrasena', {
      ...{ as: admin, params: { id: marta.id }, body: { password: 'k7fm-p3xa-aaaa-bbbb' } },
    });
    expect((await entrar('k7fm-p3xa-aaaa-bbbb')).status).toBe(200);
    expect((await personas()).find((p) => p.id === marta.id)!.sin_contrasena).toBe(0);
  });

  it('en el historial queda la fila y no el email', async () => {
    const { s, admin, cargar } = await taller();
    await cargar([MARTA]);
    const { results } = await s.db.prepare('SELECT fila, codigo FROM importacion_altas').all();
    expect(results).toEqual([{ fila: 2, codigo: 'fila 2' }]);
    const historial = (await s.api('GET', '/api/importar/historial', { as: admin })).data;
    expect(historial[0]).toMatchObject({ tipo: 'personas', creadas: 1, encontradas: 1 });
  });

  it('dice qué falla en cada fila y, si falla una, no entra ninguna', async () => {
    const { s, cargar, personas } = await taller();
    await cargar([MARTA]);
    const antes = (await personas()).length;
    const r = await cargar([
      { ...MARTA, email: 'bien@taller.es' },
      MARTA,
      { ...MARTA, email: 'BIEN@taller.es' },
      { ...MARTA, email: 'a@taller.es', rol: '' },
      { ...MARTA, email: 'b@taller.es', rol: 'Soporte' },
      { ...MARTA, email: 'c@taller.es', especialidad: 'Magia' },
      { ...MARTA, email: 'no es un email' },
      { ...MARTA, email: 'd@taller.es', tipologia: 'externo' },
      { ...MARTA, email: 'e@taller.es', tipologia: 'tecnica' },
    ]);
    expect(r.data.errores.map((e) => [e.fila, e.tipo])).toEqual([
      ...[
        [3, 'duplicado'],
        [4, 'duplicado'],
        [5, 'dato'],
        [6, 'referencia'],
        [7, 'referencia'],
      ],
      ...[
        [8, 'dato'],
        [9, 'dato'],
        [10, 'referencia'],
      ],
    ]);
    expect(r.data.creadas).toBe(0);
    expect(await personas()).toHaveLength(antes);
    expect(await s.db.prepare('SELECT COUNT(*) AS n FROM importaciones').first()).toEqual({ n: 1 });
  });

  it('solo quien gestiona a las personas, y valen las columnas de otro programa', async () => {
    const { s, admin, jefe, cargar, personas } = await taller();
    expect((await cargar([MARTA], {}, jefe)).status).toBe(403);
    const k = await s.api('POST', '/api/importar/correspondencias', {
      as: admin,
      body: {
        ...{ tipo: 'personas', nombre: 'Nóminas', columnas: { trabajador: 'nombre', correo: 'email' } },
        ...{ valores: {}, fijos: { rol: 'tecnico' } },
      },
    });
    expect(k.status).toBe(201);
    const r = await cargar([{ trabajador: 'Eva Sanz', correo: 'eva@taller.es' }], { correspondencia_id: k.data.id });
    expect(r.data.creadas).toBe(1);
    expect((await personas()).find((p) => p.email === 'eva@taller.es')).toMatchObject({ rol: 'tecnico' });
  });

  it('mil personas de una vez caben en una petición', async () => {
    const { cargar } = await taller();
    const letra = (n: number) => String.fromCharCode(97 + (n % 26));
    const filas = Array.from({ length: 1000 }, (_, i) => ({
      ...MARTA,
      nombre: `Persona ${letra(i)}${letra(i / 26)}`,
      email: `p${String(i)}@taller.es`,
    }));
    expect((await cargar(filas)).data).toMatchObject({ creadas: 1000, conciliacion: { encontradas: 1000 } });
  });
});
