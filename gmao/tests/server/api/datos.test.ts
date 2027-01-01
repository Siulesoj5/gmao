import { describe, expect, it } from 'vitest';
import {
  COLUMNAS_OCULTAS,
  GRUPOS,
  INTERNAS,
  TABLAS,
} from '../../../apps/server/src/features/datos/domain/definiciones.ts';
import { juntar, SEGUIDAS } from '../../../apps/server/src/features/datos/domain/tabla.ts';
import { LISTAS } from '../../../apps/server/src/features/maestros/domain/listas.ts';
import { createTestServer } from '../support/server.ts';

/** Las que tienen su propia tabla en Maestros, con altas y cambios. */
const CON_PANTALLA = ['ubicaciones', 'almacenes'];

const maquina = async (s: ReturnType<typeof createTestServer>, codigo: string, org = 1) =>
  (await s.env.DB.prepare('INSERT INTO activos (codigo, nombre, organizacion_id) VALUES (?, ?, ?) RETURNING id')
    .bind(codigo, `Máquina ${codigo}`, org)
    .first<{ id: number }>())!.id;

describe('todos los datos se ven desde Maestros', () => {
  it('cada tabla de la base de datos está en Maestros, o en la lista corta de las que no se enseñan', async () => {
    const s = createTestServer();
    const { results } = await s.env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    ).all<{ name: string }>();
    const vistas = new Set([
      ...Object.values(LISTAS).map((l) => l.tabla),
      ...CON_PANTALLA,
      ...Object.values(TABLAS).flatMap((t) => t.cubre),
    ]);
    const olvidadas = results.map((r) => r.name).filter((t) => !vistas.has(t) && !(t in INTERNAS));
    expect(olvidadas).toEqual([]);
    expect([...vistas].filter((t) => t in INTERNAS)).toEqual([]);
    expect(Object.keys(TABLAS).length).toBe(GRUPOS.reduce((n, g) => n + Object.keys(g.tablas).length, 0));
  });

  it('y también cada columna, salvo las ocultas con su motivo', async () => {
    const s = createTestServer();
    const faltan: string[] = [];
    for (const t of Object.values(TABLAS))
      for (const tabla of t.cubre) {
        const { results } = await s.env.DB.prepare(`SELECT name FROM pragma_table_info('${tabla}')`).all<{
          name: string;
        }>();
        const sql = [
          t.desde,
          t.filtro({ org: { id: 1 }, activos: null, permisos: [], administra: [1], audita: [1] } as never),
        ]
          .concat(
            t.enlace,
            t.columnas.map((c) => c.sql),
          )
          .join(' ');
        for (const { name } of results)
          if (name !== 'id' && !(name in (COLUMNAS_OCULTAS[tabla] ?? {})) && !new RegExp(`\\b${name}\\b`).test(sql))
            faltan.push(`${tabla}.${name}`);
      }
    expect(faltan).toEqual([]);
  });

  it('las contraseñas y los códigos secretos no salen en ninguna consulta', () => {
    const sql = JSON.stringify(TABLAS);
    for (const secreto of ['password_hash', 'password_salt', 'codigo_hash', 'token_hash', 'x.datos'])
      expect(sql).not.toContain(secreto);
  });

  // Hace dos peticiones por tabla y cada vez hay más: en GitHub pasa de los 5 segundos de por defecto.
  it('un administrador abre todas las tablas y puede buscar en ellas', async () => {
    const s = createTestServer();
    const admin = await s.persona({ rol: 'administrador' });
    await maquina(s, 'T1');
    const { data } = await s.api('GET', '/api/datos', { as: admin });
    const claves = data.flatMap((g) => g.tablas.map((t) => t.clave));
    expect(claves).toEqual(Object.keys(TABLAS));
    for (const tabla of claves) {
      const r = await s.api('GET', '/api/datos/{tabla}', { as: admin, params: { tabla }, query: { buscar: 'zzz' } });
      expect(r.status, tabla).toBe(200);
      const entera = await s.api('GET', '/api/datos/{tabla}', { as: admin, params: { tabla } });
      expect(entera.data.total, tabla).toBe(data.flatMap((g) => g.tablas).find((t) => t.clave === tabla)!.total);
      for (const f of entera.data.filas) expect(f.celdas).toHaveLength(entera.data.columnas.length);
    }
  }, 60_000);

  it('buscar en muchas columnas no pasa de los 100 niveles que admite D1', async () => {
    const s = createTestServer();
    const columnas = Array.from({ length: 120 }, (_, i) => `'t${i}'`);
    const sql = juntar(columnas);
    // Dentro de cada paréntesis no hay más de las seguidas que se admiten (cada una lleva su separador).
    const niveles = [0];
    for (const [t] of sql.matchAll(/'[^']*'|char\(31\)|\|\||[()]/g)) {
      if (t === '(') niveles.push(0);
      else if (t === ')') niveles.pop();
      else if (t === '||') expect(++niveles[niveles.length - 1]!).toBeLessThan(SEGUIDAS * 2);
    }
    const r = await s.env.DB.prepare(`SELECT ${sql} AS todo`).first<{ todo: string }>();
    expect(r!.todo.split('\x1f')).toEqual(columnas.map((c) => c.slice(1, -1)));
  });

  it('cada fila lleva a su ficha, se busca por lo que se lee y va por páginas', async () => {
    const s = createTestServer();
    const admin = await s.persona({ rol: 'administrador' });
    const id = await maquina(s, 'T1');
    await maquina(s, 'T2');
    const ver = async (query: object) =>
      (await s.api('GET', '/api/datos/{tabla}', { as: admin, params: { tabla: 'activos' }, query })).data;
    const una = await ver({ buscar: 't1' });
    expect(una.total).toBe(1);
    expect(una.filas[0]!.enlace).toBe(`/activos/${id}`);
    expect((await ver({ buscar: 'EN SERVICIO' })).total).toBe(2);
    const segunda = await ver({ pagina: 2, por_pagina: 1 });
    expect(segunda.total).toBe(2);
    expect(segunda.filas.map((f) => f.celdas[0])).toEqual(['T2']);
  });
});

