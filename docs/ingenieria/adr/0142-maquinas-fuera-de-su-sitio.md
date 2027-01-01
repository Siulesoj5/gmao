# ADR 0142: máquinas fuera de su sitio

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Cada máquina tiene una ubicación, que es su sitio. Un equipo móvil, uno prestado o uno que está en el taller del fabricante no está ahí, y el programa no lo sabía. Cambiar la ubicación no vale: el sitio sigue siendo suyo y va a volver.

## Decisión

- Una salida dice por qué, dónde está, quién responde de ella (alguien de la casa o un proveedor), desde cuándo y, si se sabe, cuándo vuelve. Una máquina solo puede tener una salida sin volver.
- La ubicación no cambia al salir ni al volver. Si se queda en el sitio nuevo, es un traslado, que ya existe.
- Al volver se dice si vuelve bien o le pasa algo. El programa no abre la avería solo: la ofrece.
- No para la máquina ni sus planes. Un grupo electrógeno en otra obra sigue trabajando y sigue necesitando su revisión.
- En las órdenes abiertas de la máquina se ve dónde está. Las que tenían que haber vuelto se avisan una vez por cada fecha.

## Consecuencias

- Las salidas no se borran: son la historia de dónde ha estado.
- En un inventario, una máquina fuera sigue saliendo en su sitio y se apunta que no está.
