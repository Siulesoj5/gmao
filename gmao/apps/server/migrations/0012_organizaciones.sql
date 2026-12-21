-- Varias organizaciones en una misma instalación, con sus datos separados; administradores con alcance; módulos,
-- ajustes heredados, acceso de soporte autorizado y auditado y entornos de prueba.
-- Las migraciones nunca se cambian una vez publicadas: se añade otra.
--
-- Las columnas organizacion_id que se añaden a tablas que ya existen no llevan REFERENCES: SQLite no deja añadir una
-- columna con clave ajena y un valor por defecto distinto de NULL. El servidor comprueba que la organización existe.

-- ── Organizaciones ────────────────────────────────────────────────────────────────────────────────────────────

-- Niveles de la jerarquía (tabla maestra): cada instalación usa los que le sirvan (grupo › empresa › centro…).
CREATE TABLE niveles_organizacion (
    codigo TEXT PRIMARY KEY,
    nombre TEXT NOT NULL,
    activo INTEGER NOT NULL DEFAULT 1
);
INSERT INTO niveles_organizacion (codigo, nombre) VALUES
    ('GRUPO', 'Grupo'),
    ('EMPRESA', 'Empresa'),
    ('CENTRO', 'Centro de trabajo'),
    ('PLANTA', 'Planta'),
    ('AREA', 'Área o sección');

-- estado: alta | prueba | activa | suspendida | baja | archivada | eliminada
--   (ver features/organizaciones/domain/estados.ts)
-- entorno: produccion | prueba. Un entorno de prueba es una organización aparte, con origen_id apuntando a la real de
--   la que se copiaron los datos. Se copia de la real a la de prueba, nunca al revés.
CREATE TABLE organizaciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo TEXT NOT NULL UNIQUE COLLATE NOCASE,
    nombre TEXT NOT NULL,
    nivel TEXT NOT NULL DEFAULT 'EMPRESA' REFERENCES niveles_organizacion(codigo),
    padre_id INTEGER REFERENCES organizaciones(id),
    estado TEXT NOT NULL DEFAULT 'alta',
    estado_desde TEXT NOT NULL DEFAULT (datetime('now')),
    entorno TEXT NOT NULL DEFAULT 'produccion',
    origen_id INTEGER REFERENCES organizaciones(id),
    copiado TEXT,
    notas TEXT NOT NULL DEFAULT '',
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Todo lo que ya hay pasa a ser de la organización 1, con el nombre del taller si se había puesto.
INSERT INTO organizaciones (id, codigo, nombre, nivel, estado)
VALUES (1, 'PRINCIPAL', COALESCE((SELECT NULLIF(valor, '') FROM ajustes WHERE clave = 'nombre_taller'),
    'Organización principal'), 'EMPRESA', 'activa');

-- Módulos activados en cada organización. Sin fila, se hereda de la organización de arriba; arriba del todo, activado.
CREATE TABLE organizacion_modulos (
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    modulo TEXT NOT NULL,
    activo INTEGER NOT NULL,
    PRIMARY KEY (organizacion_id, modulo)
);

-- Ajustes de cada organización. Sin fila, se hereda de la de arriba; arriba del todo, el valor por defecto.
CREATE TABLE organizacion_ajustes (
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    clave TEXT NOT NULL,
    valor TEXT NOT NULL,
    PRIMARY KEY (organizacion_id, clave)
);

-- ── Personas: organización, alcance de administración y permisos propios ──────────────────────────────────────

ALTER TABLE usuarios ADD COLUMN organizacion_id INTEGER NOT NULL DEFAULT 1;

-- Administradores con alcance: la persona tiene estos permisos (lista separada por comas) en esta organización y en
-- todas las que cuelgan de ella. El rol «administrador» ya los tiene todos en su propia organización y por debajo.
CREATE TABLE administradores (
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    permisos TEXT NOT NULL,
    PRIMARY KEY (usuario_id, organizacion_id)
);

-- Permisos de una persona además de los de su rol (concedido = 1) o quitados de su rol (concedido = 0). Sirve, por
-- ejemplo, para dar a alguien los permisos económicos sin darle más permisos técnicos.
CREATE TABLE usuario_permisos (
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    permiso TEXT NOT NULL,
    concedido INTEGER NOT NULL,
    PRIMARY KEY (usuario_id, permiso)
);

