-- Lo que pide un jefe de planta: planificar la semana, gamas con checklist, seguridad antes de empezar, varias
-- personas por orden, presupuesto, avisos, adjuntos, inspecciones obligatorias, rondas de medida, análisis de causa
-- raíz, producción para el OEE e importar desde Excel.

-- ── Órdenes ────────────────────────────────────────────────────────────────────────────────────────────────────
-- maquina_parada: quien avisa dice que la máquina no puede trabajar. La máquina pasa a «parada» hasta que se
--   terminan (o se cancelan) todas sus órdenes con la máquina parada.
-- fecha_programada / horas_estimadas: el plan semanal (qué día se hace y cuánto trabajo lleva).
-- gama_id: la gama de la que salen sus tareas y repuestos previstos.
-- permiso: trabajo que pide permiso de trabajo ('' | caliente | altura | confinado | electrico); lo autoriza quien
--   planifica antes de empezar (permiso_autorizado_por / permiso_autorizado).
-- seguridad_confirmada_por / seguridad_confirmada: quien empieza confirma la consignación y los EPI de la máquina.
-- resultado_inspeccion: en las inspecciones obligatorias, favorable | condicionada | desfavorable.
ALTER TABLE ordenes ADD COLUMN maquina_parada INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ordenes ADD COLUMN fecha_programada TEXT;
ALTER TABLE ordenes ADD COLUMN horas_estimadas REAL;
ALTER TABLE ordenes ADD COLUMN gama_id INTEGER;
ALTER TABLE ordenes ADD COLUMN permiso TEXT NOT NULL DEFAULT '';
ALTER TABLE ordenes ADD COLUMN permiso_autorizado_por INTEGER REFERENCES usuarios(id);
ALTER TABLE ordenes ADD COLUMN permiso_autorizado TEXT;
ALTER TABLE ordenes ADD COLUMN seguridad_confirmada_por INTEGER REFERENCES usuarios(id);
ALTER TABLE ordenes ADD COLUMN seguridad_confirmada TEXT;
ALTER TABLE ordenes ADD COLUMN resultado_inspeccion TEXT NOT NULL DEFAULT '';
CREATE INDEX ordenes_programada ON ordenes (fecha_programada);

-- Horas de trabajo de cada persona en una orden (varias personas por orden). Si una orden tiene partes, sus horas
-- de trabajo son la suma; si no, las que se escriben al cerrar.
CREATE TABLE orden_partes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    orden_id INTEGER NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
    fecha TEXT NOT NULL,
    horas REAL NOT NULL,
    comentario TEXT NOT NULL DEFAULT '',
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX orden_partes_orden ON orden_partes (orden_id);
-- Quien ayuda en la orden además de la persona asignada: la ve, apunta sus horas y saca repuestos.
CREATE TABLE orden_ayudantes (
    orden_id INTEGER NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
    PRIMARY KEY (orden_id, usuario_id)
);

-- ── Personas: capacidad para el plan semanal ───────────────────────────────────────────────────────────────────
ALTER TABLE usuarios ADD COLUMN horas_semana REAL NOT NULL DEFAULT 40;

-- Ventanas de parada de producción: cuándo se puede parar una máquina (o toda la planta, si activo_id es NULL) para
-- hacer el preventivo sin quitar horas a producción.
CREATE TABLE ventanas_parada (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    activo_id INTEGER REFERENCES activos(id) ON DELETE CASCADE,
    desde TEXT NOT NULL,
    hasta TEXT NOT NULL,
    motivo TEXT NOT NULL DEFAULT '',
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ── Gamas de mantenimiento (procedimientos con checklist) ─────────────────────────────────────────────────────
CREATE TABLE gamas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo TEXT NOT NULL UNIQUE COLLATE NOCASE,
    nombre TEXT NOT NULL,
    descripcion TEXT NOT NULL DEFAULT '',
    horas_estimadas REAL,
    especialidad TEXT NOT NULL DEFAULT '',
    activo INTEGER NOT NULL DEFAULT 1,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
-- tipo: 'check' (se marca bien / mal / no aplica) o 'medida' (se escribe un valor, con límites si los hay).
CREATE TABLE gama_tareas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    gama_id INTEGER NOT NULL REFERENCES gamas(id) ON DELETE CASCADE,
    posicion INTEGER NOT NULL,
    texto TEXT NOT NULL,
    tipo TEXT NOT NULL DEFAULT 'check',
    unidad TEXT NOT NULL DEFAULT '',
    minimo REAL,
    maximo REAL
);
CREATE TABLE gama_repuestos (
    gama_id INTEGER NOT NULL REFERENCES gamas(id) ON DELETE CASCADE,
    repuesto_id INTEGER NOT NULL REFERENCES repuestos(id),
    cantidad REAL NOT NULL,
    PRIMARY KEY (gama_id, repuesto_id)
);
ALTER TABLE planes ADD COLUMN gama_id INTEGER REFERENCES gamas(id);

