# 0186. Cambiar repuestos desde una hoja

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Pasar cincuenta repuestos a otra familia, cambiarles el proveedor o ponerles mínimos obligaba a abrirlos uno a uno. Las máquinas ya se cambiaban desde una hoja (ADR 0175).

## Decisión

- La carga de repuestos admite «Cambiar también los que ya están», con las reglas de la de máquinas: se busca por el código, una celda vacía no borra nada, primero se simula y entran todos o ninguno. Como mucho, 200 cambios con cada hoja.
- La simulación dice qué campos cambian en cada uno y qué filas no se pueden arrastrar sin más: otra unidad en uno con entradas o salidas, un máximo por debajo del mínimo, una referencia que ya es de otro, un precio (lo calculan las entradas) o uno retirado.
- Si alguien cambia un repuesto entre la lectura y el guardado, no se guarda nada.
- Cada repuesto deja en la auditoría lo de antes, lo de después y de qué archivo viene. El proveedor de la ficha queda como habitual en su lista de proveedores.
- «Los que hay, para cambiar» descarga la hoja ya rellena, con los títulos que espera la carga. También para las máquinas.
- La hoja lleva la clase: repuesto, consumible, herramienta, instrumento o EPI.

## Consecuencias

- Las existencias no se cambian desde una hoja: para eso están los recuentos.
- Retirar repuestos sigue siendo uno a uno.
