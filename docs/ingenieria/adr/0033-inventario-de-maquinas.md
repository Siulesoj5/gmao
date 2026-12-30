# 0033. El inventario apunta lo que se ve y no cambia nada hasta que alguien lo decide

- Estado: aceptada
- Fecha: 2026-12-30

## Contexto

Las máquinas se mueven y el programa no se entera. Hacía falta una forma de recorrer el taller y comparar.

## Decisión

- Al empezar se guarda qué máquinas en uso debería haber y dónde. Lo que cambie después no altera esa lista.
- Cada máquina se apunta con su código, uno antiguo o su etiqueta QR: en su sitio, en otro sitio o no está. Una que aparece
  sin esperarse también se apunta.
- **Sin mirar no es perdida**: son cuentas distintas en todas partes.
- Lo que no cuadra lo resuelve quien puede cambiar máquinas: trasladarla, investigarlo, proponer la baja o dejarlo como está.
  Solo el traslado cambia la máquina, y queda en su vida ([ADR 0026](0026-vida-de-las-maquinas.md)). La baja se propone
  aquí y se da en la ficha, con sus comprobaciones.
- Se cierra con todo resuelto. Si quedan máquinas sin mirar, hay que explicarlo. Se puede volver a abrir con un motivo.

## Alternativas descartadas

- **Corregir la ubicación al apuntar.** Un error al leer una etiqueta movería una máquina sin que nadie lo viera.

## Consecuencias

- Volver a apuntar una máquina sustituye lo anterior y borra la decisión, para que se tome otra vez.
- Necesita conexión: todavía no se puede hacer sin red.
