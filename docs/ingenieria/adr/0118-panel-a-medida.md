# 0118. Panel a medida

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

«Mi resumen» era igual para todos, salvo lo que quitaban los permisos. A un almacenero y a un jefe de taller no les sirve ver lo mismo al entrar.

## Decisión

- «Mi resumen» se compone de piezas de una lista cerrada (`apps/server/src/features/inicio/domain/panel.ts`). Cada una dice qué permiso y qué módulo hace falta. El servidor quita las que la persona no puede ver, y los datos de cada pieza los da su ruta de siempre, que vuelve a comprobar el permiso.
- La organización prepara paneles para todos o para un perfil. Manda el de la organización más cercana y, dentro de ella, el del perfil sobre el de todos. Sin ninguno, sale el de siempre.
- Cada cambio de un panel de la organización es una versión nueva y no se ve hasta que se publica. Volver atrás es publicar una versión de antes. Solo hay uno publicado por perfil.
- Una pieza se puede poner fija: cada persona la puede mover, pero no quitar.
- Cada persona puede tener hasta 10 paneles suyos en cada organización y elige cuál se abre. Volver al de la organización no borra los suyos.
- Hay paneles ya pensados para almacén, compras, calidad, planificación y administración. Son un punto de partida al hacer un panel: ponen sus piezas, sin las que la persona no puede ver, y desde ahí se cambia. No son un perfil ni dan permisos.
- La prueba de cómo queda enseña los datos de quien la mira, nunca los de otra persona. Además dice qué piezas no le saldrán a ese perfil.

## Consecuencias

- Es solo presentación: no da ni quita permisos, como la personalización del menú (ADR 0202).
- Una pieza nueva del programa no sale sola en los paneles que ya están hechos: hay que añadirla.
- El periodo de los indicadores de cada pieza es fijo.
