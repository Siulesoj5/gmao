import { beforeAll, describe, expect, it } from 'vitest';
import { TRANSICIONES } from '../../apps/server/src/features/ordenes/domain/estados.ts';
import {
  estadoPunto,
  ordenNecesaria,
  tendencia,
  type Lectura,
  type PuntoCondicion,
} from '../../apps/server/src/features/preventivo/domain/condicion.ts';
import {
  errorRegistro,
  oee,
  sumar,
  type RegistroProduccion,
} from '../../apps/server/src/features/produccion/domain/oee.ts';
import { generarAlmacen } from '../../scripts/datos-sinteticos/almacen.mjs';
import { generarApartados, minimosCuadrados, pdf } from '../../scripts/datos-sinteticos/apartados.mjs';
import { generar } from '../../scripts/datos-sinteticos/generar.mjs';

const HOY = '2026-12-22';

describe('recta de tendencia del generador', () => {
  it('valor a mano: 1, 2 y 4 en los días 0, 1 y 2 dan pendiente 1,5 y ordenada 5/6, igual que en la aplicación', () => {
    // xm = 1, ym = 7/3; b = ((-1)(-4/3) + 0 + (1)(5/3)) / 2 = 3/2; a = 7/3 - 3/2 = 5/6
    const lecturas = [
      { fecha: '2026-01-01', valor: 1 },
      { fecha: '2026-01-02', valor: 2 },
      { fecha: '2026-01-03', valor: 4 },
    ];
    const r = minimosCuadrados(lecturas);
    expect(r.b).toBeCloseTo(1.5, 10);
    expect(r.a).toBeCloseTo(5 / 6, 10);
    expect(tendencia(lecturas)?.b).toBeCloseTo(r.b, 10);
  });
});

describe('documento PDF del generador', () => {
  it('la tabla de referencias apunta al principio de cada objeto', () => {
    const doc = pdf('Título (ñ)', ['una línea', 'x '.repeat(80)]).toString('latin1');
    const sitios = [...doc.matchAll(/^(\d{10}) 00000 n /gm)].map((m) => Number(m[1]));
    expect(sitios).toHaveLength(6);
    sitios.forEach((s, i) => expect(doc.slice(s, s + 7)).toBe(`${i + 1} 0 obj`));
  });
});

