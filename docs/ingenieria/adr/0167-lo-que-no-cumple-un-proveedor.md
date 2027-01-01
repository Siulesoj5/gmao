# 0167. Lo que no cumple un proveedor

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Los plazos del contrato, los trabajos rechazados y los pedidos tarde estaban cada uno en su sitio. Para hablar con un proveedor había que ir orden por orden.

## Decisión

- La ficha del proveedor y la de cada contrato enseñan lo que no se ha cumplido en los últimos doce meses, con lo que se había acordado y el enlace a la orden o al pedido.
- No se apunta nada nuevo. Sale de los tiempos del proveedor, de las recepciones y de los pedidos, así que no puede decir otra cosa que ellos.
- Un plazo que no se cumple va separado de un trabajo o un material mal hecho.
- De cada cosa se ve si ya tiene su no conformidad, y si no, se abre una con el proveedor, la orden y lo acordado ya puestos. El análisis, la reclamación y el cierre siguen allí.
- Quien no puede ver las órdenes o el almacén no ve lo que sale de ellos.

## Consecuencias

- No lleva migración.
- Un proveedor sin plazos pactados no puede incumplirlos: si no hay con qué comprobarlo, se dice.
