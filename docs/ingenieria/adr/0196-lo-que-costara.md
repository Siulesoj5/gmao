# 0196. Lo que costará el mantenimiento los próximos años

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Para poner el presupuesto solo se proponía la media de lo gastado. No contaba los planes y los contratos que ya se sabe que tocarán, no llegaba más allá del año y no dejaba probar qué pasa si suben los precios.

## Decisión

- Se hace la cuenta de los tres próximos años. El preventivo sale de las veces que tocará cada plan en uso, por lo que cuesta cada vez; las cuotas, de los contratos en vigor; las averías, las mejoras y los gastos sin orden, de la media de los tres años terminados.
- No entran en la media las inversiones, porque se hacen una vez, ni los años sin ningún gasto, en los que aún no se usaba el programa.
- Los planes a los que les falta un precio, o de los que no se sabe cuándo tocarán, se dicen uno a uno. No se cuentan como si costaran cero sin avisar.
- Un caso es lo que sube cada año la mano de obra, los repuestos y los proveedores, cuánto cambian las averías y cuánto se guarda para imprevistos. Las subidas se acumulan desde el año en que se hizo la cuenta.
- El programa no sabe cuánto subirán los precios. Los números con los que empieza son un ejemplo, y así se dice.
- Al guardar se guardan también las cuentas de ese día, así que la previsión no cambia aunque después cambien los planes o los gastos. Para otra cosa se hace otra.
- Un total se puede poner como presupuesto de su año. Si ya está aprobado, hay que cambiarlo en «Presupuesto», con su porqué.

## Consecuencias

- Es una cuenta aparte: no cambia ninguna tarifa, precio ni plan.
- Los gastos de años anteriores se toman como precios de hoy, sin actualizarlos.
- El primer año de uso del programa suele estar incompleto y baja la media. Se dice qué años se han mirado.
