# 0079. Si la primera muestra sale dudosa se miran más, y se ve lo que deja pasar cada plan

- Estado: aceptada
- Fecha: 2026-12-30

## Contexto

Los controles ([ADR 0072](0072-controles.md)) solo admitían una muestra: se miran n y se acepta o no. La **ISO 2859-1** tiene también
planes dobles y múltiples, que miran menos piezas cuando lo que llega es claramente bueno o malo. Y nadie podía saber si un plan era
exigente o dejaba pasar casi todo.

## Decisión

- Un plan puede tener **hasta 7 tandas**. En cada una se dice con cuántas malas se acepta y con cuántas ya no, contando todas las
  miradas hasta ahí. Entre medias se saca la siguiente. En la última no queda nada en medio.
- Todas las piezas se echan a suertes al empezar, con la misma semilla. Quien mide no elige cuáles son las de la segunda tanda.
- No se puede sacar otra tanda si no toca: mirar más hasta que salga bien no es controlar.
- Si entre todas las tandas se mirarían todas las que hay, se miran de una vez y no se admite ninguna mala.
- Se pueden contar **piezas malas o fallos**: una pieza con dos cosas mal es una pieza y dos fallos.
- Se apunta la norma, el nivel, la severidad y el AQL de donde salen los números. Las tablas no se incluyen: tienen derechos.
- Cada plan enseña su **curva OC**: cada cuánto se acepta lo que llega según lo malo que venga. Se dicen los dos puntos de siempre, el 95 %
  (riesgo de quien entrega) y el 10 % (riesgo de quien recibe).
- La curva es hipergeométrica si se sabe cuántas hay y se mira más de una de cada diez; si no, binomial. Contando fallos, de Poisson.

## Alternativas descartadas

- **Sacar la segunda muestra al llegar a ella.** Se podría repetir el sorteo hasta que gustara.
- **Calcular el plan a partir de los riesgos.** Quien sigue una norma tiene que usar los números de su tabla.

## Consecuencias

- Los planes que ya había siguen igual, sin cambiar nada en la base de datos.
- No se pasa solo de severidad normal a estricta o reducida: lo decide una persona cambiando el plan.
- Con números que se miden (variables, ISO 3951) no hay muestreo propio: se usan los estudios de proceso.
