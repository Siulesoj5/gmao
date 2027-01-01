# 0206. Los gastos de todas, repartidos entre las máquinas

- Estado: aceptada
- Fecha: 2027-01-02

## Contexto

La luz, el compresor o un contrato general no son de ninguna máquina. En el coste de cada una no salían, así que ninguna enseñaba lo que cuesta con todo.

## Decisión

- Los gastos sin máquina de cada año se reparten a partes iguales, según lo gastado en cada una, lo que vale, sus horas, sus piezas o unos números puestos a mano (metros, potencia).
- Se reparte al céntimo: a cada una se le redondea hacia abajo y los céntimos que sobran van a las que más habían perdido. La suma es siempre el gasto.
- Cada reparto se guarda entero, con quién, cuándo y por qué. Vale el último y los anteriores no se tocan. Si después cambia lo gastado, se avisa.
- Entran las máquinas que no están de baja. A la que no tiene el dato elegido no le toca nada.
- Hace falta ver todas las máquinas.

## Consecuencias

- Es solo una cuenta: no cambia ningún gasto, ni el presupuesto, ni el coste directo de cada máquina.
