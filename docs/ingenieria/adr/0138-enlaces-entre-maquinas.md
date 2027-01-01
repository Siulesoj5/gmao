# ADR 0138: qué une a unas máquinas con otras

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Una máquina podía formar parte de otra, pero no había forma de decir que un compresor alimenta a una prensa. Al parar una máquina no se sabía a cuáles más afectaba.

## Decisión

- `activo_enlaces` une dos máquinas con un tipo: alimenta, depende, controla o se sustituyen. Está aparte de `padre_id`, que sigue siendo de qué forma parte.
- Se ve desde las dos y se puede apuntar desde cualquiera. «Se sustituyen» vale en los dos sentidos y se guarda una vez.
- Con los tres primeros se calcula a qué máquinas puede afectar una parada, siguiendo la cadena hasta diez pasos. Los círculos se admiten: dos máquinas se pueden alimentar entre sí.
- Solo informa. Parar una máquina no para las demás ni crea órdenes: eso lo decide una persona.
- Quitar un enlace lo deja en el historial.
- Al copiar una organización, los enlaces no se copian.

## Consecuencias

- Quien solo ve algunas máquinas ve los enlaces y los afectados entre las suyas.
