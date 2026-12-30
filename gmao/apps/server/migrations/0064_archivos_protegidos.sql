-- Fotos y documentos: huella, control del contenido y retención. Ver docs/ingenieria/adr/0024-archivos-protegidos.md.

-- `huella`: SHA-256 del archivo. `retenido`: por qué no se puede abrir ('' si se puede). Las dos son null en lo que se
-- subió antes de esta migración: se comprueba la primera vez que se abre.
-- `liberado`: cuándo decidió alguien que se podía abrir, quién y con qué motivo.
ALTER TABLE adjuntos ADD COLUMN huella TEXT;
ALTER TABLE adjuntos ADD COLUMN retenido TEXT;
ALTER TABLE adjuntos ADD COLUMN liberado TEXT;
ALTER TABLE adjuntos ADD COLUMN liberado_por INTEGER REFERENCES usuarios(id);
ALTER TABLE adjuntos ADD COLUMN liberado_motivo TEXT NOT NULL DEFAULT '';
