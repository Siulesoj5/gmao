# 0133. Una orden se acuerda firme o con condición, y lo que no es seguro no se acuerda

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Al acordar la semana ([ADR 0091](0091-semana-acordada.md)) solo se pedía persona y horas. Una orden lista y otra sin material contaban igual, y se podía prometer un trabajo que no era seguro o que esa persona no podía hacer.

## Decisión

Lo que le falta a una orden se reparte en tres:

- **Impide**: algo de seguridad sin resolver, o que a quien la tiene le falte ese día algo obligatorio para la máquina. No se acuerda ni se empieza, por mucha prisa que corra.
- **Condiciona**: material, permiso de trabajo, gasto, visita del proveedor u otra cosa que la frena. Se acuerda **con condición**: quién lo sigue, qué día se mira y qué pasa si no llega. Ese día se avisa a quien lo sigue.
- **Conviene mirarlo**: plazos que se pasan, jornadas que no dan, varias personas en la misma máquina y recuentos del almacén. No para nada; los plazos y las jornadas piden decir por qué.

Lo que no se sabe cuenta como que falta: sin fecha de llegada del material no hay orden firme. Lo obligatorio se mira **para el día en que toca**, no para hoy: un papel que caduca antes ya no vale.

## Alternativas descartadas

- **Que cada organización elija qué impide.** La seguridad no es una preferencia.
- **No contar las condicionadas en el cumplimiento.** Poner condición a todo mejoraría el resultado. Cuentan igual y se ven aparte.
- **Dejar fuera de lo acordado las que no se pueden.** Se quedarían puestas en la semana sin que nadie lo notara.

## Consecuencias

- Migración 0195: cuatro columnas en lo acordado de cada orden. Lo que se acordó antes no dice si era firme.
- El programa solo mira lo que tiene apuntado. Que no falte nada no quiere decir que no pueda surgir algo.
