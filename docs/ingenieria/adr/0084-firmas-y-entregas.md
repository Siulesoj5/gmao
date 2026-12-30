# 0084. Los archivos de calidad se revisan y se firman, y cada organización pide lo suyo en cada fase

- Estado: aceptada
- Fecha: 2026-12-30

## Contexto

Las fotos y los certificados de calidad ya se guardan con su huella ([ADR 0080](0080-pruebas-de-calidad.md)), pero no se sabe si alguien
los ha mirado. Y en los proyectos de mejora ([ADR 0075](0075-proyectos-de-mejora.md)) lo que hace falta para pasar de fase es igual para
todos, cuando cada empresa pide sus propias cosas.

## Decisión

- **Firma de revisión**: quien gestiona la ficha dice si el archivo vale o no. No puede ser quien lo subió. Si no vale, dice por qué.
- La firma lleva la huella SHA-256 del archivo que la persona tenía delante. Se guardan todas; se enseña la última.
- Lo firmado como válido ya no se borra. Se puede firmar aunque la ficha esté cerrada, porque no cambia nada de ella.
- Es una firma interna, con el usuario y la hora. **No es una firma electrónica cualificada** del Reglamento (UE) 910/2014.
- **Lo que se pide en cada fase**: hasta 10 cosas por fase, además de lo que ya pide el programa, que no se puede quitar. Vale para todos
  los proyectos en marcha. Cada entrega dice qué es o dónde está, y en otra vuelta se pide otra vez.
- Los proyectos llevan ahora sus archivos. Los sube quien lleva el proyecto.

## Alternativas descartadas

- **Exigir la firma para cerrar.** Un taller pequeño puede no tener otra persona que lo revise.
- **Poder quitar lo que pide el programa.** Sin punto de partida ni medida final no se sabe si se ha mejorado.

## Consecuencias

- Migración 0098: tres tablas nuevas, sin tocar los datos que ya hay.
