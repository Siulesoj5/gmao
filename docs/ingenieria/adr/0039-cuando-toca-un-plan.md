# 0039. Un plan dice cuándo toca, por qué y si se cumple

- Estado: aceptada
- Fecha: 2026-12-30

## Contexto

Un plan tocaba por días o por horas de uso, pero no por las dos cosas, y siempre contaba desde el día en que se hizo. No se
podía aplazar, y si alguien cambiaba la frecuencia o lo paraba no quedaba quién fue ni por qué. Tampoco se sabía si el
preventivo se hacía a tiempo.

## Decisión

- Un plan por fecha puede llevar también unas **horas de uso**, y toca con lo que llegue antes.
- La siguiente vez cuenta **desde que se hace** o **desde el día que tocaba** (fecha fija). En fecha fija, si se pasaron
  varias, cuenta desde la última que tocaba, para no crear de golpe las atrasadas. Un plan del día 31 vuelve al 31 después de
  un mes corto.
- La **antelación** son los días antes que se crea la orden. El **margen**, los días después en los que cuenta como hecha a
  tiempo.
- **Aplazar** pide un día y un motivo, y vale solo para esa vez: al hacerla se olvida. Una inspección obligatoria no se aplaza,
  porque su fecha la pone la norma.
- La orden guarda el día que tocaba y el último para hacerla **como eran al crearla**. Con eso se cuenta lo hecho a tiempo, y
  cambiar el plan después no cambia lo que ya pasó.
- Cada alta, cambio, parada, aplazamiento o salto queda apuntado con quién, cuándo y por qué.
- De lo que toca por horas se **estima** el día, con el uso medio de la máquina en los últimos meses. Es solo una ayuda: la orden
  se crea cuando la máquina llega a las horas.

## Alternativas descartadas

- **Dos planes, uno por fecha y otro por horas.** Al hacer uno, el otro seguiría pidiendo el mismo trabajo.
- **Calcular lo hecho a tiempo con el plan de hoy.** Alargar la frecuencia convertiría en puntuales las que se hicieron tarde.

## Consecuencias

- Las órdenes de antes no guardan el día que tocaban, y no cuentan en lo hecho a tiempo.
- La fecha fija es solo para planes por fecha; por horas se cuenta siempre desde las horas a las que se hizo.
