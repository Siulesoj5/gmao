# 0027. La criticidad de una máquina se evalúa con criterios

- Estado: aceptada
- Fecha: 2026-12-28

## Contexto

La criticidad era una letra (A, B o C) puesta a mano, sin decir por qué ni quién. Dos personas podían poner letras distintas a
la misma máquina, y una consecuencia grave para la seguridad pesaba lo mismo que lo demás.

## Decisión

- Cada criterio (seguridad, medio ambiente, producción, calidad, coste y falta de alternativa) se puntúa de 1 a 5 y se hace
  la **media ponderada**. De ella sale el nivel: baja, media, alta o crítica.
- Un criterio puede tener **veto**: desde esos puntos la máquina es crítica, diga lo que diga la media. La seguridad de las
  personas lo tiene siempre.
- Los pesos, los límites y los vetos los decide cada organización, y son un convenio suyo: ninguna norma los fija. Cada cambio
  es una versión nueva, con su motivo, y la evaluación guarda los criterios con los que se hizo.
- Hay que puntuar todos los criterios y decir en qué se basa. Lo que no se sabe no se da por bueno.
- La letra de la ficha sale del nivel: crítica y alta son A, media es B y baja es C. Una máquina evaluada no se cambia de
  letra a mano. Las que no se han evaluado conservan la suya y la ficha lo dice.

## Alternativas descartadas

- **Quitar la letra.** La usan las listas, la importación, la matriz de averías y el plan de trabajo.
- **Volver a calcular lo evaluado al cambiar los pesos.** Cambiaría decisiones ya tomadas sin que nadie las revisara.

## Consecuencias

- La criticidad dice cuánto importa la máquina, no lo urgente que es una avería: la prioridad de la orden sigue siendo otra
  cosa.
- La fecha de revisión se guarda y se enseña, pero todavía no avisa.