-- Las tareas de cada orden, copiadas de su gama al crearla (si la gama cambia luego, la orden guarda lo que se hizo).
-- resultado: '' (sin hacer) | ok | mal | na.
CREATE TABLE orden_tareas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    orden_id INTEGER NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
    posicion INTEGER NOT NULL,
    texto TEXT NOT NULL,
    tipo TEXT NOT NULL DEFAULT 'check',
    unidad TEXT NOT NULL DEFAULT '',
    minimo REAL,
    maximo REAL,
    resultado TEXT NOT NULL DEFAULT '',
    valor REAL,
    comentario TEXT NOT NULL DEFAULT '',
    usuario_id INTEGER REFERENCES usuarios(id),
    hecho TEXT
);
CREATE INDEX orden_tareas_orden ON orden_tareas (orden_id);
-- Repuestos reservados para una orden (los previstos en su gama). Lo reservado y aún no sacado no está disponible.
CREATE TABLE orden_reservas (
    orden_id INTEGER NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
    repuesto_id INTEGER NOT NULL REFERENCES repuestos(id),
    cantidad REAL NOT NULL,
    PRIMARY KEY (orden_id, repuesto_id)
);

-- ── Seguridad en las máquinas ──────────────────────────────────────────────────────────────────────────────────
-- Riesgos (tabla maestra) de cada máquina, cómo se consigna (dejarla sin energía y bloqueada) y qué EPI hacen falta.
CREATE TABLE riesgos (
    codigo TEXT PRIMARY KEY,
    nombre TEXT NOT NULL,
    activo INTEGER NOT NULL DEFAULT 1
);
INSERT INTO riesgos (codigo, nombre) VALUES
    ('ELE', 'Contacto eléctrico'),
    ('ATR', 'Atrapamiento por elementos móviles'),
    ('COR', 'Cortes y proyección de virutas'),
    ('NEU', 'Energía neumática residual'),
    ('HID', 'Energía hidráulica residual'),
    ('TER', 'Superficies calientes'),
    ('QUI', 'Productos químicos (taladrina, aceites)'),
    ('RUI', 'Ruido'),
    ('ALT', 'Trabajo en altura'),
    ('CAR', 'Caída de cargas suspendidas');
CREATE TABLE activo_riesgos (
    activo_id INTEGER NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    riesgo TEXT NOT NULL REFERENCES riesgos(codigo),
    PRIMARY KEY (activo_id, riesgo)
);
ALTER TABLE activos ADD COLUMN consignacion TEXT NOT NULL DEFAULT '';
ALTER TABLE activos ADD COLUMN epis TEXT NOT NULL DEFAULT '';
-- Tiempo de ciclo ideal de una pieza en esta máquina, en segundos (para el rendimiento del OEE).
ALTER TABLE activos ADD COLUMN ciclo_ideal_s REAL;

-- ── Presupuesto de mantenimiento ──────────────────────────────────────────────────────────────────────────────
-- Importe anual, por máquina o de toda la planta (activo_id NULL). Se reparte a partes iguales por meses.
CREATE TABLE presupuestos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    anio INTEGER NOT NULL,
    activo_id INTEGER REFERENCES activos(id) ON DELETE CASCADE,
    importe REAL NOT NULL,
    notas TEXT NOT NULL DEFAULT ''
);
CREATE UNIQUE INDEX presupuestos_unico ON presupuestos (anio, COALESCE(activo_id, 0));

-- ── Avisos a las personas (notificaciones) ────────────────────────────────────────────────────────────────────
CREATE TABLE notificaciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    tipo TEXT NOT NULL,
    texto TEXT NOT NULL,
    enlace TEXT NOT NULL DEFAULT '',
    -- Para no repetir el mismo aviso (por ejemplo, el mismo pedido retrasado) cada vez que se comprueba.
    clave TEXT NOT NULL DEFAULT '',
    creada TEXT NOT NULL DEFAULT (datetime('now')),
    leida TEXT
);
CREATE INDEX notificaciones_usuario ON notificaciones (usuario_id, leida);
CREATE UNIQUE INDEX notificaciones_clave ON notificaciones (usuario_id, clave) WHERE clave <> '';

-- ── Fotos y documentos ────────────────────────────────────────────────────────────────────────────────────────
-- Se guardan en la propia base de datos (D1), así no hace falta otro servicio. Las fotos se reducen en el móvil
-- antes de subirlas; el límite por archivo está en el servidor.
CREATE TABLE adjuntos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entidad TEXT NOT NULL,
    entidad_id INTEGER NOT NULL,
    nombre TEXT NOT NULL,
    tipo TEXT NOT NULL,
    tamano INTEGER NOT NULL,
    datos BLOB NOT NULL,
    subido_por INTEGER REFERENCES usuarios(id),
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX adjuntos_entidad ON adjuntos (entidad, entidad_id);

