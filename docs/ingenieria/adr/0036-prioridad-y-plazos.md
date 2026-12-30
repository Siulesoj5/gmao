# 0036. La prioridad de una avería sale de su gravedad y su urgencia, y cada organización pone sus plazos

- Estado: aceptada
- Fecha: 2026-12-30

## Contexto

La prioridad salía de si la máquina estaba parada, y se cambiaba sin decir por qué. Nada avisaba de que un aviso llevaba
días sin mirar.

## Decisión

- Quien planifica evalúa la **gravedad** y la **urgencia** de la avería, y una tabla de cada organización **propone** la
  prioridad. Lo que no se ha evaluado queda «sin evaluar»: no se toma por leve.
- Poner otra prioridad pide explicarlo, y también bajarla o quitar un peligro declarado. Los cambios se guardan. La
  criticidad de la máquina no cambia por una avería.
- Quien avisa puede decir que hay **peligro**. La avería entra como urgente, avisa a quien planifica y la pantalla recuerda
  avisar de palabra. El programa no sustituye a las normas de emergencia.
- Hay tres plazos: mirar el aviso, empezar y resolver. **El programa no trae ninguno puesto**: los pone quien administra, y
  las organizaciones de debajo los heredan mientras no pongan los suyos.
- Cada cambio es una versión nueva y las averías guardan la fecha que les tocó. Si cambia la prioridad, los plazos se
  vuelven a calcular desde que se avisó. El que ya se había pasado se conserva y se sigue viendo.
- Si un plazo se cumplió sale del estado y las fechas de la orden, no se guarda aparte. Así, al deshacer un cambio o devolver
  un parte vuelve a contar.
- La tarea de cada hora avisa cuando queda la cuarta parte del plazo, cuando se pasa y, un día después, a quien administra.

## Alternativas descartadas

- **Traer plazos puestos.** Los de otra empresa no valen aquí y darían avisos falsos.
- **Parar el plazo mientras la orden está en espera.** El tiempo en espera ya se ve en la orden, y pararlo escondería lo que
  de verdad ha tardado.

## Consecuencias

- Las horas se cuentan seguidas, también de noche y en festivo. Desde [0056](0056-calendario-laboral.md) se puede contar solo el horario del taller necesita un calendario
  laboral.
- El aviso puede llegar hasta una hora después de pasarse el plazo.
- Las averías de antes no tienen plazos.
