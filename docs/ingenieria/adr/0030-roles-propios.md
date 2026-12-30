# 0030. Roles propios de cada organización a partir de los roles del programa

- Estado: Aceptada
- Fecha: 2026-12-28

## Contexto

Los permisos salen de siete roles fijos (ADR 0012), de los permisos propios de cada persona y de los alcances de
administración. Una organización que quiere «un técnico que no saca repuestos pero ve los costes» tenía que poner los
mismos permisos propios, uno a uno, a cada persona, y nada recordaba que era una figura. Cambiar los roles del programa
no es una salida: son comunes a todas las organizaciones.

## Decisión

- **Rol propio = plantilla + cambios.** `roles_propios` guarda el nombre, la organización y la plantilla (uno de los
  roles del programa salvo el soporte y la plataforma); `rol_propio_permisos`, lo que añade (`concedido = 1`) o quita
  (`0`). Lo que da es la plantilla sin lo quitado y con lo añadido.
- **De la organización y de las de debajo.** Lo ven y lo dan la organización y las que cuelgan de ella; solo se cambia
  en la organización donde se creó. Cambiarlo no cambia la plantilla (que está en el código) ni el rol de otra
  organización, aunque se llame igual.
- **En la relación.** `relaciones.rol_propio_id` dice el rol propio de la persona en esa organización; el rol de la
  relación pasa a ser su plantilla, así lo que mira el rol (a quién se asignan órdenes, qué ve un operador) sigue
  funcionando. Cambiar el rol del programa quita el rol propio. Solo cuenta si está activo y su plantilla es el rol de
  la relación; desactivado, la persona vuelve a la plantilla.
- **Sin escalar.** Lo crea y lo da quien gestiona las personas. No se añade un permiso que no se tiene, ni se da un
  rol que incluye algo que no se tiene; los permisos centrales no se añaden (se dan con un alcance). Nadie se da un
  rol propio a sí mismo.
- **Se evalúa en el mismo sitio.** `evaluarPermisos` recibe el rol propio y lo apunta como origen (`rol_propio`), y una
  prohibición sigue mandando sobre él. Los avisos que van «a quien tiene el permiso» miran también lo que añade o
  quita el rol propio.
- **Auditado.** Crear, cambiar y borrar queda en la auditoría con lo de antes y lo de después. Quitar permisos o
  desactivar un rol que tiene alguien pide motivo y avisa a quien gestiona las personas. Un rol que tiene alguien no
  se borra.

## Alternativas

- **Roles libres sin plantilla.** Más flexibles, pero el código mira el rol en sitios (asignar órdenes, qué ve un
  operador) que no se pueden deducir de una lista de permisos.
- **Permisos propios por persona.** Ya existen y siguen valiendo para casos sueltos, pero no dan nombre a la figura ni
  cambian a la vez a todas las personas que la tienen.

## Consecuencias

- Las personas y la simulación de permisos dicen el rol propio de cada una.
- Un rol propio de una organización de encima se puede dar pero no cambiar desde abajo: el que quiera otro, crea el
  suyo.
