# 0190. Repuestos equivalentes dados por buenos

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Dos repuestos se apuntaban como equivalentes sin más: siempre en los dos sentidos, en cualquier máquina y sin decir quién lo había comprobado. Solo se veían en la lista de compra, no cuando una orden se quedaba sin la pieza.

## Decisión

- Cada pareja dice en qué sentido sirve, con qué condiciones, en qué máquinas y hasta cuándo.
- Quien lleva el almacén la propone y quien lleva las tablas comunes la da por buena o la rechaza. Si la propone quien puede decidir, vale al guardarla. Cambiarla obliga a decidir otra vez.
- Solo se ofrecen las que valen ese día. En la lista de compra salen con sus condiciones. En una orden sin terminar, cuando no hay bastante de lo reservado, se ofrecen las que valen para esa máquina y cubren lo que falta.
- Cambiar una pieza por otra es una decisión de quien planifica: ve las condiciones y las acepta. Si entretanto han cambiado, no se guarda. La reserva dice en lugar de cuál va.
- Una pareja puede dejar de valer, con su motivo. Lo gastado y lo reservado no se tocan. Antes se dice qué órdenes abiertas la están usando.
- Las que ya había se dieron por buenas al ponerlas y siguen valiendo, sin condiciones.

## Consecuencias

- Solo se cambia la pieza entera que falta, no una parte de cada.
- Los dos repuestos tienen que contarse en la misma unidad.
- De cada pareja se guarda cómo está ahora; lo anterior queda en el registro de actividad.
