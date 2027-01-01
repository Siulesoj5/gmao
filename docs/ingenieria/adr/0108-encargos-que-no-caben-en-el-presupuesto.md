# 0108. Un encargo que no cabe en el presupuesto se avisa o se para

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Se veía lo que quedaba libre del presupuesto, pero al aprobar el gasto de un proveedor nadie lo miraba. Se podía encargar más de lo que había sin enterarse.

## Decisión

- Antes de aprobar se dice si el encargo cabe en lo que queda del taller y de su máquina, si tiene presupuesto propio. Lo que queda es el presupuesto menos lo gastado y lo ya encargado. Lo que espera aprobación se enseña aparte y no se resta.
- Por defecto **solo se avisa**. Con el ajuste «Parar los encargos a proveedores que no caben en el presupuesto» hay que explicarlo, y solo lo aprueba quien además lleva el presupuesto. Un encargo pequeño, de los que no piden aprobación, tampoco empieza.
- **Lo urgente no espera al presupuesto.** Una orden de prioridad 1 o con peligro la aprueba quien aprueba los gastos, explicándolo.
- Todo lo aprobado sin presupuesto queda en una lista hasta que se apunta cómo se ha arreglado.
- Si dos personas aprueban a la vez, la segunda tiene que volver a intentarlo, con lo que queda entonces.

## Alternativas descartadas

- **Contar también los pedidos de repuestos.** Lo que se compra para el almacén es gasto de mantenimiento cuando se usa. Sumar las dos cosas lo contaría dos veces.
- **Parar siempre.** Muchos talleres ponen el presupuesto como orientación.

## Consecuencias

- La migración 0171 añade una tabla vacía.
- Sin presupuesto puesto no cambia nada.
