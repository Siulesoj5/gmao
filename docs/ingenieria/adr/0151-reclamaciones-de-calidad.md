# 0151. Las reclamaciones se apuntan en la no conformidad

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Una no conformidad podía decir que venía de un cliente o de un proveedor, pero no qué reclamaba cada uno, hasta cuándo había para contestar ni qué se contestó.

## Decisión

- Se apuntan dentro de la no conformidad, tanto las que llegan de un cliente como las que se hacen a un proveedor. No hay una pantalla ni un expediente aparte.
- El cliente se escribe a mano. El programa no lleva una lista de clientes ni sus datos de contacto. El proveedor sí sale de la lista.
- Cada una lleva qué se reclama, la fecha, la referencia del otro y, si lo hay, el plazo. Al contestar se dice si se acepta, en parte o no, y qué se contestó.
- Una contestada no se cambia. Si vuelven a reclamar, se apunta otra.
- No se puede cerrar la no conformidad mientras quede alguna sin contestar.
- El día que acaba el plazo se avisa una vez a quien la lleva, o a quien planifica si no la lleva nadie.
- Las que van por la garantía o el contrato de una máquina siguen en su orden (0052), porque ahí está el dinero que devuelven. La pantalla lo recuerda.
- Las apunta quien planifica.

## Consecuencias

- Una tabla nueva, `no_conformidad_reclamaciones`.
- Si una no conformidad resulta repetida, sus reclamaciones pasan a la que se queda.
