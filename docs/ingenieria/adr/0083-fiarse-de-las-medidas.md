# 0083. Se comprueba si un aparato da medidas de fiar en el trabajo de cada día

- Estado: aceptada
- Fecha: 2026-12-30

## Contexto

Una calibración dice si el aparato mide bien en el laboratorio ([ADR 0054](0054-aparatos-de-medida.md)). No dice si dos personas sacan lo
mismo con él, ni si se va desviando poco a poco entre una calibración y la siguiente.

## Decisión

- **Tres estudios**: si sale igual al repetir y con otra persona, si se desvía siempre hacia el mismo lado y si cambia con el tiempo. Se
  hacen como dice el manual de la **AIAG, «Measurement Systems Analysis», 4.ª edición**: el primero por análisis de la varianza, el segundo
  con la t de Student al 95 % y el tercero con un gráfico de control (ISO 7870-2). Las pruebas repiten el ejemplo del manual.
- La interacción entre pieza y persona se cuenta si su probabilidad es menor de 0,25; si no, se junta con el error.
- Límites del manual: menos del 10 % es bueno, hasta el 30 % depende de para qué y más no vale. Si se pone la tolerancia de la pieza, se
  compara con ella; si no, con lo que varían las piezas, y entonces hacen falta 5 grupos distintos.
- Cada estudio apunta cómo se hace y qué se da por supuesto. El cálculo ayuda; **si el aparato sirve lo decide una persona**, con su porqué.
  Al cerrarlo, las medidas no cambian. Si estaba mal, se anula y se ve.
- **Deriva**: la recta del error en cada punto desde el último ajuste, con tres fechas o más, y el día en que se pasaría de lo permitido.
- **Cada cuánto calibrar**: se propone otro plazo con el método 1 («escalera») de la **ILAC-G24 / OIML D 10**. La guía no dice cuánto
  cambiarlo. Aquí, si llegó mal, la mitad; si las dos últimas veces llegó por debajo del 80 % de lo permitido, la mitad más; y nunca
  después del día en que se pasaría. El plazo lo cambia una persona en la ficha, y vale desde la calibración siguiente.
- **Etiqueta con QR**: lleva el código, el nombre y la dirección. No pone si está calibrado, porque lo impreso se queda viejo; se ve al
  escanearla, y solo quien puede entrar.

## Alternativas descartadas

- **Método de medias y recorridos.** Es más fácil a mano, pero no ve si depende de quién mide qué pieza.
- **Cambiar el plazo solo.** Un aparato poco usado puede llegar bien por no usarse.
- **Prohibir medir con un aparato que «no sirve».** Puede servir para otra cosa; para eso ya está «Para qué no vale» en su ficha.

## Consecuencias

- Migración 0097: dos tablas nuevas, sin tocar los datos que ya hay.
