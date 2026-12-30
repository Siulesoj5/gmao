-- Auditorías de calidad: qué se revisa, quién, qué se encuentra y en qué acaba. Ver docs/ingenieria/adr/0071-auditorias.md.
-- (La tabla `auditoria` es otra cosa: el registro de lo que hace cada uno en el programa.)

-- Listas de preguntas para volver a usarlas. Cada cambio sube la versión.
CREATE TABLE calidad_listas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    nombre TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    -- [{pregunta, requisito, documento_id}]
    preguntas TEXT NOT NULL CHECK (json_valid(preguntas)),
    retirada INTEGER NOT NULL DEFAULT 0 CHECK (retirada IN (0, 1)),
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX calidad_listas_org ON calidad_listas (organizacion_id, retirada);

CREATE TABLE calidad_auditorias (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacion_id INTEGER NOT NULL REFERENCES organizaciones(id),
    titulo TEXT NOT NULL,
    -- interna: la propia casa; proveedor: a un proveedor; externa: la hace alguien de fuera y aquí se apunta.
    tipo TEXT NOT NULL CHECK (tipo IN ('interna', 'proveedor', 'externa')),
    objetivo TEXT NOT NULL DEFAULT '',
    alcance TEXT NOT NULL,
    criterios TEXT NOT NULL,
    riesgo TEXT NOT NULL DEFAULT 'medio' CHECK (riesgo IN ('bajo', 'medio', 'alto')),
    proveedor_id INTEGER REFERENCES proveedores(id),
    -- Quién la hace, si es de fuera, y la referencia de su informe.
    entidad TEXT NOT NULL DEFAULT '',
    informe_externo TEXT NOT NULL DEFAULT '',
    fecha TEXT NOT NULL,
    hasta TEXT,
    agenda TEXT NOT NULL DEFAULT '',
    auditor_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    -- Quién lleva lo que se audita: no puede ser quien audita sin dejar escrito por qué.
    responsable_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    habilitacion TEXT REFERENCES tipos_habilitacion(codigo),
    conflicto_motivo TEXT NOT NULL DEFAULT '',
    lista_id INTEGER REFERENCES calidad_listas(id),
    -- La versión de la lista que se copió al empezar.
    lista_version INTEGER,
    repite_meses INTEGER CHECK (repite_meses BETWEEN 1 AND 60),
    anterior_id INTEGER REFERENCES calidad_auditorias(id),
    estado TEXT NOT NULL DEFAULT 'planificada'
        CHECK (estado IN ('planificada', 'en_curso', 'informe', 'seguimiento', 'cerrada', 'cancelada')),
    conclusiones TEXT NOT NULL DEFAULT '',
    aprobada TEXT,
    aprobada_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    cerrada TEXT,
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX calidad_auditorias_org ON calidad_auditorias (organizacion_id, estado, fecha);
CREATE INDEX calidad_auditorias_proveedor ON calidad_auditorias (proveedor_id);
CREATE INDEX calidad_auditorias_auditor ON calidad_auditorias (auditor_id);
CREATE INDEX calidad_auditorias_responsable ON calidad_auditorias (responsable_id);
CREATE INDEX calidad_auditorias_habilitacion ON calidad_auditorias (habilitacion);
CREATE INDEX calidad_auditorias_lista ON calidad_auditorias (lista_id);
CREATE INDEX calidad_auditorias_anterior ON calidad_auditorias (anterior_id);
CREATE INDEX calidad_auditorias_aprobada_por ON calidad_auditorias (aprobada_por);
CREATE INDEX calidad_auditorias_creado_por ON calidad_auditorias (creado_por);

-- Quien acompaña a quien dirige la auditoría.
CREATE TABLE calidad_auditoria_equipo (
    auditoria_id INTEGER NOT NULL REFERENCES calidad_auditorias(id) ON DELETE CASCADE,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    PRIMARY KEY (auditoria_id, usuario_id)
);
CREATE INDEX calidad_auditoria_equipo_usuario ON calidad_auditoria_equipo (usuario_id);

-- Lo que se pregunta y lo que se encuentra.
CREATE TABLE calidad_auditoria_puntos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    auditoria_id INTEGER NOT NULL REFERENCES calidad_auditorias(id) ON DELETE CASCADE,
    pregunta TEXT NOT NULL,
    requisito TEXT NOT NULL DEFAULT '',
    documento_id INTEGER REFERENCES documentos(id) ON DELETE SET NULL,
    -- NULL: todavía no se ha mirado.
    resultado TEXT CHECK (resultado IN ('conforme', 'no_conformidad', 'observacion', 'mejora', 'no_aplica')),
    evidencia TEXT NOT NULL DEFAULT '',
    -- Con quién se habló y otras notas que solo ve el equipo que audita.
    reservado TEXT NOT NULL DEFAULT '',
    no_conformidad_id INTEGER REFERENCES no_conformidades(id) ON DELETE SET NULL,
    accion_id INTEGER REFERENCES acciones(id) ON DELETE SET NULL,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    contestado TEXT
);
CREATE INDEX calidad_auditoria_puntos_auditoria ON calidad_auditoria_puntos (auditoria_id);
CREATE INDEX calidad_auditoria_puntos_documento ON calidad_auditoria_puntos (documento_id);
CREATE INDEX calidad_auditoria_puntos_nc ON calidad_auditoria_puntos (no_conformidad_id);
CREATE INDEX calidad_auditoria_puntos_accion ON calidad_auditoria_puntos (accion_id);
CREATE INDEX calidad_auditoria_puntos_usuario ON calidad_auditoria_puntos (usuario_id);

CREATE TABLE calidad_auditoria_cambios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    auditoria_id INTEGER NOT NULL REFERENCES calidad_auditorias(id) ON DELETE CASCADE,
    que TEXT NOT NULL CHECK (que IN
        ('creada', 'cambiada', 'empezada', 'informe', 'devuelta', 'aprobada', 'cerrada', 'cancelada')),
    detalle TEXT NOT NULL DEFAULT '',
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX calidad_auditoria_cambios_auditoria ON calidad_auditoria_cambios (auditoria_id);
CREATE INDEX calidad_auditoria_cambios_usuario ON calidad_auditoria_cambios (usuario_id);
