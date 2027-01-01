# 0152. La orden dice si la avería ya había pasado

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Las averías que se repiten salían en Mejora a partir de la tercera. Quien abría una orden no sabía si aquello ya se había reparado hacía poco ni si quien lo reparó respondía de ello.

## Decisión

- En una avería se dice cuántas veces había pasado en la misma máquina en los doce meses de antes, y de las cinco últimas, cuándo, cómo se arregló y quién.
- Cuenta como la misma si coincide la pieza, el tipo de fallo o lo que se nota. Se dice cuál de los tres, porque que se note lo mismo no demuestra que sea el mismo fallo.
- Es una ayuda para mirar: no enlaza órdenes, no cambia ninguna ni cambia los indicadores.
- Una reparación hecha por un proveedor puede dar garantía. Se apunta en su orden y queda como una garantía más de la máquina, desde el día en que se terminó.
- Si la avería vuelve con esa garantía en vigor el día del aviso, se dice antes que nada, para que nadie la pague dos veces.
- Reclamarla sigue donde estaba, en la orden nueva (0052).
- Quien solo ve sus órdenes no ve las anteriores. La garantía la apunta quien lleva los contratos.

## Consecuencias

- `coberturas.orden_id` dice de qué reparación sale una garantía.