-- Si una persona tiene filas aquí, solo ve y trabaja con esas máquinas (permisos por activo). Sin filas, con todas
-- las de su organización.
CREATE TABLE usuario_activos (
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    activo_id INTEGER NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    PRIMARY KEY (usuario_id, activo_id)
);

-- ── Soporte y auditoría ───────────────────────────────────────────────────────────────────────────────────────

-- Quien da soporte (rol «soporte») no ve nada de una organización hasta que un administrador de ella le autoriza,
-- por un tiempo. estado: solicitado | autorizado | denegado | revocado. Mientras dura, solo puede mirar, y cada
-- petición queda en la auditoría.
CREATE TABLE accesos_soporte (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    motivo TEXT NOT NULL,
    horas INTEGER NOT NULL DEFAULT 4,
    estado TEXT NOT NULL DEFAULT 'solicitado',
    solicitado TEXT NOT NULL DEFAULT (datetime('now')),
    resuelto_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    resuelto TEXT,
    hasta TEXT
);
CREATE INDEX accesos_soporte_usuario ON accesos_soporte (usuario_id, estado);

-- Lo que hacen los administradores y el soporte: cambios de estado, módulos, permisos, copias, accesos…
CREATE TABLE auditoria (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    accion TEXT NOT NULL,
    detalle TEXT NOT NULL DEFAULT '',
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX auditoria_organizacion ON auditoria (organizacion_id, creado);

-- ── Datos de cada organización ────────────────────────────────────────────────────────────────────────────────
-- Lo operativo es de una organización. Lo que cuelga de una máquina (órdenes, planes, puntos de medida, producción,
-- usos) es de la organización de la máquina. Los catálogos (proveedores, repuestos y herramientas, gamas,
-- codificación de averías y las demás tablas maestras) son comunes a todas.
-- copia_de: al copiar a un entorno de prueba, de qué fila viene (para rehacer las referencias).

ALTER TABLE activos ADD COLUMN organizacion_id INTEGER NOT NULL DEFAULT 1;
ALTER TABLE activos ADD COLUMN copia_de INTEGER;
CREATE INDEX activos_organizacion ON activos (organizacion_id);

ALTER TABLE ubicaciones ADD COLUMN organizacion_id INTEGER NOT NULL DEFAULT 1;
ALTER TABLE ubicaciones ADD COLUMN copia_de INTEGER;
DROP INDEX ubicaciones_nombre;
CREATE UNIQUE INDEX ubicaciones_nombre ON ubicaciones (organizacion_id, COALESCE(padre_id, 0), lower(nombre));

ALTER TABLE almacenes ADD COLUMN organizacion_id INTEGER NOT NULL DEFAULT 1;
ALTER TABLE almacenes ADD COLUMN copia_de INTEGER;
ALTER TABLE pedidos ADD COLUMN organizacion_id INTEGER NOT NULL DEFAULT 1;
ALTER TABLE rondas ADD COLUMN organizacion_id INTEGER NOT NULL DEFAULT 1;
ALTER TABLE analisis ADD COLUMN organizacion_id INTEGER NOT NULL DEFAULT 1;
ALTER TABLE acciones ADD COLUMN organizacion_id INTEGER NOT NULL DEFAULT 1;
ALTER TABLE ventanas_parada ADD COLUMN organizacion_id INTEGER NOT NULL DEFAULT 1;
ALTER TABLE presupuestos ADD COLUMN organizacion_id INTEGER NOT NULL DEFAULT 1;
DROP INDEX presupuestos_unico;
CREATE UNIQUE INDEX presupuestos_unico ON presupuestos (organizacion_id, anio, COALESCE(activo_id, 0));

-- ── Tablas maestras nuevas ────────────────────────────────────────────────────────────────────────────────────

-- Monedas (códigos de la ISO 4217). La de cada organización es un ajuste heredable.
CREATE TABLE monedas (
    codigo TEXT PRIMARY KEY,
    nombre TEXT NOT NULL,
    simbolo TEXT NOT NULL,
    activo INTEGER NOT NULL DEFAULT 1
);
INSERT INTO monedas (codigo, nombre, simbolo) VALUES
    ('EUR', 'Euro', '€'),
    ('USD', 'Dólar estadounidense', '$'),
    ('GBP', 'Libra esterlina', '£'),
    ('CHF', 'Franco suizo', 'CHF'),
    ('MXN', 'Peso mexicano', '$'),
    ('MAD', 'Dírham marroquí', 'DH');

-- Centros de coste a los que se imputa el mantenimiento de cada máquina.
CREATE TABLE centros_coste (
    codigo TEXT PRIMARY KEY,
    nombre TEXT NOT NULL,
    activo INTEGER NOT NULL DEFAULT 1
);
INSERT INTO centros_coste (codigo, nombre) VALUES ('MANT', 'Mantenimiento general');
ALTER TABLE activos ADD COLUMN centro_coste TEXT REFERENCES centros_coste(codigo);

-- Árbol de activos: una máquina puede colgar de otra (línea › máquina › conjunto).
ALTER TABLE activos ADD COLUMN padre_id INTEGER REFERENCES activos(id);

-- Por qué se encarga un trabajo fuera.
CREATE TABLE motivos_externalizacion (
    codigo TEXT PRIMARY KEY,
    nombre TEXT NOT NULL,
    activo INTEGER NOT NULL DEFAULT 1
);
INSERT INTO motivos_externalizacion (codigo, nombre) VALUES
    ('MEDIOS', 'Faltan medios o herramientas propios'),
    ('CAPACIDAD', 'Falta capacidad: el equipo propio no llega'),
    ('ESPECIALISTA', 'Hace falta un especialista o el servicio del fabricante'),
    ('GARANTIA', 'La máquina está en garantía'),
    ('REGLAMENTO', 'Inspección reglamentaria por un organismo autorizado'),
    ('HABILITACION', 'Pide una habilitación que no tiene el personal propio'),
    ('COSTE', 'Sale más barato fuera');

-- Habilitaciones que puede pedir un trabajo (formación o acreditación de la persona).
CREATE TABLE tipos_habilitacion (
    codigo TEXT PRIMARY KEY,
    nombre TEXT NOT NULL,
    normativa TEXT NOT NULL DEFAULT '',
    activo INTEGER NOT NULL DEFAULT 1
);
INSERT INTO tipos_habilitacion (codigo, nombre, normativa) VALUES
    ('ELEC-AUT', 'Trabajador autorizado en riesgo eléctrico', 'RD 614/2001, artículo 2 y anexo I'),
    ('ELEC-CUA', 'Trabajador cualificado en riesgo eléctrico', 'RD 614/2001, artículo 2 y anexo I'),
    ('ALTURA', 'Trabajos temporales en altura', 'RD 2177/2004'),
    ('CARRETILLA', 'Conducción de carretilla elevadora', 'RD 1215/1997, artículo 5'),
    ('FLUORADOS', 'Manipulación de gases fluorados', 'RD 115/2017'),
    ('SOLDADURA', 'Soldador cualificado', 'UNE-EN ISO 9606-1'),
    ('MAQUINA', 'Formación en el manejo de la máquina', 'RD 1215/1997, artículo 5');

-- Lo que tiene cada persona, con su caducidad (NULL: no caduca).
CREATE TABLE usuario_habilitaciones (
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    tipo TEXT NOT NULL REFERENCES tipos_habilitacion(codigo),
    caduca TEXT,
    PRIMARY KEY (usuario_id, tipo)
);

-- Lo que pide cada máquina a quien trabaja en ella.
CREATE TABLE activo_habilitaciones (
    activo_id INTEGER NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    tipo TEXT NOT NULL REFERENCES tipos_habilitacion(codigo),
    PRIMARY KEY (activo_id, tipo)
);

-- Personas habilitadas para una máquina concreta (por ejemplo, tras la formación del fabricante), con caducidad.
-- Si la máquina tiene alguna fila aquí, solo esas personas pueden recibir sus órdenes.
CREATE TABLE habilitaciones_maquina (
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    activo_id INTEGER NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    caduca TEXT,
    PRIMARY KEY (usuario_id, activo_id)
);

-- ── Proveedores: homologación con caducidad ───────────────────────────────────────────────────────────────────
-- homologado_hasta: hasta cuándo vale (NULL: sin caducidad). alcance_homologacion: para qué trabajos está aprobado.
ALTER TABLE proveedores ADD COLUMN homologado_hasta TEXT;
ALTER TABLE proveedores ADD COLUMN alcance_homologacion TEXT NOT NULL DEFAULT '';

-- ── Órdenes internas, externas y mixtas ───────────────────────────────────────────────────────────────────────
-- ejecucion: interna (solo personal propio) | externa (solo un proveedor) | mixta (los dos).
-- presupuesto_externo: lo que ha presupuestado el proveedor. Si hay presupuesto, alguien con el permiso económico
--   (compras.aprobar) tiene que aprobar el gasto antes de empezar.
ALTER TABLE ordenes ADD COLUMN ejecucion TEXT NOT NULL DEFAULT 'interna';
ALTER TABLE ordenes ADD COLUMN motivo_externalizacion TEXT REFERENCES motivos_externalizacion(codigo);
ALTER TABLE ordenes ADD COLUMN presupuesto_externo REAL;
ALTER TABLE ordenes ADD COLUMN gasto_aprobado_por INTEGER REFERENCES usuarios(id);
ALTER TABLE ordenes ADD COLUMN gasto_aprobado TEXT;
-- Las órdenes que ya tenían trabajo de un proveedor: mixtas si además hubo horas propias, externas si no.
UPDATE ordenes SET ejecucion = CASE WHEN COALESCE(horas_trabajo, 0) > 0 THEN 'mixta' ELSE 'externa' END
WHERE proveedor_id IS NOT NULL;

-- ── Almacén: herramientas e instrumentos, stock crítico y existencias que no son propias ──────────────────────
-- clase: repuesto | consumible | herramienta | instrumento. Todo en el mismo catálogo.
-- stock_critico: cantidad que tiene que haber siempre (por debajo, alarma). Es distinto del stock de seguridad
--   (stock_minimo), que es el colchón frente a la variación del consumo y del plazo de entrega.
-- proxima_calibracion: en los instrumentos de medida.
ALTER TABLE repuestos ADD COLUMN clase TEXT NOT NULL DEFAULT 'repuesto';
ALTER TABLE repuestos ADD COLUMN stock_critico REAL NOT NULL DEFAULT 0;
ALTER TABLE repuestos ADD COLUMN proxima_calibracion TEXT;

-- tipo: propio | consigna (del proveedor hasta que se usa; se paga al sacarlo) | terceros (de otra empresa; no se
--   valora como propio). propietario_id: el proveedor o la empresa dueña.
ALTER TABLE almacenes ADD COLUMN tipo TEXT NOT NULL DEFAULT 'propio';
ALTER TABLE almacenes ADD COLUMN propietario_id INTEGER REFERENCES proveedores(id);

-- Reserva hecha a mano (no por la gama): quién y cuándo.
ALTER TABLE orden_reservas ADD COLUMN reservado_por INTEGER REFERENCES usuarios(id);

-- ── Buzón de sugerencias ──────────────────────────────────────────────────────────────────────────────────────
-- categoria: seguridad | mejora | calidad | medio_ambiente | otra
-- estado: nueva | en_estudio | aceptada | rechazada | hecha
-- anonima: quien la gestiona no ve quién la envió.
CREATE TABLE sugerencias (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    activo_id INTEGER REFERENCES activos(id) ON DELETE SET NULL,
    categoria TEXT NOT NULL DEFAULT 'mejora',
    texto TEXT NOT NULL,
    anonima INTEGER NOT NULL DEFAULT 0,
    estado TEXT NOT NULL DEFAULT 'nueva',
    respuesta TEXT NOT NULL DEFAULT '',
    respondida_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    respondida TEXT,
    orden_id INTEGER REFERENCES ordenes(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX sugerencias_organizacion ON sugerencias (organizacion_id, estado);
