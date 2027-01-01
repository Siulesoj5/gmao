# 0104. Sin los papeles obligatorios en regla no se confirma una visita

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Antes de que alguien de fuera trabaje en el taller hay que comprobar los papeles de su empresa y los suyos (seguro, formación, aptitud para el trabajo…). El artículo 24 de la Ley 31/1995 y el Real Decreto 171/2004 obligan a coordinarse. El programa solo sabía si el proveedor estaba homologado.

## Decisión

- **Cada organización dice qué pide**, a la empresa o a cada persona, y qué es obligatorio. El programa no trae ninguna lista: qué hace falta lo decide quien lleva la prevención.
- **Un papel apuntado no cuenta hasta que alguien dice que vale.** El que había sigue valiendo mientras tanto. Uno caducado deja de contar solo.
- **Sin lo obligatorio, la visita no se confirma**, y no hay forma de saltárselo. Se mira para el día de la visita, no para hoy. Si falta después de confirmarla, se avisa en la orden y en el plan, pero se puede apuntar que vino: lo que pasó se escribe tal como fue.
- **De las personas solo se guarda el nombre y a qué vienen.** Ni documento de identidad ni datos de salud: de una aptitud médica solo si vale y hasta cuándo. Se pueden borrar del todo.
- A una persona se le puede quitar el permiso para venir, con su motivo.
- Treinta días antes de que caduque un papel se avisa a quien planifica.

## Alternativas descartadas

- **Requisitos distintos por zona o por máquina.** Por ahora se pide lo mismo en toda la organización.
- **Conectarse a una plataforma de coordinación.** Cada cliente usa la suya.

## Consecuencias

- La migración 0167 añade cuatro tablas. Mientras no se pida ningún papel, nada cambia.
- Que el programa diga que alguien está en regla no abre ninguna puerta ni sustituye el control de la entrada.
