-- Una carga de máquinas también puede cambiar las que ya están. Ver docs/ingenieria/adr/0175-cambiar-maquinas-desde-una-hoja.md.
ALTER TABLE importaciones ADD COLUMN cambiadas INTEGER NOT NULL DEFAULT 0;
