# 0105. Qué máquinas puede atender un proveedor: manda lo más concreto

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Cada máquina tenía un solo servicio técnico habitual. Al encargar un trabajo salían todos los proveedores homologados, aunque no supieran de esa máquina o no se les quisiera llamar más.

## Decisión

- De un proveedor se dice que es **preferente**, **alternativo** o que **no puede**, para una máquina, una clase de máquinas o un fabricante (con un modelo o con todos). Se puede limitar a una especialidad.
- **Manda lo más concreto**: la máquina, luego el modelo, el fabricante y la clase. Entre iguales manda lo que se dice de la especialidad y, si aún empatan, lo que excluye.
- **A quien no puede no se le pide oferta ni se le encarga la orden.** Decirlo pide el motivo. Si nadie ha dicho nada, se le puede encargar.
- En la máquina y en la orden se enseñan los que valen, con lo que se sabe: contrato, garantía, trabajos anteriores, homologación y papeles. El programa ordena, pero no elige.

## Alternativas descartadas

- **Obligar a elegir de la lista.** Hay averías que se salen de lo previsto.
- **Quitar el servicio técnico habitual de la ficha.** Se sigue usando y no estorba.

## Consecuencias

- La migración 0168 añade una tabla vacía. Las órdenes ya encargadas no cambian.
