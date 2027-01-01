# 0173. Los planes de mantenimiento se traen de una hoja

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Quien empieza con el programa suele tener sus planes en una hoja o en otro programa. Las máquinas y los repuestos ya se podían cargar de una vez; los planes había que escribirlos uno a uno.

## Decisión

- Los planes se cargan como las máquinas y los repuestos: primero se simula, se dice qué falla en cada fila y, si no falla ninguna, entran todos o ninguno. Valen las correspondencias para otro programa.
- Cada cuánto toca se escribe con número y unidad o junto («3 meses», «semanal», «500 horas»). Lo que no se entiende es un error, no se adivina: «bimensual» significa dos cosas distintas según quién lo escriba.
- La máquina, la gama, la especialidad, la inspección y el proveedor tienen que existir ya. Un plan con el mismo título en la misma máquina es un duplicado.
- Si los cambios de los planes se aprueban, los traídos entran parados y a la espera, con un solo aviso para todos.

## Consecuencias

- Cargar una hoja no se salta ninguna regla de la ficha del plan.
- Los contadores de piezas o kilómetros y los planes por medida no van en la hoja: se ponen en su ficha.
