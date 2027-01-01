# ADR 0137: los trabajos delicados los valida quien no los ha hecho

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Había un solo ajuste: o todas las órdenes las validaba otra persona o ninguna, y venía quitado. Un trabajo con peligro o una inspección obligatoria lo podía dar por bueno quien lo hizo, igual que un cambio de bombilla.

## Decisión

- Un ajuste nuevo por organización, puesto de serie: en las órdenes con peligro declarado, con permiso de trabajo o de una inspección obligatoria, quien ha trabajado en ellas no las valida. En las demás sigue pudiendo.
- Ha trabajado quien la tiene asignada, quien ayuda y quien ha apuntado horas.
- Si en la organización no queda nadie más que pueda validarla, vale la misma persona, pero tiene que escribir cómo lo ha comprobado. Queda en el historial. Sin esto, un taller con un solo responsable no podría cerrar nada.
- El ajuste de siempre, para todas las órdenes, no cambia y manda sobre este: no tiene esa excepción.
- La ficha dice antes de pulsar si puede validarla o no.

## Consecuencias

- Las órdenes delicadas que ya estén terminadas siguen la regla nueva al validarlas.
- Quién tiene un permiso se pregunta en un solo sitio, `personasCon`, el mismo que usan los avisos.
