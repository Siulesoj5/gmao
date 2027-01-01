# 0161. Prioridad para planificar

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Las órdenes por programar salían por prioridad, plazo, criticidad de la máquina y antigüedad. Si convenía hacer antes una, porque lo pedía producción o se aprovechaba otro trabajo, había que cambiarle la prioridad. Eso movía sus plazos y estropeaba los indicadores. Tampoco se veía por qué iba cada una en su puesto.

## Decisión

- Quien planifica puede decir que una orden cuenta como más o menos urgente solo para el plan. Elige por qué de una lista que cada instalación puede cambiar.
- Su prioridad, sus plazos y los indicadores no se tocan.
- La lista, la línea de tiempo y el reparto propuesto siguen ese orden. El hueco que se guarda para urgencias solo lo ocupan las que son urgentes de verdad.
- Una orden con peligro para alguien se puede adelantar, pero no retrasar.
- Cada cambio se guarda con quién y cuándo. Vale el último, y se puede volver a la prioridad de la orden.
- Cada orden por programar dice por qué va ahí, con los mismos criterios y en el mismo orden con que se colocan. A igualdad de todo, va antes la de número más bajo.

## Consecuencias

- Migración 0320: una lista de motivos y una tabla vacía.
- Dentro de un plan en borrador no se adelanta ni se retrasa, porque el cambio vale para todos los planes.
