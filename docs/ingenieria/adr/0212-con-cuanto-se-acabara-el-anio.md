# 0212. Con cuánto se acabará el año

- Estado: aceptada
- Fecha: 2027-01-02

## Contexto

La previsión al cierre era una regla de tres con lo gastado hasta hoy. No sabía qué planes quedan por hacer ni qué está encargado, no decía nada en enero y no se veía de dónde salía.

## Decisión

- La previsión es la suma de tres cosas, cada una en su línea: lo gastado, lo que ya está decidido (cuotas y encargos) y lo que se calcula que falta.
- El preventivo sale de las veces que tocará cada plan hasta diciembre. Las averías, las mejoras y los otros gastos mezclan lo que va de año con la media de los tres anteriores: al principio manda la media y al final, este año.
- Lo encargado a un proveedor se quita de lo que se espera de su tipo, y una orden de un plan con presupuesto no se cuenta otra vez como preventivo.
- Las inversiones cuentan en lo gastado, pero no se repiten. Lo que espera aprobación se dice aparte.
- Sin otros años y sin haber pasado un mes no se da un total. Los planes sin precio o sin fecha se dicen uno a uno.

## Consecuencias

- Es un cálculo que cambia cada día y no se guarda.
- El reparto por meses del presupuesto no cambia la previsión.
