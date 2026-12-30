# 0052. Ofertas, tiempos y reclamaciones se apuntan en la orden

- Estado: aceptada
- Fecha: 2026-12-30

## Contexto

Al encargar un trabajo fuera solo se apuntaba el proveedor y su presupuesto. No quedaba a quién más se le preguntó, si llegó
cuando decía el contrato ni qué contestó a una reclamación en garantía.

## Decisión

- Las tres cosas viven **en la orden**, porque todas tratan de un trabajo concreto.
- **Ofertas.** Se piden a proveedores homologados. Si uno cambia la suya, la anterior se guarda. Elegir una pone su proveedor
  y su precio en la orden, y el gasto se aprueba como cualquier otro: elegir no es autorizar el pago. Hay que explicar la
  elección si solo hay una, si no es la más barata o si deja algo fuera.
- **Tiempos.** El contrato dice en cuántas horas llega el proveedor y en cuántas lo resuelve. Se copian a la orden al
  avisarle, así que cambiar el contrato no toca lo anterior. Lo que ha esperado por nosotros se descuenta con su motivo, y el
  tiempo entero se sigue viendo.
- **Reclamaciones.** Una a la vez por orden, contra el contrato o la garantía que se decidió usar. Si devuelven dinero, entra
  en los costes como dinero que vuelve; la cierra quien lleva los costes.
- El programa **no manda nada** al proveedor: apunta lo que hace una persona.
- Se avisa si una reclamación lleva 15 días sin respuesta o si el proveedor se pasa de las horas pactadas.

## Alternativas descartadas

- **Puntuar las ofertas con pesos.** Da un número que parece exacto y esconde lo que cada una deja fuera.
- **Contar solo horas laborables.** Hace falta un calendario por proveedor. De momento son horas seguidas y la pantalla lo
  dice.

## Consecuencias

- La ficha del proveedor enseña qué parte de los plazos pactados cumple.
- Los importes de las ofertas solo los ve quien planifica, quien aprueba gastos o quien ve los costes.
