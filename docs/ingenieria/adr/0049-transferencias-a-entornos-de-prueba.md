# 0049. Transferencias a entornos de prueba

- Estado: Aceptada
- Fecha: 2026-12-30

## Contexto

Un entorno de prueba se creaba con una copia de los datos maestros de su organización real (ver
[0012](0012-varias-organizaciones-en-una-instalacion.md)), pero solo una vez. Lo que se daba de alta después en la real no llegaba a la prueba
salvo creando otro entorno. La copia no se simulaba, no la aprobaba nadie más, no se comprobaba después y no se podía
deshacer.

## Decisión

- **Ampliar es una transferencia** de la organización real a uno de sus entornos de prueba, nunca al revés ni a la
  prueba de otra organización.
- **Simular.** Se propone con un motivo y se calcula el manifiesto: cuántas ubicaciones, máquinas, almacenes,
  existencias, planes y puntos de medida nuevos se copiarían. No se copia nada.
- **Aprobar.** La aprueba otra persona que administre la organización real, no quien la propuso. Si lo que se
  copiaría ha cambiado desde la simulación, no se aprueba: se rechaza con motivo y se vuelve a simular.
- **Copiar solo lo nuevo.** Una ampliación copia lo que aún no tiene copia en la prueba, con lo que cuelga de ello.
  No toca lo que ya hay, ni los módulos ni los ajustes de la prueba. Cada copia queda marcada con su transferencia.
- **Conciliar.** Después se cuenta lo que hay en la prueba con la marca de la transferencia y se compara con el
  manifiesto, y se comprueba que la organización real no ha cambiado.
- **Deshacer.** Se borra de la prueba lo que copió una transferencia, mientras nadie haya trabajado con ello (órdenes,
  lecturas o movimientos de almacén) ni dependa de ello otro dato de la prueba.
- **Nada real en la prueba.** No se copian personas, órdenes, medidas, pedidos ni integraciones: en la prueba no llega
  nada que mande mensajes ni actúe sobre otros sistemas.
- Cada paso queda en la auditoría de las dos organizaciones.

## Consecuencias

- Una organización con una sola persona que la administre no puede ampliar su prueba hasta tener otra; puede crear un
  entorno de prueba nuevo, como hasta ahora.
- Se corrige de paso el recuento de la copia inicial, que contaba mal almacenes, existencias, planes y puntos.
