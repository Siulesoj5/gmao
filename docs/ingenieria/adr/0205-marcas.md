# 0205. Las marcas de las máquinas y los repuestos

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

La marca se escribía a mano en cada ficha. La misma salía de varias formas, no se sabía quién la vendía o la reparaba, y si una empresa compraba otra no quedaba dicho en ningún sitio.

## Decisión

- Hay una ficha por marca, común a toda la instalación, con todas las formas de escribirla, la empresa que la fabrica y los proveedores que la fabrican, la venden, la representan o la reparan, con sus fechas.
- Las fichas de máquinas, repuestos, modelos y documentos siguen guardando el texto que se escribió. De qué marca son se sabe por cualquiera de sus nombres, sin tildes, mayúsculas ni signos.
- Al apuntar una máquina o un repuesto se proponen las marcas con ficha. Si se escribe de otra forma conocida, se queda el nombre de su ficha.
- Las escritas que aún no tienen ficha salen aparte, para apuntarlas o decir que son otra forma de escribir una que ya está.
- Al juntar dos, los nombres y los proveedores pasan a la que queda. La otra se guarda fuera de uso y dice cuál se usa ahora.

## Consecuencias

- Juntar marcas no cambia ninguna ficha ni ningún documento antiguo.
- El buscador general encuentra una máquina o un repuesto por el nombre de ahora y por los de antes.
