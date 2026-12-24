import { hashPassword } from '../../../shared/crypto.ts';
import { sentenciaAuditoria } from '../../../shared/auditoria.ts';
import { sentenciasMovimiento } from '../../almacen/infra/stock.ts';
import { copiarAPrueba } from '../../organizaciones/infra/copia.ts';
import { crearOrden } from '../../ordenes/infra/crear.ts';
import {
  ARTICULOS_DEMO,
  type ClaveOrg,
  type ClavePersona,
  correoDemo,
  enDias,
  ORGANIZACIONES_DEMO,
  PERSONAS_DEMO,
  PROVEEDORES_DEMO,
} from '../domain/datos.ts';

/**
 * Carga los datos de demostración sobre una base recién creada (solo con la primera cuenta, de administrador, en la
 * organización 1). La organización 1 pasa a ser el grupo, del que cuelgan las plantas. Todas las cuentas de ejemplo
 * entran con la misma contraseña que la primera. Devuelve el id de la planta en la que conviene empezar.
 */
export async function cargarDemo(db: D1Database, adminId: number, contrasena: string, hoy: string): Promise<number> {
  const uno = async (sql: string, ...args: unknown[]): Promise<number> =>
    (await db
      .prepare(`${sql} RETURNING id`)
      .bind(...args)
      .first<{ id: number }>())!.id;

  /** Lo mismo para una lista, en un solo lote: D1 limita las consultas de cada petición. Devuelve los ids por clave. */
  const varios = async <T extends { clave: string }>(
    lista: readonly T[],
    sql: string,
    valores: (x: T) => unknown[],
  ): Promise<Record<T['clave'], number>> => {
    const r = await db.batch<{ id: number }>(lista.map((x) => db.prepare(`${sql} RETURNING id`).bind(...valores(x))));
    return Object.fromEntries(lista.map((x, i) => [x.clave, r[i]!.results[0]!.id])) as Record<T['clave'], number>;
  };

  // ── Organizaciones y configuración ──
  await db
    .prepare(
      "UPDATE organizaciones SET codigo = 'GRUPO-DEMO', nombre = 'Grupo Industrial Demo', nivel = 'GRUPO' WHERE id = 1",
    )
    .run();
  const org: Record<ClaveOrg, number> = { grupo: 1, norte: 0, sur: 0, este: 0 };
  Object.assign(
    org,
    await varios(
      ORGANIZACIONES_DEMO,
      'INSERT INTO organizaciones (codigo, nombre, nivel, padre_id, estado) VALUES (?, ?, ?, 1, ?)',
      (o) => [o.codigo, o.nombre, o.nivel, o.estado],
    ),
  );
  await db.batch([
    db.prepare("INSERT INTO organizacion_ajustes (organizacion_id, clave, valor) VALUES (1, 'moneda', 'EUR')"),
    db
      .prepare(
        "INSERT INTO organizacion_ajustes (organizacion_id, clave, valor) VALUES (?, 'umbral_aprobacion_gasto', '500')",
      )
      .bind(org.norte),
    db
      .prepare(
        "INSERT INTO organizacion_ajustes (organizacion_id, clave, valor) VALUES (?, 'dias_aviso_caducidad', '45')",
      )
      .bind(org.norte),
    db
      .prepare("INSERT INTO organizacion_modulos (organizacion_id, modulo, activo) VALUES (?, 'rondas', 0)")
      .bind(org.sur),
    db
      .prepare("INSERT INTO organizacion_modulos (organizacion_id, modulo, activo) VALUES (?, 'produccion', 0)")
      .bind(org.sur),
    db.prepare("UPDATE almacenes SET organizacion_id = ? WHERE codigo = 'GEN'").bind(org.norte),
  ]);

  // ── Personas (misma contraseña que la primera cuenta) ──
  const { hash, salt } = await hashPassword(contrasena);
  const persona: Record<ClavePersona, number> = await varios(
    PERSONAS_DEMO,
    `INSERT INTO usuarios (nombre, email, password_hash, password_salt, rol, especialidad, coste_hora, organizacion_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    (p) => [p.nombre, correoDemo(p.clave), hash, salt, p.rol, p.especialidad, p.coste, org[p.org]],
  );
  await db.batch([
    db.prepare('UPDATE usuarios SET organizacion_id = 1 WHERE id = ?').bind(adminId),
    // Administradora con alcance solo en su planta; dirección con el permiso económico, sin tocar lo técnico.
    db
      .prepare('INSERT INTO administradores (usuario_id, organizacion_id, permisos) VALUES (?, ?, ?)')
      .bind(persona.lucia, org.norte, 'organizaciones.gestionar,usuarios.gestionar,auditoria.ver,compras.aprobar'),
    db
      .prepare(
        `INSERT INTO usuario_permisos (usuario_id, organizacion_id, permiso, concedido)
         SELECT id, organizacion_id, 'compras.aprobar', 1 FROM usuarios WHERE id = ?`,
      )
      .bind(persona.elena),
    db
      .prepare("INSERT INTO usuario_habilitaciones (usuario_id, tipo, caduca) VALUES (?, 'ELEC-AUT', ?)")
      .bind(persona.andres, enDias(hoy, 400)),
    db
      .prepare("INSERT INTO usuario_habilitaciones (usuario_id, tipo, caduca) VALUES (?, 'ELEC-CUA', ?)")
      .bind(persona.andres, enDias(hoy, 30)),
    db
      .prepare("INSERT INTO usuario_habilitaciones (usuario_id, tipo, caduca) VALUES (?, 'CARRETILLA', NULL)")
      .bind(persona.sara),
    db
      .prepare("INSERT INTO usuario_habilitaciones (usuario_id, tipo, caduca) VALUES (?, 'ALTURA', ?)")
      .bind(persona.sara, enDias(hoy, -3)),
    db
      .prepare("INSERT INTO usuario_habilitaciones (usuario_id, tipo, caduca) VALUES (?, 'SOLDADURA', ?)")
      .bind(persona.nuria, enDias(hoy, 200)),
  ]);

  // ── Proveedores (catálogo común) ──
  const prov = await varios(
    PROVEEDORES_DEMO,
    `INSERT INTO proveedores (codigo, nombre, tipo, homologado, homologado_hasta, alcance_homologacion, plazo_entrega_dias)
       VALUES (?, ?, ?, 1, ?, ?, 7)`,
    (p) => [p.codigo, p.nombre, p.tipo, p.hasta === null ? null : enDias(hoy, p.hasta), p.alcance],
  );

  // ── Ubicaciones y árbol de activos ──
  const nave1 = await uno("INSERT INTO ubicaciones (nombre, organizacion_id) VALUES ('Nave 1', ?)", org.norte);
  const exterior = await uno(
    "INSERT INTO ubicaciones (nombre, organizacion_id) VALUES ('Patio y muelles', ?)",
    org.norte,
  );
  const naveA = await uno("INSERT INTO ubicaciones (nombre, organizacion_id) VALUES ('Nave A', ?)", org.sur);
  const activo = async (
    o: number,
    codigo: string,
    nombre: string,
    ubicacion: number,
    criticidad: string,
    clase: string,
    padre: number | null = null,
  ) =>
    uno(
      `INSERT INTO activos (codigo, nombre, ubicacion_id, criticidad, clase_id, padre_id, centro_coste, organizacion_id,
         horas_uso)
       VALUES (?, ?, ?, ?, (SELECT id FROM tax_clases WHERE codigo = ?), ?, 'MANT', ?, ?)`,
      codigo,
      nombre,
      ubicacion,
      criticidad,
      clase,
      padre,
      o,
      1000 + ((codigo.length * 337) % 3000),
    );
  const linea = await activo(org.norte, 'DEMO-LIN1', 'Línea de mecanizado 1', nave1, 'A', 'OTR');
  const torno = await activo(org.norte, 'DEMO-TOR1', 'Torno CNC', nave1, 'A', 'TCN', linea);
  const fresa = await activo(org.norte, 'DEMO-FRE1', 'Fresadora CNC', nave1, 'A', 'CMZ', linea);
  const cabezal = await activo(org.norte, 'DEMO-TOR1-CAB', 'Cabezal del torno CNC', nave1, 'A', 'TCN', torno);
  const compresor = await activo(org.norte, 'DEMO-COMP1', 'Compresor de tornillo', nave1, 'B', 'NEU');
  const carretilla = await activo(org.norte, 'DEMO-CAR1', 'Carretilla elevadora', exterior, 'B', 'CAR');
  const trafo = await activo(org.norte, 'DEMO-CT1', 'Centro de transformación', exterior, 'A', 'OTR');
  const prensa = await activo(org.sur, 'DEMO-PRE1', 'Prensa hidráulica 250 t', naveA, 'A', 'PRE');
  const robot = await activo(org.sur, 'DEMO-ROB1', 'Robot de soldadura', naveA, 'B', 'SOL');
  await activo(org.sur, 'DEMO-COMP2', 'Compresor de pistón', naveA, 'C', 'NEU');
  await db.batch([
    db.prepare("INSERT INTO activo_habilitaciones (activo_id, tipo) VALUES (?, 'CARRETILLA')").bind(carretilla),
    db.prepare("INSERT INTO activo_habilitaciones (activo_id, tipo) VALUES (?, 'ELEC-CUA')").bind(trafo),
    db.prepare("INSERT INTO activo_habilitaciones (activo_id, tipo) VALUES (?, 'SOLDADURA')").bind(robot),
    db
      .prepare('INSERT INTO habilitaciones_maquina (usuario_id, activo_id, caduca) VALUES (?, ?, ?)')
      .bind(persona.andres, cabezal, enDias(hoy, 180)),
    db
      .prepare('INSERT INTO habilitaciones_maquina (usuario_id, activo_id, caduca) VALUES (?, ?, ?)')
      .bind(persona.sara, cabezal, enDias(hoy, 20)),
    ...[linea, torno, fresa, cabezal].map((a) =>
      db.prepare('INSERT INTO usuario_activos (usuario_id, activo_id) VALUES (?, ?)').bind(persona.pablo, a),
    ),
    db
      .prepare(
        `INSERT INTO planes (activo_id, titulo, especialidad, frecuencia_tipo, frecuencia_valor, ultima_fecha)
         VALUES (?, 'Revisión del compresor: filtros, aceite y purgas', 'mecanica', 'meses', 3, ?)`,
      )
      .bind(compresor, enDias(hoy, -100)),
    db
      .prepare(
        `INSERT INTO planes (activo_id, titulo, especialidad, frecuencia_tipo, frecuencia_valor, ultima_fecha)
         VALUES (?, 'Engrase y holguras del torno', 'mecanica', 'horas', 500, ?)`,
      )
      .bind(torno, enDias(hoy, -40)),
    db
      .prepare(
        `INSERT INTO planes (activo_id, titulo, especialidad, frecuencia_tipo, frecuencia_valor, ultima_fecha)
         VALUES (?, 'Revisión del grupo hidráulico de la prensa', 'neumatica_hidraulica', 'meses', 6, ?)`,
      )
      .bind(prensa, enDias(hoy, -150)),
  ]);

  // ── Almacenes (propio y en consigna) y catálogo de artículos ──
  const almNorte = (await db.prepare("SELECT id FROM almacenes WHERE codigo = 'GEN'").first<{ id: number }>())!.id;
  const consigna = await uno(
    "INSERT INTO almacenes (codigo, nombre, tipo, propietario_id, organizacion_id) VALUES ('DEMO-CONS', 'Consigna de rodamientos', 'consigna', ?, ?)",
    prov.rodamientos,
    org.norte,
  );
  const almSur = await uno(
    "INSERT INTO almacenes (codigo, nombre, organizacion_id) VALUES ('DEMO-SUR', 'Almacén Planta Sur', ?)",
    org.sur,
  );
  const art = await varios(
    ARTICULOS_DEMO,
    `INSERT INTO repuestos (codigo, descripcion, familia, clase, precio, stock_minimo, stock_critico, punto_pedido,
         critico, proveedor_id, proxima_calibracion) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    (a) => [
      a.codigo,
      a.descripcion,
      a.familia,
      a.clase,
      a.precio,
      a.minimo,
      a.critico,
      a.punto,
      a.critico > 0 ? 1 : 0,
      a.clave === 'rod' ? prov.rodamientos : null,
      'calibracion' in a ? enDias(hoy, a.calibracion) : null,
    ],
  );
  const entrada = (almacen: number, repuesto: number, cantidad: number, precio: number) =>
    sentenciasMovimiento(db, {
      repuesto_id: repuesto,
      almacen_id: almacen,
      tipo: 'entrada',
      cantidad,
      precio,
      usuario_id: adminId,
      comentario: 'Inventario inicial',
    });
  await db.batch([
    ...entrada(almNorte, art.rod, 3, 6.4),
    ...entrada(consigna, art.rod, 20, 6.4),
    ...entrada(almNorte, art.correa, 1, 11.2),
    ...entrada(almNorte, art.aceite, 120, 3.1),
    ...entrada(almNorte, art.llave, 2, 145),
    ...entrada(almNorte, art.micro, 3, 89),
    ...entrada(almNorte, art.multi, 2, 120),
    ...entrada(almSur, art.aceite, 25, 3.1),
    ...entrada(almSur, art.rod, 6, 6.4),
  ]);

  // ── Órdenes: internas, externas y mixtas ──
  const correctiva = await crearOrden(db, {
    activo_id: torno,
    tipo: 'correctiva',
    modalidad: 'inmediato',
    prioridad: 1,
    estado: 'asignada',
    titulo: 'Ruido y vibración en el cabezal',
    descripcion: 'El cabezal hace ruido a altas revoluciones.',
    especialidad: 'mecanica',
    solicitante_id: persona.pablo,
    asignado_id: persona.sara,
    maquina_parada: true,
    fecha_programada: hoy,
    horas_estimadas: 4,
  });
  await db
    .prepare('INSERT INTO orden_reservas (orden_id, repuesto_id, cantidad, reservado_por) VALUES (?, ?, 2, ?)')
    .bind(correctiva, art.rod, persona.lucia)
    .run();
  await crearOrden(db, {
    activo_id: compresor,
    tipo: 'preventiva',
    modalidad: 'sistematico',
    prioridad: 3,
    estado: 'pendiente',
    titulo: 'Revisión del compresor: filtros, aceite y purgas',
    especialidad: 'mecanica',
    solicitante_id: persona.lucia,
    fecha_programada: enDias(hoy, -6),
    horas_estimadas: 2,
  });
  const externa = await crearOrden(db, {
    activo_id: trafo,
    tipo: 'preventiva',
    modalidad: 'sistematico',
    prioridad: 2,
    estado: 'pendiente',
    titulo: 'Inspección periódica del centro de transformación',
    especialidad: 'electrica',
    solicitante_id: persona.lucia,
    fecha_programada: enDias(hoy, 12),
  });
  const mixta = await crearOrden(db, {
    activo_id: carretilla,
    tipo: 'correctiva',
    modalidad: 'diferido',
    prioridad: 3,
    estado: 'asignada',
    titulo: 'Fuga en el cilindro de elevación',
    especialidad: 'neumatica_hidraulica',
    solicitante_id: persona.pablo,
    asignado_id: persona.sara,
    fecha_programada: enDias(hoy, 3),
    horas_estimadas: 3,
  });
  await crearOrden(db, {
    activo_id: prensa,
    tipo: 'correctiva',
    modalidad: 'diferido',
    prioridad: 2,
    estado: 'asignada',
    titulo: 'Pérdida de presión en el grupo hidráulico',
    especialidad: 'neumatica_hidraulica',
    solicitante_id: persona.javier,
    asignado_id: persona.nuria,
    horas_estimadas: 5,
  });
  await db.batch([
    db
      .prepare(
        `UPDATE ordenes SET ejecucion = 'externa', proveedor_id = ?, motivo_externalizacion = 'REGLAMENTO',
           presupuesto_externo = 1200 WHERE id = ?`,
      )
      .bind(prov.electrica, externa),
    db
      .prepare(
        `UPDATE ordenes SET ejecucion = 'mixta', proveedor_id = ?, motivo_externalizacion = 'ESPECIALISTA',
           presupuesto_externo = 380 WHERE id = ?`,
      )
      .bind(prov.hidraulica, mixta),
  ]);

  // ── Buzón de sugerencias ──
  const mejora = await crearOrden(db, {
    activo_id: fresa,
    tipo: 'mejora',
    modalidad: '',
    prioridad: 3,
    estado: 'pendiente',
    titulo: 'Bandeja para recoger la taladrina de la fresadora',
    solicitante_id: persona.lucia,
    comentario: 'Sale de una sugerencia',
  });
  await db.batch([
    db
      .prepare(
        `INSERT INTO sugerencias (organizacion_id, usuario_id, activo_id, categoria, texto, anonima)
         VALUES (?, NULL, ?, 'seguridad', 'El paso junto a la carretilla no está señalizado y se cruza a pie.', 1)`,
      )
      .bind(org.norte, carretilla),
    db
      .prepare(
        `INSERT INTO sugerencias (organizacion_id, usuario_id, activo_id, categoria, texto)
         VALUES (?, ?, ?, 'mejora', 'Tener a pie de máquina un juego de llaves para cambiar las herramientas.')`,
      )
      .bind(org.norte, persona.pablo, torno),
    db
      .prepare(
        `INSERT INTO sugerencias (organizacion_id, usuario_id, activo_id, categoria, texto, estado, respuesta,
           respondida_por, respondida, orden_id)
         VALUES (?, ?, ?, 'medio_ambiente', 'La taladrina gotea al suelo al sacar las piezas de la fresadora.',
           'aceptada', 'Buena idea: se pone una bandeja.', ?, ?, ?)`,
      )
      .bind(org.norte, persona.pablo, fresa, persona.lucia, `${hoy} 08:00:00`, mejora),
  ]);

  // ── Soporte pendiente de autorizar y entorno de pruebas de la Planta Norte ──
  await db
    .prepare(
      "INSERT INTO accesos_soporte (organizacion_id, usuario_id, motivo, horas) VALUES (?, ?, 'Revisar la configuración de avisos', 4)",
    )
    .bind(org.norte, persona.soporte)
    .run();
  const prueba = await uno(
    `INSERT INTO organizaciones (codigo, nombre, nivel, padre_id, estado, entorno, origen_id)
     VALUES ('PLANTA-NORTE-P', 'Planta Norte (pruebas)', 'PLANTA', 1, 'prueba', 'prueba', ?)`,
    org.norte,
  );
  await copiarAPrueba(
    db,
    { id: org.norte, entorno: 'produccion', origen_id: null },
    { id: prueba, entorno: 'prueba', origen_id: org.norte },
  );
  await db.batch([
    sentenciaAuditoria(db, {
      organizacion_id: 1,
      usuario_id: adminId,
      accion: 'demo.carga',
      detalle: 'Datos de demostración',
    }),
    sentenciaAuditoria(db, {
      organizacion_id: org.norte,
      usuario_id: adminId,
      accion: 'entorno_prueba.copia',
      detalle: `A la organización ${prueba}`,
    }),
  ]);
  return org.norte;
}
