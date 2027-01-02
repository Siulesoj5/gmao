# 0209. Material de otras empresas

- Estado: aceptada
- Fecha: 2027-01-02

## Contexto

Un almacén puede guardar material de otra empresa, pero se gastaba como el propio: no constaba si su dueño lo dejaba, hasta cuánto ni hasta cuándo. Tampoco había forma de que pasara a ser nuestro.

## Decisión

- Lo de un almacén de terceros no sale para una orden, una persona o un maletín sin un permiso de su dueño. Lo que está en consigna sale siempre, porque para eso se deja.
- El permiso dice de qué repuesto o de todo, cuánto como mucho, en qué máquina, desde cuándo y hasta cuándo, con qué contrato y en qué documento consta. Se usa el más concreto en el que cabe todo lo que sale, y el movimiento guarda cuál fue.
- Lo devuelto vuelve a contar en el permiso con el que salió. Un permiso retirado deja de valer, pero lo gastado se queda como está.
- Cambiar de dueño es un paso aparte: sale del almacén de uno y entra en el del otro, con precio, causa y documento. Al pasar a ser nuestro cuenta en el precio medio, sobre las existencias propias.
- Un almacén con material no cambia de tipo ni de propietario al editarlo.
- Se avisa quince días antes de que se acabe un permiso si queda material.

## Consecuencias

- Los almacenes de terceros que ya se usan necesitan su permiso antes de la siguiente salida.
- El precio acordado queda en el cambio de dueño. No crea un gasto ni una factura.
