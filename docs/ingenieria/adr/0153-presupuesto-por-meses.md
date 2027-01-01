# 0153. El presupuesto del año se puede repartir por meses

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

El presupuesto de cada mes era el del año entre doce. Con una parada grande en agosto, el taller parecía ir mal en agosto y bien el resto del año, aunque fuera según lo previsto.

## Decisión

- Se dice qué parte del año toca cada mes, en tanto por ciento. Los doce suman 100. Si no se dice nada, sigue siendo a partes iguales.
- Se puede copiar de cómo se gastó el año anterior y retocarlo.
- El reparto es del año entero. Cada máquina se compara con la misma parte, porque casi ningún taller sabe repartir máquina a máquina.
- Cambiar el reparto no cambia el total. Con el presupuesto ya aprobado hay que decir por qué se cambia, y queda en la auditoría con los doce valores.
- Las gráficas, lo que tocaba llevar gastado hoy, qué máquinas gastan más deprisa y la previsión al cierre siguen el reparto.
- Se redondea lo acumulado y no cada mes, para que los doce meses sumen el presupuesto justo.

## Consecuencias

- Una tabla nueva, `presupuesto_meses`.
- La previsión al cierre sigue sin saber de paradas que no estén en el reparto.
