# 0181. Juntar repuestos repetidos sin reescribir lo cerrado

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

El aviso del ADR 0180 evita repetidos nuevos, pero no arregla los que ya están. Uno repetido aparece en existencias, listas de piezas, reservas, pedidos, órdenes cerradas y cierres de costes.

## Decisión

- Se elige cuál se queda, se ve antes lo que pasaría y se dice por qué son el mismo. Nunca se juntan solos.
- Pasa lo que está vivo: existencias, lotes, listas de piezas, reservas y salidas de las órdenes abiertas, pedidos sin recibir, solicitudes, entregas y proveedores.
- Lo cerrado no se toca. Las órdenes cerradas están selladas con el código que se usó, y cambiarlo rompería el sello. El que se quita queda de baja, con su historia, y su ficha dice cuál es ahora.
- Las existencias pasan con dos movimientos contrarios por almacén y lote, así que las cuentas de los dos siguen cuadrando. El precio medio es el ponderado de los dos.
- Lo impiden las diferencias que harían falsas las cuentas: otra unidad, otra clase, otra talla, lotes que no coinciden, existencias en negativo o un recuento abierto.
- El catálogo es de todas las organizaciones: lo hace quien cuida los catálogos comunes y nunca desde un entorno de prueba.

## Consecuencias

- No se deshace con un botón. Queda apuntado quién, cuándo, por qué, qué pasó de uno a otro y los dos precios.
- El consumo de órdenes cerradas sigue en el que se quitó: el previsto del que queda tarda un año en tenerlo todo.
- Donde estaban los dos a la vez se queda la cantidad del que queda, y se avisa antes para mirarlo.
