# 0102. Un presupuesto aprobado se cambia explicándolo, y un mes cerrado no cambia

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

El presupuesto se podía cambiar en cualquier momento sin dejar rastro, y lo gastado en un mes de hace medio año cambiaba al llegar una factura. No había forma de saber qué se aprobó ni de dar un mes por bueno.

## Decisión

- **Presupuesto.** Mientras no se aprueba se cambia sin más. Después, cada cambio pide el motivo y queda apuntado con lo que había antes. No se guarda una copia del inicial: es el de ahora menos lo que suman los cambios.
- **Pasar dinero de una máquina a otra** son dos cambios en la misma operación. El total no cambia.
- **Cerrar un mes** guarda lo gastado por partidas. Se cierran en orden, dentro de cada año, y solo cuando el mes ha acabado. Si a alguna orden le falta la tarifa o la factura, hay que decir por qué se cierra así.
- **Lo que cambia después en un mes cerrado cuenta en el primer mes sin cerrar**, como ajuste. La suma del año es siempre lo gastado de verdad. Si están cerrados los doce, se enseña aparte.
- Solo se vuelve a abrir el último mes cerrado, con su motivo. El cierre que había se conserva.
- Cierra quien ve todas las máquinas. Quien solo ve algunas sigue viendo las suyas como están ahora.
- Cerrar un mes de gasto no cierra las órdenes ni al revés.

## Alternativas descartadas

- **No dejar tocar las órdenes de un mes cerrado.** Las facturas llegan tarde y hay que poder apuntarlas.
- **Guardar también el gasto de cada máquina al cerrar.** Por ahora se mira el año entero, que no cambia de significado.

## Consecuencias

- La migración 0165 añade tres tablas.
- El gasto por máquina y por tipo del año incluye siempre los ajustes, así que cuadra con el total.