describe('cada persona ve solo lo que le permiten sus permisos', () => {
  it('un técnico no ve personas, costes ni auditoría', async () => {
    const s = createTestServer();
    const tecnico = await s.persona({ rol: 'tecnico' });
    const claves = (await s.api('GET', '/api/datos', { as: tecnico })).data.flatMap((g) =>
      g.tablas.map((t) => t.clave),
    );
    expect(claves).toContain('activos');
    for (const t of ['usuarios', 'presupuestos', 'auditoria', 'organizaciones', 'aprobaciones_gasto', 'ajustes']) {
      expect(claves).not.toContain(t);
      expect((await s.request('GET', `/api/datos/${t}`, { as: tecnico })).status).toBe(403);
    }
    const ordenes = await s.api('GET', '/api/datos/{tabla}', { as: tecnico, params: { tabla: 'ordenes' } });
    expect(ordenes.data.columnas.map((c) => c.nombre)).not.toContain('Coste externo');
  });

  it('las tablas secretas y las que no existen responden igual', async () => {
    const s = createTestServer();
    const admin = await s.persona({ rol: 'administrador' });
    for (const t of ['sesiones', 'credenciales_tecnicas', 'intentos_fallidos', 'no_existe', 'constructor'])
      expect((await s.request('GET', `/api/datos/${t}`, { as: admin })).status).toBe(404);
  });

  it('no se ven las máquinas de otra organización', async () => {
    const s = createTestServer();
    const admin = await s.persona({ rol: 'administrador' });
    await s.env.DB.prepare(
      "INSERT INTO organizaciones (id, codigo, nombre, padre_id) VALUES (9, 'OTRA', 'Otra', 1)",
    ).run();
    await maquina(s, 'T1');
    await maquina(s, 'AJENA', 9);
    const r = await s.api('GET', '/api/datos/{tabla}', { as: admin, params: { tabla: 'activos' } });
    expect(r.data.filas.map((f) => f.celdas[0])).toEqual(['T1']);
  });

  it('una sugerencia anónima no dice de quién es, ni se encuentra buscando su nombre', async () => {
    const s = createTestServer();
    const admin = await s.persona({ rol: 'administrador' });
    const autor = await s.persona({ rol: 'operador', nombre: 'Berta Zurbano' });
    await s.env.DB.prepare(
      `INSERT INTO sugerencias (organizacion_id, usuario_id, categoria, texto, anonima)
       VALUES (1, ?, 'mejora', 'Más luz', 1), (1, ?, 'mejora', 'Más bancos', 0)`,
    )
      .bind(autor.id, autor.id)
      .run();
    const r = await s.api('GET', '/api/datos/{tabla}', {
      as: admin,
      params: { tabla: 'sugerencias' },
      query: { buscar: 'Zurbano' },
    });
    expect(r.data.filas.map((f) => f.celdas[2])).toEqual(['Más bancos']);
  });
});