-- ── Inspecciones obligatorias por ley ─────────────────────────────────────────────────────────────────────────
-- Tipos de inspección reglamentaria con su norma y la periodicidad orientativa (meses). Cada planta debe comprobarla
-- con su organismo de control: depende de la instalación (potencia, presión, uso).
CREATE TABLE tipos_inspeccion (
    codigo TEXT PRIMARY KEY,
    nombre TEXT NOT NULL,
    normativa TEXT NOT NULL DEFAULT '',
    meses INTEGER,
    activo INTEGER NOT NULL DEFAULT 1
);
INSERT INTO tipos_inspeccion (codigo, nombre, normativa, meses) VALUES
    ('BT', 'Instalación eléctrica de baja tensión: inspección periódica', 'RD 842/2002 (REBT), ITC-BT-05', 60),
    ('PCI-T', 'Protección contra incendios: mantenimiento trimestral', 'RD 513/2017, anexo II, tabla I', 3),
    ('PCI-A', 'Protección contra incendios: mantenimiento anual', 'RD 513/2017, anexo II, tabla I', 12),
    ('PCI-OC', 'Protección contra incendios: inspección por organismo de control', 'RD 513/2017, artículo 22', 120),
    ('EXT', 'Extintores: retimbrado', 'RD 513/2017 y RD 809/2021', 60),
    ('AP', 'Equipos a presión (calderín, compresor): inspección periódica', 'RD 809/2021 (REP)', NULL),
    ('ET', 'Equipos de trabajo: comprobación periódica', 'RD 1215/1997, artículo 4', NULL),
    ('ELEV', 'Aparatos de elevación (puente grúa, polipasto): revisión', 'RD 1215/1997 e instrucciones del fabricante', NULL);
-- Un plan es «reglamentario» si tiene tipo de inspección; quien la hace suele ser un proveedor (organismo de control).
ALTER TABLE planes ADD COLUMN tipo_inspeccion TEXT REFERENCES tipos_inspeccion(codigo);
ALTER TABLE planes ADD COLUMN proveedor_id INTEGER REFERENCES proveedores(id);

-- ── Rondas de medida ──────────────────────────────────────────────────────────────────────────────────────────
CREATE TABLE rondas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL,
    descripcion TEXT NOT NULL DEFAULT '',
    activo INTEGER NOT NULL DEFAULT 1,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE ronda_puntos (
    ronda_id INTEGER NOT NULL REFERENCES rondas(id) ON DELETE CASCADE,
    punto_id INTEGER NOT NULL REFERENCES puntos_medida(id) ON DELETE CASCADE,
    posicion INTEGER NOT NULL,
    PRIMARY KEY (ronda_id, punto_id)
);

-- ── Análisis de causa raíz y acciones de mejora ───────────────────────────────────────────────────────────────
-- metodo: 5porques | ishikawa. porques: un «porqué» por línea. ishikawa: JSON con las causas por cada «M»
--   (mano de obra, método, máquina, material, medición, medio ambiente).
CREATE TABLE analisis (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    titulo TEXT NOT NULL,
    activo_id INTEGER REFERENCES activos(id),
    elemento_id INTEGER REFERENCES tax_elementos(id),
    metodo TEXT NOT NULL DEFAULT '5porques',
    problema TEXT NOT NULL DEFAULT '',
    porques TEXT NOT NULL DEFAULT '',
    ishikawa TEXT NOT NULL DEFAULT '{}',
    causa_raiz TEXT NOT NULL DEFAULT '',
    estado TEXT NOT NULL DEFAULT 'abierto',
    responsable_id INTEGER REFERENCES usuarios(id),
    creado_por INTEGER REFERENCES usuarios(id),
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    cerrado TEXT
);
CREATE TABLE analisis_ordenes (
    analisis_id INTEGER NOT NULL REFERENCES analisis(id) ON DELETE CASCADE,
    orden_id INTEGER NOT NULL REFERENCES ordenes(id),
    PRIMARY KEY (analisis_id, orden_id)
);
-- estado: pendiente | en_curso | hecha | descartada. eficacia: si la acción ha evitado que se repita.
CREATE TABLE acciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    analisis_id INTEGER REFERENCES analisis(id) ON DELETE CASCADE,
    titulo TEXT NOT NULL,
    descripcion TEXT NOT NULL DEFAULT '',
    responsable_id INTEGER REFERENCES usuarios(id),
    fecha_limite TEXT,
    estado TEXT NOT NULL DEFAULT 'pendiente',
    eficacia TEXT NOT NULL DEFAULT '',
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    hecha TEXT
);

-- ── Producción, para el OEE (ISO 22400-2:2014) ────────────────────────────────────────────────────────────────
-- Por máquina, día y turno: tiempo planificado de trabajo (PBT), paradas (lo que no produjo: averías, ajustes,
-- falta de material), piezas hechas (PQ) y piezas buenas (GQ). El tiempo real de producción es PBT − paradas.
CREATE TABLE produccion (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    activo_id INTEGER NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    fecha TEXT NOT NULL,
    turno TEXT NOT NULL DEFAULT '',
    minutos_planificados REAL NOT NULL,
    minutos_parada REAL NOT NULL DEFAULT 0,
    piezas REAL NOT NULL DEFAULT 0,
    piezas_buenas REAL NOT NULL DEFAULT 0,
    usuario_id INTEGER REFERENCES usuarios(id),
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX produccion_unica ON produccion (activo_id, fecha, turno);
