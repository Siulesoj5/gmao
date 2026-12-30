# 0063. Restaurar una sola organización, en una base de pruebas aparte

- Estado: Aceptada
- Fecha: 2026-12-30

## Contexto

Las copias son de la instalación entera ([0025](0025-copias-de-seguridad.md)) y solo se restauran enteras en una base de
datos vacía. Si una organización pierde o estropea datos, no había forma de ver cómo estaba sin restaurar las de todas,
con los datos personales de todas.

Restaurar una organización encima de producción es otra cosa: comparte personas y catálogos con las demás y habrá
cambiado desde la copia, así que pisaría trabajo real. Eso no se hace.

## Decisión

- `npm run copia -- restaurar <copia> --destino <base vacía> --organizacion <id>` restaura solo esa organización.
- **Solo en pruebas.** Con `--organizacion` el destino tiene que ser de pruebas (`--entorno-destino prueba` en una
  base de Cloudflare). Se comprueba antes de tocar nada. Lo restaurado queda marcado como de pruebas
  ([0061](0061-aviso-de-copias-y-entorno.md)).
- **Conjunto coherente** (`extraerOrganizacion`): la organización y las que dependen de ella con todos sus datos; de
  las de arriba, solo la configuración que hereda, sus derechos de uso y quién la administra; y los catálogos comunes.
  Lo que apunta a otra organización se quita si la referencia es obligatoria y se deja vacío si es opcional, hasta que
  no quede nada suelto. Los archivos adjuntos van con su ficha.
- **Personas de fuera.** Las que aparecen en lo que queda (quien aprobó un gasto, quien administra desde arriba) se
  quedan sin nombre, correo, teléfono ni contraseña, de baja y sin sus avisos ni su segundo factor. Las demás no se
  llevan.
- **Validación.** Al final todas las relaciones tienen que cuadrar y la base de datos tiene que estar sana; si no,
  falla antes de cargar nada. Después de cargar, se compara el destino con lo preparado, tabla a tabla.
- **Registro.** Queda en la auditoría de lo restaurado (`copia.restaurada_organizacion`), en `registro.jsonl` y, si el
  programa de copias informa, en Configuración.
- Los registros que no se borran (la auditoría y otros) se protegen con disparadores: se quitan solo mientras se
  separa la organización, en memoria, y se vuelven a poner.

## Alternativas descartadas

- **Restaurar encima de producción.** Pisaría lo hecho desde la copia y lo que comparte con otras organizaciones; un
  fallo perdería datos reales.

## Consecuencias

- Recuperar datos en producción sigue siendo a mano: se mira en la base de pruebas cómo estaba y se corrige en la real.
- Quien tiene la clave de las copias y acceso a Cloudflare puede hacerlo: la autorización es esa, más `--confirmar` en
  Cloudflare.
