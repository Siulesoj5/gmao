# 0103. Una visita que se mueve deja rastro, y el trabajo de fuera se acepta antes de cerrar

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Se sabía qué proveedor hacía una orden, pero no qué día venía, quién le recibía ni cuántas veces lo había cambiado. Tampoco quedaba escrito si su trabajo se dio por bueno.

## Decisión

- **Visitas.** Una orden puede tener varias. Cada una guarda el primer día que se acordó. Cambiar el día o la hora pide quién la mueve y por qué, y la deja sin confirmar salvo que se diga lo contrario. Cambiar lo demás no.
- **Los avisos no impiden nada.** Si ese día el proveedor ya no está homologado, o quien le recibe está ausente, se dice en la orden y en el plan. Se calcula al mirarlo, así que cambia solo si cambia la homologación o la ausencia.
- El día antes se avisa a quien le recibe, y a quien planifica si sigue sin confirmar. El programa no escribe al proveedor.
- **Aceptar el trabajo.** Lo que se pide se puede cambiar hasta que se mira el trabajo por primera vez. Cada vez que se mira queda apuntada y no se cambia; vale la última.
- **Con algo por arreglar, la orden no se cierra.** Si nunca se ha mirado, se cierra como hasta ahora.

## Alternativas descartadas

- **Obligar a aceptar el trabajo en todas las órdenes de fuera.** Muchas son pequeñas y ya las cierra quien planifica.
- **Abrir sola una no conformidad al rechazar.** Se apunta en la misma orden, y lo decide una persona.

## Consecuencias

- La migración 0166 añade cuatro tablas.
- Las visitas no ocupan horas del equipo en el plan: se enseñan aparte.
