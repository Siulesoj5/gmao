import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

/**
 * Cuota de almacenamiento: lo que ocupan los archivos adjuntos de una organización y las de debajo, en MB
 * (1 MB = 1.048.576 bytes). Con límite duro no se guarda un archivo que lo pase; no se borra nada.
 *
 * Cuentas hechas a mano: el límite de 2 MB son 2 × 1.048.576 = 2.097.152 bytes. Con 2.097.000 bytes ya guardados
 * quedan 152 libres: un archivo de 11 bytes cabe (2.097.011) y uno de 200 no (2.097.211). Lo guardado, 2.097.011
 * bytes, son 1,99986 MB: se enseña como 2 (hacia arriba), pero el nivel es «aviso» y no «lleno», porque no ha
 * llegado a 2.
 */
const archivo = (bytes: number) =>
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new Array<number>(bytes - 8).fill(7)]).toString(
    'base64',
  );

async function preparar() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador', nombre: 'Admin central' });
  const norte = await s.organizacion({ codigo: 'NORTE', nombre: 'Planta Norte' });
  const sur = await s.organizacion({ codigo: 'SUR', nombre: 'Planta Sur' });
  const adminNorte = await s.persona({ rol: 'administrador', organizacion_id: norte, nombre: 'Admin Norte' });
  const jefaNorte = await s.persona({ rol: 'responsable', organizacion_id: norte, nombre: 'Jefa Norte' });
  const jefaSur = await s.persona({ rol: 'responsable', organizacion_id: sur, nombre: 'Jefa Sur' });
  const maquinaNorte = await s.maquina({ organizacion_id: norte });
  const maquinaSur = await s.maquina({ organizacion_id: sur });
  // Lo que ya hay guardado en Norte: un archivo grande (el tamaño se apunta aparte de los datos).
  await s.db
    .prepare(
      "INSERT INTO adjuntos (entidad, entidad_id, nombre, tipo, tamano, datos) VALUES ('activo', ?, 'plano.pdf', 'application/pdf', 2097000, x'00')",
    )
    .bind(maquinaNorte)
    .run();
  const subir = (as: typeof jefaNorte, maquina: number, bytes: number, nombre = `f${bytes}.png`) =>
    s.request('POST', '/api/adjuntos', {
      as,
      body: { entidad: 'activo', entidad_id: maquina, nombre, tipo: 'image/png', datos: archivo(bytes) },
    });
  return { s, admin, norte, sur, adminNorte, jefaNorte, jefaSur, maquinaNorte, maquinaSur, subir };
}

describe('cuota de almacenamiento', () => {
  it('con el límite duro, cabe lo que cabe y lo que lo pasa no se guarda; no se borra nada', async () => {
    const { s, admin, norte, adminNorte, jefaNorte, maquinaNorte, subir } = await preparar();
    const r = await s.request('PUT', `/api/organizaciones/${norte}/cuotas/almacenamiento`, {
      as: admin,
      body: { aviso: 1, limite: 2 },
    });
    expect(r.status).toBe(200);
    expect((await subir(jefaNorte, maquinaNorte, 11)).status).toBe(201);
    const pasa = await subir(jefaNorte, maquinaNorte, 200);
    expect(pasa.status).toBe(409);
    const { error } = (await pasa.json()) as { error: string };
    expect(error).toContain('límite de MB');
    expect(error).toContain('no se ha borrado nada');
    expect(await s.db.prepare('SELECT COUNT(*) AS n FROM adjuntos').first('n')).toBe(2);
    const { data } = await s.api('GET', '/api/organizaciones/{id}/derechos', { as: adminNorte, params: { id: norte } });
    expect(data.cuotas).toMatchObject([
      { metrica: 'almacenamiento', nombre: 'Almacenamiento de archivos', consumo: 2, nivel: 'aviso' },
    ]);
    // Solo informativo: se avisa, pero se guarda.
    await s.request('PUT', `/api/organizaciones/${norte}/cuotas/almacenamiento`, {
      as: admin,
      body: { aviso: 1, limite: 2, duro: false },
    });
    expect((await subir(jefaNorte, maquinaNorte, 200)).status).toBe(201);
  });

  it('cuenta los archivos de las órdenes de la organización, y no los de otra', async () => {
    const { s, admin, norte, jefaNorte, jefaSur, maquinaNorte, maquinaSur, subir } = await preparar();
    // Un archivo de una orden de una máquina de Norte también cuenta en Norte.
    const orden = await s.db
      .prepare(
        "INSERT INTO ordenes (activo_id, tipo, titulo, estado) VALUES (?, 'correctivo', 'Avería', 'abierta') RETURNING id",
      )
      .bind(maquinaNorte)
      .first<number>('id');
    await s.db
      .prepare(
        "INSERT INTO adjuntos (entidad, entidad_id, nombre, tipo, tamano, datos) VALUES ('orden', ?, 'foto.jpg', 'image/jpeg', 1000, x'00')",
      )
      .bind(orden)
      .run();
    await s.request('PUT', `/api/organizaciones/${norte}/cuotas/almacenamiento`, { as: admin, body: { limite: 2 } });
    // 2.097.000 + 1.000 = 2.098.000 bytes, ya por encima de 2.097.152: en Norte no cabe ni un archivo pequeño.
    expect((await subir(jefaNorte, maquinaNorte, 11)).status).toBe(409);
    // Sur no tiene cuota y sus archivos no cuentan en Norte.
    expect((await subir(jefaSur, maquinaSur, 200)).status).toBe(201);
    const { data } = await s.api('GET', '/api/organizaciones/{id}/consumo', { as: admin, params: { id: norte } });
    // 2.098.000 / 1.048.576 = 2,0008 MB: se enseña 3, hacia arriba.
    expect(data.find((m) => m.metrica === 'almacenamiento')!.ahora).toBe(3);
  });

  it('la cuota de la central cuenta lo de todas las plantas', async () => {
    const { s, admin, jefaSur, maquinaSur, subir } = await preparar();
    await s.request('PUT', '/api/organizaciones/1/cuotas/almacenamiento', { as: admin, body: { limite: 2 } });
    // Norte ya tiene 2.097.000 bytes; Sur sube 11 (cabe) y luego 200 (ya no: 2.097.211 > 2.097.152).
    expect((await subir(jefaSur, maquinaSur, 11)).status).toBe(201);
    expect((await subir(jefaSur, maquinaSur, 200)).status).toBe(409);
  });
});
