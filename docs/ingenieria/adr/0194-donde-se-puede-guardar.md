# 0194. Dónde se puede guardar cada cosa

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Una correa se estropea con el calor, una pila con el frío, y un disolvente no puede estar junto a una botella de oxígeno. El programa dejaba meter cualquier cosa en cualquier almacén.

## Decisión

- De cada repuesto se puede decir entre qué temperaturas se guarda y qué peligros tiene, con las clases del etiquetado de productos químicos (Reglamento (CE) 1272/2008). De cada almacén, a qué temperaturas está y para qué peligros está preparado. De cada sitio, cuánto cabe.
- Se mira al apuntar una entrada, al recibir un pedido y al trasladar. Si no es su sitio, se avisa antes de guardar y hay que decir por qué se deja ahí. El motivo queda en el movimiento.
- Un producto peligroso no entra en un almacén que no está preparado para él, ni diciendo por qué. Para eso hay que cambiar el almacén, que es cosa de quien lleva los datos maestros.
- Qué peligros pueden ir juntos lo decide cada empresa al decir para qué está preparado cada almacén. El programa no trae una tabla de incompatibilidades: depende del producto concreto, y eso lo dice su ficha de seguridad en los apartados 7 y 10.
- Lo que ya estaba guardado donde no debería se ve en la página de Repuestos.

## Consecuencias

- Sin decir nada de una cosa no se mira nada: todo sigue como antes.
- Lo que vuelve de una orden, de una persona o de una reparación no se mira: vuelve al sitio del que salió. Un recuento tampoco, porque apunta lo que hay.
- Si cambia la temperatura de un almacén, lo que ya estaba dentro sale en la lista, pero no se mueve solo.
