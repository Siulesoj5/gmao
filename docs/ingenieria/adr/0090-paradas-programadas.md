# 0090. Una parada programada tiene trabajos que dependen unos de otros y fechas acordadas que no cambian

- Estado: aceptada
- Fecha: 2026-12-31

## Contexto

El plan semanal reparte órdenes sueltas por días y personas. No sirve para una parada de varios días con muchos trabajos, en la que importa
qué va antes de qué, si cabe todo y qué no se puede retrasar.

## Decisión

- Una **parada** reúne máquinas, un horario y trabajos en cuatro fases: preparación, intervención, pruebas y vuelta al servicio. Un
  trabajo puede ser una orden o algo sin orden. Con 0 horas es un hito.
- Los trabajos dependen unos de otros con las cuatro relaciones habituales, con horas de por medio. El programa calcula el **camino
  crítico** (CPM; Kelley y Walker, 1959) y la holgura total y libre.
- Si no está claro cuánto lleva un trabajo, se dan tres duraciones y se usa la media de **PERT** (Malcolm y otros, 1959). La desviación
  solo se enseña cuando hay un único camino crítico, y no se da ninguna probabilidad.
- **Al acordarla se guardan las fechas** de cada trabajo y no se cambian. Si el plan cambia se acuerdan otras, y quedan las dos.
- Una parada acordada sale como ventana en el plan semanal. Un botón lleva los días a las órdenes: no pasa solo.
- Un trabajo con orden está hecho cuando lo está la orden. Terminar la parada no cierra ninguna.

## Alternativas descartadas

- **Repartir a la gente automáticamente.** El cálculo no sabe cuánta gente hay. Avisa si una persona tiene dos trabajos a la vez.
- **Mover las órdenes al mover un trabajo.** Quien tiene la orden vería cambiar su día cada vez que se prueba algo.
- **Seguir los turnos de cada persona.** La parada tiene su propio horario, que casi nunca es el normal. No mira los festivos.

## Consecuencias

- Migración 0154: siete tablas nuevas y una columna en las ventanas de parada.
- Las fechas de la parada son del reloj del centro. Las reales las pone el servidor en hora universal y la pantalla las convierte.
