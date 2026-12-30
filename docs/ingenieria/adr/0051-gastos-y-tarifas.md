# 0051. Los gastos sin orden se apuntan aparte, y cada orden guarda lo que costaba la hora

- Estado: aceptada
- Fecha: 2026-12-30

## Contexto

En los costes solo entraban las órdenes terminadas. Las cuotas de los contratos, una factura suelta o un abono no salían en
ningún sitio. Además, la mano de obra se calculaba con lo que cuesta hoy la hora de cada persona: al subirla, cambiaba lo ya
gastado en años cerrados.

## Decisión

- Hay una lista de **gastos sin orden**, de una máquina o de todo el taller. Se suman en el mes de su fecha. No se cambian ni
  se borran: se anulan diciendo por qué.
- Las **cuotas se apuntan solas** el día en que tocan, a partes iguales entre las máquinas del contrato. Los céntimos que
  sobran van a las primeras, así que las partes siempre suman la cuota. El importe queda fijado: cambiar la cuota del
  contrato no toca las anteriores.
- Si un contrato se escribe tarde, se recuperan las cuotas del año en que se escribió. Las de años anteriores no, porque
  cambiarían cuentas ya cerradas.
- El dinero que vuelve (abonos, garantías) **se da aparte**. Restarlo de lo gastado haría parecer barata una máquina que falla
  mucho.
- «Lo que queda por gastar» es el presupuesto menos lo gastado, las cuotas que faltan y los trabajos de proveedores sin
  terminar que ya se pueden hacer, más lo que ha vuelto.
- La previsión al cierre estira solo lo que no son cuotas. Estirar una cuota anual pagada en enero la contaría doce veces.
- Cada parte de horas, y cada orden al terminarla, **guarda lo que costaba la hora** ese día. Si entonces no se sabía, se usa
  la de ahora y se enseña la orden entre las que tienen datos sin completar.

## Alternativas descartadas

- **Crear una orden por cada cuota.** Llenaría el historial de la máquina de trabajos que nadie ha hecho.
- **Calcular las cuotas al vuelo.** Cambiar o terminar un contrato alteraría los meses pasados.
- **Un historial de tarifas por persona.** Más tablas y pantallas para llegar al mismo número.

## Consecuencias

- A lo que ya estaba terminado se le pone la tarifa de hoy, porque no se sabe cuál había.
- Pagar la factura de una cuota no la confirma: el programa supone que se paga. Si no se cobra, se anula.
