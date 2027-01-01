# ADR 0148: repartir el coste de una orden

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Todo lo que cuesta una orden contaba en su máquina. Reparar el compresor que alimenta a tres tornos hacía parecer caro el compresor y baratos los tornos. Y el gasto no se podía ver por centro de coste, aunque cada máquina tiene el suyo.

## Decisión

- El coste de una orden se puede repartir entre máquinas o centros de coste, en tantos por ciento que **suman 100 justos**, con el motivo. Lo hace quien gestiona los costes.
- El reparto solo cambia dónde cuenta el gasto. El total del mes y del año es el mismo, así que se puede cambiar aunque el mes esté cerrado. Cada cambio queda en la auditoría con lo que había antes.
- El gasto del año se ve también por centro de coste: el de cada máquina, o el que diga el reparto.
- Los céntimos que sobran al redondear van a las partes que más habían perdido, para que la suma cuadre.

## Alternativas descartadas

- **Repartir solo según las horas de uso.** Obliga a tenerlas al día en todas las máquinas. Quien reparte puede usarlas para decidir los tantos por ciento.

## Consecuencias

- El reparto cuenta en la pantalla de costes y en lo que queda del presupuesto de cada máquina. Los indicadores y la ficha de averías siguen contando la orden en su máquina, porque miden el trabajo hecho en ella.
- Quien solo ve algunas máquinas ve la parte de las demás sin su nombre.
- El centro de coste de una máquina es el que tiene ahora, también para el gasto de antes.