describe('apartados generados', () => {
  let db: ReturnType<typeof generar>['db'];
  let salida: ReturnType<typeof generarApartados>;
  let antes: Record<string, unknown[]>;
  const filas = <T>(sql: string) => db.prepare(sql).all() as T[];
  const tablas = () =>
    filas<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").map(
      (t) => t.name,
    );
  const volcado = () => Object.fromEntries(tablas().map((t) => [t, filas(`SELECT * FROM ${t}`)]));

  beforeAll(() => {
    ({ db } = generar({ contrasena: 'Prueba.Local-2026' }));
    generarAlmacen(db);
    antes = volcado();
    salida = generarApartados(db, { hoy: HOY });
  }, 60_000);

  it('solo quedan vacías las tablas que tienen que estarlo', () => {
    const vacias = tablas().filter((t) => !filas(`SELECT 1 FROM ${t} LIMIT 1`).length);
    // Los ajustes son del dueño, la auditoría no se inventa y las sesiones salen de entrar en la aplicación.
    // Lo demás llegó después que este generador y todavía no lo rellena.
    const previstas = [
      ...['ajustes', 'auditoria', 'sesiones', 'intentos_fallidos'],
      ...['invitaciones', 'credenciales_tecnicas', 'delegaciones'],
      ...['repuesto_proveedores', 'repuesto_equivalentes', 'repuesto_fusiones', 'precios_de_compra'],
      ...['repuesto_importancias', 'repuesto_codigos'],
      ...['material_protegido', 'autorizaciones_protegido'],
      ...['permisos_material', 'cambios_de_dueno', 'liquidaciones_consigna', 'liquidacion_lineas'],
      ...['modelos_maquina', 'modelo_repuestos', 'modelo_planes', 'componentes', 'datos_rodamiento', 'datos_husillo'],
      ...['configuracion_versiones', 'configuracion_cambios', 'plantillas_configuracion'],
      // Cada persona se pone el suyo al entrar.
      ...['segundo_factor', 'codigos_recuperacion'],
      // Solo se usan en una emergencia.
      ...['personas_emergencia', 'accesos_emergencia'],
      // Salen de cambiar las máquinas en la aplicación.
      ...['activo_eventos', 'activo_alias', 'criticidad_metodos', 'criticidad_evaluaciones'],
      // Los escribe cada organización.
      ...[
        'plantillas_tecnicas',
        'activo_atributos',
        'inventarios',
        'inventario_lineas',
        'orden_mensajes',
        'orden_vinculos',
        'orden_esperas',
        'recuentos',
        'almacen_inventarios',
        'almacen_jornadas',
        'almacen_inventario_lineas',
        'plan_cambios',
        'plan_versiones',
        'coberturas',
        'cargos',
        'indicador_objetivos',
        'indicador_cierres',
        'indicador_alertas',
        ...['indicadores_propios', 'indicador_formulas'],
        'datos_revisados',
        'informe_plantillas',
        'informe_destinatarios',
        'informes',
        'informe_comentarios',
        'instrumentos',
        'instrumento_actuaciones',
        'instrumento_resultados',
        'adjunto_firmas',
        'proyecto_requisitos',
        'proyecto_entregas',
        'turnos',
        'turno_personas',
        'turno_cambios',
        'guardias',
        'guardia_llamadas',
        'jornada_reglas',
        'orden_rechazos',
        'orden_fechas',
        'orden_frenos',
        'semanas_acordadas',
        'semana_ordenes',
        'paradas',
        'parada_activos',
        'parada_trabajos',
        'parada_dependencias',
        'parada_bases',
        'parada_base_trabajos',
        'orden_sintomas',
        'orden_maquinas',
        'orden_avisos',
        'orden_comprobaciones',
        'usuario_habilitaciones',
        'normas',
        'norma_versiones',
        'norma_comprobaciones',
        'norma_alcances',
        'competencias',
        'competencia_evaluaciones',
        'perfiles',
        'perfil_personas',
        'competencia_requisitos',
        'formaciones',
        'formacion_personas',
        'formacion_competencias',
        'material_entregas',
        'material_sucesos',
        'material_recuentos',
        'aviso_borradores',
        'activo_borradores',
        'activo_fichas',
        'activo_programas',
        'activo_programa_versiones',
        'activo_condiciones',
        'abc_calculos',
        'abc_lineas',
        'almacen_ciclos',
        'activo_listas',
        'maquina_comparaciones',
        'previsiones',
        'prevision_lineas',
        'prevision_escenarios',
        'sobrantes',
        'presupuesto_aprobaciones',
        'presupuesto_cambios',
        'presupuesto_imprevistos',
        'orden_tarea_casillas',
        'presupuesto_liberaciones',
        'presupuesto_arrastres',
        'presupuesto_meses',
        'gasto_excesos',
        'orden_facturas',
        'orden_inversiones',
        'clases_hora',
        'tarifas_persona',
        'parada_tarifas',
        'parada_recuperadas',
        'unidades_obra',
        'trabajo_presupuestos',
        'trabajo_presupuesto_versiones',
        'trabajo_presupuesto_lineas',
        'unidad_obra_versiones',
        'unidad_obra_recursos',
        'coste_cierres',
        'visitas_proveedor',
        'papeles_tipos',
        'orden_materiales_proveedor',
        'proveedor_alcance',
        'proveedor_fusiones',
        'no_conformidad_equipo',
        'no_conformidad_ocho',
        'no_conformidad_ordenes',
        'familia_caracteristicas',
        'repuesto_caracteristicas',
        'repuesto_guardado',
        'repuesto_equivalente_maquinas',
        'proveedor_distintos',
        'proveedor_personas',
        'proveedor_papeles',
        'visita_personas',
        'visita_cambios',
        'orden_criterios',
        'orden_recepciones',
        'orden_sellos',
        'orden_adendas',
        'orden_condiciones',
        'plan_cubre',
        'plan_cumplidos',
        'activo_salidas',
        'correcciones',
        'contadores',
        'contador_lecturas',
        'punto_limites',
        'orden_repartos',
        'orden_reparto_partes',
        'indicador_favoritos',
        'plan_contadores',
        'diagnosticos',
        'diagnostico_medidas',
        'notificacion_silencios',
        'plan_borradores',
        'plan_borrador_ordenes',
        'orden_etiquetas',
        'busquedas_guardadas',
        'material_recuento_lineas',
        'dotaciones',
        'dotacion_lineas',
        'dotacion_personas',
        'maletines',
        'maletin_lineas',
        'maletin_contenido',
        'maletin_revisiones',
        'instrumento_impactos',
        'msa_estudios',
        'msa_medidas',
        'no_conformidades',
        'calidad_listas',
        'control_planes',
        'control_plan_versiones',
        'controles',
        'control_medidas',
        'estudios_proceso',
        'estudio_puntos',
        'estudio_limites',
        'valoracion_modelos',
        'valoraciones',
        'externalizacion_revisiones',
        'excelencia_modelos',
        'autoevaluaciones',
        'autoevaluacion_notas',
        'reconocimientos',
        'sgc_objetivos',
        'sgc_revisiones',
        'sgc_alcances',
        'sgc_procesos',
        'sgc_proceso_enlaces',
        'sgc_proceso_documentos',
        'sgc_requisitos',
        'sgc_riesgos',
        'sgc_riesgo_valoraciones',
        'amfe_escalas',
        'amfes',
        'amfe_filas',
        'amfe_valoraciones',
        'proyectos_mejora',
        'proyecto_medidas',
        'proyecto_pasos',
        'calidad_auditorias',
        'calidad_auditoria_equipo',
        'calidad_auditoria_puntos',
        'calidad_auditoria_cambios',
        'no_conformidad_cambios',
        'no_conformidad_alcance',
        'no_conformidad_peticiones',
        'no_conformidad_reclamaciones',
        ...['calidad_tipos', 'calidad_tipo_versiones', 'calidad_areas', 'numeraciones', 'numeracion_series'],
        'codigos_automaticos',
        ...['calidad_campos', 'no_conformidad_datos'],
        'activo_enlaces',
        'activo_externos',
        'ubicacion_tipos',
        'ofertas',
        'orden_tiempos_proveedor',
        'reclamaciones',
        'cobertura_activos',
        'cobertura_cambios',
        'revisiones_entrada',
        'lotes',
        'solicitudes_compra',
        'solicitud_compra_lineas',
        'solicitud_compra_pasos',
        'reparaciones_material',
        'reparacion_material_pasos',
        'ofertas_material',
        'oferta_material_lineas',
        'oferta_material_elecciones',
        'recuento_lineas',
        'orden_plazos',
        'orden_prioridades',
        'orden_turnos',
        'politicas_atencion',
        'calendarios',
        'actividades',
        'ausencias',
        'politica_plazos',
        'orden_documentos',
      ],
      ...['documento_modelos', 'documento_exclusiones'],
      ...['documentos', 'documento_ambitos', 'documento_revisiones', 'documento_eventos'],
      ...['documento_lecturas', 'documento_copias', 'documento_vistos', 'documento_exigencias'],
      ...['documento_codigos', 'documento_campos', 'documento_datos'],
      // Sale de las tareas de cada hora.
      'tareas_ejecuciones',
      // Dura un día y sale de usar la aplicación.
      'claves_peticion',
      ...['derechos_uso', 'cuotas', 'consumo_mediciones', 'consumo_ajustes'],
      ...['maestro_fichas', 'maestro_codigos_externos', 'maestro_traducciones', 'maestro_sinonimos'],
      ...['marcas', 'marca_nombres', 'marca_proveedores'],
      ...['repartos_comunes', 'reparto_comun_partes'],
      ...['roles_propios', 'rol_propio_permisos', 'restricciones_campo', 'maestro_renombres'],
      // Solo existe mientras se cierra una organización.
      'cierres',
      // Salen de activar conectores y de lo que mandan.
      ...['integraciones', 'integracion_eventos'],
      ...['importaciones', 'importacion_altas', 'correspondencias_importacion'],
      'transferencias',
      ...['politicas_retencion', 'bloqueos_retencion'],
      // Lo informa el programa de copias.
      'copias_registro',
      // Las rellena quien gestiona el plan de continuidad.
      ...['servicios_criticos', 'simulaciones_recuperacion'],
      // Los abre quien pide ayuda al soporte.
      ...['expedientes', 'expediente_entradas'],
      // Las llenan el uso real y las alertas.
      ...['metricas_peticiones', 'umbrales_observabilidad', 'alertas_observabilidad'],
      // Las llenan quien administra la instalación y la tarea que mira la versión en marcha.
      ...['ventanas_actualizacion', 'actualizaciones', 'versiones_instaladas'],
      // La personaliza quien administra cada organización.
      'personalizacion_interfaz',
      ...['orden_propuestas', 'orden_urgencias', 'posiciones', 'posicion_ocupaciones', 'plan_sustituciones'],
      ...['panel_plantillas', 'panel_plantilla_versiones', 'panel_vistas', 'pantallas'],
    ];
    expect(vacias.filter((t) => !previstas.includes(t))).toEqual([]);
  });

  it('las claves ajenas existen y ninguna cuenta nueva puede entrar', () => {
    expect(filas('PRAGMA foreign_key_check')).toEqual([]);
    expect(filas("SELECT 1 FROM usuarios WHERE rol = 'soporte' AND password_hash != printf('%064d', 0)")).toEqual([]);
  });

  it('cada historial sigue las transiciones de la aplicación y acaba en el estado de la orden', () => {
    const ordenes = new Map(
      filas<{ id: number; estado: string }>('SELECT id, estado FROM ordenes').map((o) => [o.id, o.estado]),
    );
    const pasos = filas<{ orden_id: number; de: string | null; a: string; creado: string }>(
      'SELECT * FROM ordenes_historial ORDER BY orden_id, id',
    );
    const validas = new Set(Object.values(TRANSICIONES).flatMap((t) => t.desde.map((d) => `${d}>${t.a}`)));
    const ultimo = new Map<number, (typeof pasos)[number]>();
    for (const p of pasos) {
      const previo = ultimo.get(p.orden_id);
      expect(p.de, `orden ${p.orden_id}`).toBe(previo?.a ?? null);
      // Los apuntes del gasto externo no cambian el estado.
      if (previo && p.de !== p.a) expect(validas, `orden ${p.orden_id}`).toContain(`${p.de}>${p.a}`);
      if (previo) expect(p.creado >= previo.creado, `orden ${p.orden_id}`).toBe(true);
      ultimo.set(p.orden_id, p);
    }
    for (const [id, estado] of ordenes) expect(ultimo.get(id)?.a, `orden ${id}`).toBe(estado);
  });

  it('las horas de los partes suman las de la orden', () => {
    const malas = filas(`SELECT o.id FROM ordenes o JOIN orden_partes p ON p.orden_id = o.id
      WHERE o.horas_trabajo IS NOT NULL GROUP BY o.id HAVING ABS(o.horas_trabajo - SUM(p.horas)) > 0.001`);
    expect(malas).toEqual([]);
  });

  it('en las órdenes terminadas, cada medida del checklist está dentro de sus límites o marcada como mal', () => {
    const malas = filas(`SELECT t.id FROM orden_tareas t JOIN ordenes o ON o.id = t.orden_id
      WHERE (o.estado IN ('terminada', 'cerrada') AND t.resultado = '')
         OR (t.resultado = 'ok' AND (t.valor < t.minimo OR t.valor > t.maximo))`);
    expect(malas).toEqual([]);
  });

  it('las horas de uso siguen siendo la suma de los registros y las existencias, la de los movimientos', () => {
    expect(
      filas(`SELECT a.codigo FROM activos a WHERE ABS(a.horas_uso -
        COALESCE((SELECT SUM(horas) FROM usos WHERE activo_id = a.id), 0)) > 0.01`),
    ).toEqual([]);
    expect(
      filas(`SELECT e.repuesto_id FROM existencias e WHERE ABS(e.cantidad - COALESCE((SELECT SUM(m.cantidad)
        FROM movimientos m WHERE m.repuesto_id = e.repuesto_id AND m.almacen_id = e.almacen_id), 0)) > 0.001`),
    ).toEqual([]);
  });

  it('la producción es válida y el OEE sale entre el 35 % y el 65 % en cada máquina', () => {
    for (const a of filas<{ id: number; ciclo_ideal_s: number }>(
      'SELECT id, ciclo_ideal_s FROM activos WHERE ciclo_ideal_s > 0',
    )) {
      const r = filas<RegistroProduccion>(`SELECT * FROM produccion WHERE activo_id = ${a.id}`);
      expect(r.length).toBeGreaterThan(200);
      for (const x of r) expect(errorRegistro(x)).toBeNull();
      const total = oee(sumar(r), a.ciclo_ideal_s);
      expect(total.rendimiento).toBeLessThan(1);
      expect(total.oee).toBeGreaterThan(0.35);
      expect(total.oee).toBeLessThan(0.65);
    }
  });

  it('solo pide orden el punto que ya la tiene abierta, así que la tarea de cada hora no crea ninguna más', () => {
    const puntos = filas<PuntoCondicion & { id: number }>('SELECT * FROM puntos_medida');
    expect(puntos.length).toBeGreaterThan(10);
    for (const p of puntos) {
      const lecturas = filas<Lectura>(`SELECT l.fecha, l.valor FROM lecturas l WHERE l.punto_id = ${p.id}
        AND l.fecha > COALESCE((SELECT MAX(substr(fin, 1, 10)) FROM ordenes WHERE punto_id = ${p.id}
          AND estado IN ('terminada', 'cerrada')), '') ORDER BY l.fecha DESC LIMIT 20`);
      const abierta = filas(
        `SELECT 1 FROM ordenes WHERE punto_id = ${p.id} AND estado NOT IN ('cerrada', 'cancelada', 'terminada')`,
      );
      const pide = ordenNecesaria(p, estadoPunto(p, lecturas, HOY), HOY);
      expect(pide !== null, `punto ${p.id}`).toBe(abierta.length > 0);
    }
  });

  it('nada pasa después de hoy, salvo lo programado', () => {
    for (const [tabla, columna] of [
      ['ordenes', 'creada'],
      ['ordenes_historial', 'creado'],
      ['usos', 'creado'],
      ['lecturas', 'creado'],
      ['produccion', 'creado'],
      ['notificaciones', 'creada'],
      ['sugerencias', 'creado'],
    ])
      expect(filas(`SELECT ${columna} FROM ${tabla} WHERE ${columna} > '${HOY} 23:59:59'`), tabla).toEqual([]);
  });

  it('los proveedores nuevos no llevan teléfono ni NIF, y los correos son de dominios reservados', () => {
    expect(filas("SELECT codigo FROM proveedores WHERE nif != '' OR telefono != ''")).toEqual([]);
    expect(filas("SELECT email FROM proveedores WHERE email != '' AND email NOT LIKE '%.example'")).toEqual([]);
    expect(filas("SELECT email FROM usuarios WHERE email NOT LIKE '%.example'")).toEqual([]);
  });

  it('quitar-apartados.sql lo deja todo como estaba', () => {
    db.exec(salida.quitar);
    const despues = volcado();
    for (const t of Object.keys(antes)) expect(despues[t], t).toEqual(antes[t]);
    db.exec(salida.sql);
    expect(filas('PRAGMA foreign_key_check')).toEqual([]);
  });
});
