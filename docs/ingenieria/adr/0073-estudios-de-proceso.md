# 0073. Un proceso se compara consigo mismo, y no se dice que cabe si hay motivos para dudar

- Estado: aceptada
- Fecha: 2026-12-30

## Contexto

Los controles ([ADR 0072](0072-controles.md)) dicen si cada pieza vale. No dicen si el proceso se está desviando mientras las
piezas todavía salen bien, ni si es capaz de cumplir lo que se le pide.

## Decisión

- Un **estudio** sigue una sola cosa: una de las que comprueba un plan de control, o medidas pegadas de una hoja de cálculo.
- Los gráficos y sus límites a tres sigmas siguen la **ISO 7870-2:2013**: X-MR, X̄-R, X̄-S, p, np, c y u. Lo elige la persona, con
  una frase que dice cuándo sirve cada uno.
- **Los límites de control salen de los datos** y no tienen que ver con lo que se pide a la pieza, que se dibuja aparte.
- Cuando el proceso va bien, los límites **se fijan** con su motivo y ya no se mueven. Los anteriores se conservan.
- Las señales son cinco de las pruebas de Nelson (1984). De entrada se miran tres, porque cada una de más añade falsas alarmas.
- Un punto solo se deja de contar **diciendo qué lo causó**. Se sigue viendo, y se puede comparar con y sin él.
- La capacidad sigue la **ISO 22514-2:2017**: Cp y Cpk con la variación de dentro de cada grupo, Pp y Ppk con la de todos los
  datos. En un estudio de máquina son Cm y Cmk (**ISO 22514-3:2020**). Con un solo límite no hay Cp.
- Los números se enseñan siempre, pero **no se dice que cabe** si hay pocos datos, si hay señales, si no parecen normales
  (Anderson-Darling) o si cada valor depende del anterior.
- El índice que se busca lo pone quien hace el estudio. **No se propone 1,33** ni ningún otro.

## Comprobación

Las constantes d2 y d3 y la prueba de Anderson-Darling se han contrastado con valores calculados aparte con SciPy y statsmodels.
Los límites y los índices, con ejemplos hechos a mano que están en las pruebas.

## Alternativas descartadas

- **Usar los límites de la pieza como límites del gráfico.** Avisaría cuando ya hay piezas malas.
- **Recalcular los límites siempre.** Un proceso que se desvía despacio arrastraría sus límites y nunca avisaría.
- **Traer los controles repetidos.** Contarían dos veces las mismas piezas.

## Consecuencias

- Las medidas de los controles se traen pulsando un botón: un estudio no avisa por sí solo.
- Si lo medido no es normal se avisa, pero no se calcula de otra manera.
- Un estudio sin máquina no lo ve quien tiene limitadas las máquinas.
