# 0126. El expediente de una orden cerrada

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Lo que se hizo en una orden estaba repartido por su ficha: los pasos, las revisiones de los documentos, el material, los controles y los archivos. Para enseñarlo en una auditoría había que juntarlo a mano, y no se podía saber si algo se había tocado después de cerrarla.

## Decisión

- Una página junta todo lo de una orden, para imprimirla, guardarla en PDF o bajarla a una hoja de cálculo.
- Al cerrar la orden se guarda la huella (SHA-256) de cada apartado. Al abrir el expediente se calcula otra vez y se dice qué apartados han cambiado.
- La huella sale de lo que se guardó, con los números de las personas y las máquinas. Que alguien cambie de nombre no la cambia.
- Una orden cerrada se aclara o se corrige añadiendo una nota, con quién y cuándo. Lo que se apuntó no se toca y la nota no se borra.
- No lleva costes ni los mensajes con quien avisó.

## Consecuencias

- La huella avisa de un cambio, no lo impide, y no es una firma con valor legal. Quien pueda escribir en la base de datos podría cambiar también la huella.
- Las órdenes cerradas antes de esto no tienen huella, y la página lo dice.
- Devolver material al almacén o subir una foto después de cerrarla sale como cambio. Es lo que se busca.
- Cambiar lo que entra en un apartado obliga a subir su versión, y las huellas de antes dejan de compararse.
