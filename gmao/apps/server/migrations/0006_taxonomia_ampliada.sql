-- Taxonomía v0.2: elementos que faltaban para clasificar las averías más frecuentes de un taller de formación
-- (sistema eléctrico y control numérico, plato, contrapunto, cambiador de herramientas, compresor…).
-- Las subunidades y elementos nuevos salen de las averías típicas que recogen los estudios de campo de máquina
-- herramienta y los manuales de mantenimiento citados en docs/datos-sinteticos.md. Sigue siendo un borrador.

INSERT INTO tax_subunidades (clase_id, codigo, nombre) VALUES
    ((SELECT id FROM tax_clases WHERE codigo = 'TOR'), 'HID', 'Grupo hidráulico'),
    ((SELECT id FROM tax_clases WHERE codigo = 'FRE'), 'ATC', 'Almacén y cambiador de herramientas'),
    ((SELECT id FROM tax_clases WHERE codigo = 'FRE'), 'NEU', 'Neumática de la máquina');

-- Con VALUES y no con UNION ALL: D1 limita el número de términos de un SELECT compuesto.
WITH e (clase, sub, codigo, nombre, mecanismo) AS (VALUES
    ('TOR', 'BAN', 'CTR', 'Contrapunto', '2.4'),
    ('TOR', 'CAB', 'PLA', 'Plato y garras', '2.4'),
    ('TOR', 'CAB', 'EMB', 'Embrague y freno del cabezal', '2.4'),
    ('TOR', 'AVA', 'PAS', 'Pasador de seguridad de la barra de cilindrar', '2.5'),
    ('TOR', 'AVA', 'CAJ', 'Caja de avances y roscas', '2.4'),
    ('TOR', 'TOP', 'TOR', 'Torreta (giro y enclavamiento)', '2.4'),
    ('TOR', 'TOP', 'POR', 'Portaherramientas', '2.5'),
    ('TOR', 'REF', 'MAN', 'Mangueras y boquillas de taladrina', '2.5'),
    ('TOR', 'REF', 'DEP', 'Depósito y filtro de taladrina', '5.2'),
    ('TOR', 'ELE', 'CON', 'Contactores, relés y fusibles', '2.7'),
    ('TOR', 'ELE', 'SEG', 'Seguridades (seta, microrruptores de pantalla y puerta)', '3.1'),
    ('TOR', 'ELE', 'VAR', 'Accionamientos y variadores', '3.1'),
    ('TOR', 'ELE', 'CNC', 'Control numérico (pantalla, teclado, memoria)', '3.1'),
    ('TOR', 'ELE', 'ENC', 'Encóderes y captadores', '5.2'),
    ('TOR', 'ELE', 'ILU', 'Iluminación de trabajo', '4.2'),
    ('TOR', 'HID', 'GRU', 'Grupo hidráulico (bomba y presostato)', '2.4'),
    ('TOR', 'HID', 'CIL', 'Cilindro del plato y juntas', '1.1'),
    ('FRE', 'CAB', 'TIR', 'Tirante y amarre de la herramienta', '2.4'),
    ('FRE', 'CAB', 'POR', 'Portaherramientas y pinzas', '2.5'),
    ('FRE', 'CAB', 'CAN', 'Caña (pínola) y su bloqueo', '1.6'),
    ('FRE', 'CAB', 'MOT', 'Motor del cabezal', '4.4'),
    ('FRE', 'VEL', 'COR', 'Correa y poleas del cabezal', '2.4'),
    ('FRE', 'MES', 'AVA', 'Avance eléctrico de la mesa', '2.4'),
    ('FRE', 'MES', 'FUE', 'Fuelles y protecciones telescópicas', '2.5'),
    ('FRE', 'LUB', 'BOM', 'Bomba de engrase', '2.4'),
    ('FRE', 'REF', 'BOM', 'Bomba de taladrina', '2.4'),
    ('FRE', 'REF', 'MAN', 'Mangueras y boquillas de taladrina', '2.5'),
    ('FRE', 'REF', 'DEP', 'Depósito y filtro de taladrina', '5.2'),
    ('FRE', 'ELE', 'CON', 'Contactores, relés y fusibles', '2.7'),
    ('FRE', 'ELE', 'SEG', 'Seguridades (seta, microrruptores de pantalla y puerta)', '3.1'),
    ('FRE', 'ELE', 'VAR', 'Accionamientos y variadores', '3.1'),
    ('FRE', 'ELE', 'CNC', 'Control numérico (pantalla, teclado, memoria)', '3.1'),
    ('FRE', 'ELE', 'ENC', 'Encóderes y captadores', '5.2'),
    ('FRE', 'ELE', 'VIS', 'Visualizador de cotas y reglas', '5.2'),
    ('FRE', 'ELE', 'FDC', 'Finales de carrera', '5.2'),
    ('FRE', 'ELE', 'ILU', 'Iluminación de trabajo', '4.2'),
    ('FRE', 'ATC', 'ALM', 'Almacén y cambiador de herramientas', '2.4'),
    ('FRE', 'NEU', 'FRL', 'Unidad de mantenimiento (filtro y regulador)', '5.2'),
    ('FRE', 'NEU', 'EVA', 'Electroválvulas', '2.4'),
    ('FRE', 'NEU', 'CIL', 'Cilindro de desamarre', '1.1'),
    ('NEU', 'COM', 'MOT', 'Motor eléctrico y arrancador', '2.7'),
    ('NEU', 'COM', 'COR', 'Correa y poleas', '2.4'),
    ('NEU', 'COM', 'PRE', 'Presostato', '3.1'),
    ('NEU', 'COM', 'VSE', 'Válvulas de seguridad y antirretorno', '5.2'),
    ('NEU', 'COM', 'PIS', 'Pistón, segmentos y cilindro', '2.4'),
    ('NEU', 'TRA', 'SEC', 'Secador frigorífico', '1.1'),
    ('NEU', 'DIS', 'ENC', 'Enchufes rápidos y mangueras', '2.4'),
    ('NEU', 'ACT', 'PIS', 'Pistolas de soplado', '2.5')
)
INSERT INTO tax_elementos (subunidad_id, codigo, nombre, mecanismo_esperado)
SELECT s.id, e.codigo, e.nombre, e.mecanismo
FROM e
JOIN tax_clases c ON c.codigo = e.clase
JOIN tax_subunidades s ON s.clase_id = c.id AND s.codigo = e.sub;
