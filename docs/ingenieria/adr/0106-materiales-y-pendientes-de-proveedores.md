# 0106. Lo que trae y se lleva un proveedor no mueve el almacén

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Un proveedor monta material suyo, deja equipos aquí y se lleva piezas nuestras a reparar. Nada de eso quedaba apuntado, y una pieza que se fue a reparar podía no volver sin que nadie se acordara. Además, para saber qué había sin terminar con los proveedores había que abrir las órdenes una a una.

## Decisión

- En la orden se apunta qué pasa con cada cosa: **la pone y se queda**, **deja aquí algo suyo**, **se lleva algo nuestro** o **lo retira y no vuelve**. Así se sabe siempre de quién es.
- **No cambia las existencias ni los costes.** Los repuestos del taller se sacan del almacén como siempre, y lo que cobra el proveedor va en su factura. Contarlo aquí lo duplicaría.
- Lo que se lleva tiene fecha de vuelta, y se avisa si se pasa. La vuelta se puede apuntar con la orden ya cerrada.
- **Entre manos** junta en una lista lo que falta con todos: visitas, trabajos por aceptar o por arreglar, cosas por volver, ofertas, reclamaciones, papeles y contratos que se acaban. Se calcula al mirarla y no guarda nada. Se puede descargar.

## Alternativas descartadas

- **Un almacén para cada proveedor.** Obligaría a dar de alta como repuesto cada pieza que pasa por aquí.
- **No cerrar la orden hasta que vuelva la pieza.** La máquina puede llevar semanas funcionando con la de recambio.

## Consecuencias

- La migración 0169 añade una tabla vacía.
- El lote o número de serie se queda en la base de la organización. No sale a la base global.
