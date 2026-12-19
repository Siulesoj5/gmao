-- Tablas maestras de ubicaciones y proveedores, y campos nuevos de las máquinas.
-- Las migraciones nunca se cambian una vez publicadas: se añade otra.

-- Ubicaciones en árbol (nave → zona → puesto). Las máquinas eligen una de la lista en lugar de escribirla a mano,
-- para que «Nave 1», «nave 1» y «Nave  1» no acaben siendo tres sitios distintos.
CREATE TABLE ubicaciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL,
    padre_id INTEGER REFERENCES ubicaciones(id),
    descripcion TEXT NOT NULL DEFAULT '',
    activo INTEGER NOT NULL DEFAULT 1,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Dos ubicaciones hermanas no pueden llamarse igual (el servidor además compara sin tildes ni espacios de más).
CREATE UNIQUE INDEX ubicaciones_nombre ON ubicaciones (COALESCE(padre_id, 0), lower(nombre));

-- tipo: repuestos | servicio_tecnico | fabricante | subcontrata | otros
-- homologado: aprobado para comprarle (evaluación de proveedores, ISO 9001:2015 apartado 8.4).
-- plazo_entrega_dias: el plazo pactado; el real sale de los pedidos.
CREATE TABLE proveedores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo TEXT NOT NULL UNIQUE COLLATE NOCASE,
    nombre TEXT NOT NULL,
    nif TEXT NOT NULL DEFAULT '',
    tipo TEXT NOT NULL DEFAULT 'repuestos',
    contacto TEXT NOT NULL DEFAULT '',
    telefono TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    web TEXT NOT NULL DEFAULT '',
    direccion TEXT NOT NULL DEFAULT '',
    plazo_entrega_dias INTEGER,
    homologado INTEGER NOT NULL DEFAULT 1,
    notas TEXT NOT NULL DEFAULT '',
    activo INTEGER NOT NULL DEFAULT 1,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Las ubicaciones escritas a mano pasan a la tabla maestra: una por cada nombre distinto (sin mirar mayúsculas).
INSERT INTO ubicaciones (nombre)
SELECT MIN(trim(ubicacion)) FROM activos WHERE trim(ubicacion) != '' GROUP BY lower(trim(ubicacion));

ALTER TABLE activos ADD COLUMN ubicacion_id INTEGER REFERENCES ubicaciones(id);
UPDATE activos SET ubicacion_id = (
    SELECT u.id FROM ubicaciones u WHERE u.padre_id IS NULL AND lower(u.nombre) = lower(trim(activos.ubicacion))
);
ALTER TABLE activos DROP COLUMN ubicacion;

-- Campos nuevos de la ficha de la máquina.
-- numero_serie: solo se guarda en el GMAO del taller; nunca se envía a la base global.
-- proveedor_id: servicio técnico habitual.
-- valor_reposicion: lo que costaría una nueva equivalente, en euros (base de los indicadores de coste de la
--   UNE-EN 15341:2019+A1:2022).
ALTER TABLE activos ADD COLUMN numero_serie TEXT NOT NULL DEFAULT '';
ALTER TABLE activos ADD COLUMN fecha_puesta_servicio TEXT;
ALTER TABLE activos ADD COLUMN garantia_hasta TEXT;
ALTER TABLE activos ADD COLUMN proveedor_id INTEGER REFERENCES proveedores(id);
ALTER TABLE activos ADD COLUMN valor_reposicion REAL;
