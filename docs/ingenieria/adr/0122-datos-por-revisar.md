# 0122. Datos por revisar

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Los indicadores ya dicen si se calculan con todos los datos o solo con parte ([ADR 0055](0055-indicadores.md)), pero no cuáles fallan. Una avería apuntada dos veces o con más horas de parada que horas ha durado cambia el resultado sin que se note.

## Decisión

- Una lista fija de comprobaciones busca datos imposibles (fechas al revés, más horas de las que tiene un día), repetidos (la misma avería, el mismo número de serie) y datos que faltan (horas de parada, qué falló, horas de uso).
- Se calculan al abrir la página, con las máquinas que ve cada persona. No se guardan: al corregir el dato, desaparece.
- El programa no corrige nada. Dice dónde se corrige y lleva a esa ficha.
- De cada dato se puede decir quién lo mira, que recibe un aviso, o que se ha mirado y está bien así, con un motivo. Solo lo dice quien planifica, y queda en la auditoría.
- Que una máquina no tenga horas de uso puede ser porque no trabajó o porque nadie lo apuntó. El programa no lo sabe y lo pregunta.

## Consecuencias

- Los límites (16 horas de una persona, 24 de una máquina, 60 días sin uso) están en el código y son para preguntar, no para impedir.
- Se enseñan 50 datos de cada comprobación, y el número de todos.
- «La misma avería» es la misma máquina, el mismo título y menos de un día entre las dos.
