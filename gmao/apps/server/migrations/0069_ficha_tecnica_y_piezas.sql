-- Datos técnicos por clase de máquina y lista de piezas. Ver docs/ingenieria/adr/0032-ficha-tecnica-y-piezas.md.

-- Cada cambio de los datos que se piden a una clase es una versión nueva. Sin ninguna, valen los de
-- `activos/domain/tecnica.ts` (versión 0).
CREATE TABLE plantillas_tecnicas (
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id) ON DELETE CASCADE,
    clase_id INTEGER NOT NULL REFERENCES tax_clases(id) ON DELETE CASCADE,
    version INTEGER NOT NULL,
    campos TEXT NOT NULL,
    motivo TEXT NOT NULL,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (organizacion_id, clase_id, version)
);

-- `estado`: 'valor', 'desconocido' o 'no_aplica'; sin fila, está pendiente. El tipo y la unidad van en la clave: un valor
-- en otra unidad es otro dato, y al cambiar la plantilla el de antes se conserva tal como se escribió.
CREATE TABLE activo_atributos (
    activo_id INTEGER NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    clave TEXT NOT NULL,
    tipo TEXT NOT NULL,
    unidad TEXT NOT NULL DEFAULT '',
    nombre TEXT NOT NULL,
    estado TEXT NOT NULL CHECK (estado IN ('valor', 'desconocido', 'no_aplica')),
    valor TEXT,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    actualizado TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (activo_id, clave, tipo, unidad),
    CHECK ((estado = 'valor') = (valor IS NOT NULL))
);

ALTER TABLE repuestos_activos ADD COLUMN posicion TEXT NOT NULL DEFAULT '';
ALTER TABLE repuestos_activos ADD COLUMN funcion TEXT NOT NULL DEFAULT '';
ALTER TABLE repuestos_activos ADD COLUMN notas TEXT NOT NULL DEFAULT '';
