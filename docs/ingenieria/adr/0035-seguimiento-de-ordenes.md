# 0035. Una orden dice por qué se paró, con qué documentos se hizo y dónde sigue lo pendiente

- Estado: aceptada
- Fecha: 2026-12-30

## Contexto

Poner una orden en espera no decía a qué se esperaba. Si quedaba una tarea sin hacer, la orden no se podía terminar aunque
la máquina ya trabajara. Y no constaba con qué revisión del manual se había hecho el trabajo.

## Decisión

- Poner en espera pide un **motivo** de una lista corta. Se guarda cada espera con su principio y su fin. Cancelar pide
  explicarlo.
- Quien planifica puede **dejar lo pendiente para otra orden**. Las tareas sin marcar se copian a la nueva y en la primera
  quedan como «no aplica», con el número de la otra. Las dos quedan enlazadas.
- Lo que continúa una avería **no es otra avería**: no cuenta en los fallos, en el MTBF ni en las que se repiten. Tampoco
  hereda la máquina parada. Si la máquina sigue sin poder trabajar, la primera orden no ha terminado.
- Al empezar se guarda la **revisión que vale ese día** de cada documento de la máquina, de su clase o de toda la
  organización. Si después sale otra, la orden lo dice, pero conserva la suya.
- Una organización puede pedir que el trabajo lo **valide alguien que no ha trabajado en él**. Viene apagado, porque en un
  taller con un solo responsable nadie podría cerrar.

## Alternativas descartadas

- **Terminar con tareas sin marcar.** No quedaría claro si se olvidaron o si se harán después.

## Consecuencias

- Las órdenes empezadas antes de este cambio no tienen documentos ni motivos de espera, y no se inventan.
