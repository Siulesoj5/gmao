# 0202. Personalizar la interfaz por niveles: global, organización, unidad, perfil y persona

- Estado: Aceptada
- Fecha: 2026-12-31

## Contexto

Cada persona ya elegía su idioma, su tema y su densidad, y el menú solo enseñaba lo que permiten sus permisos y los
módulos activados. Faltaba que una organización pudiera adaptar la interfaz a su forma de trabajar. Por ejemplo,
quitar del menú a los operadores lo que no usan, o que los técnicos entren directamente en las órdenes.

## Decisión

- **Niveles** (`personalizacion_interfaz`): la organización central (global, para todas), cada organización y cada
  unidad que cuelga de ella. En cada nivel hay una personalización para todos los perfiles y, si se quiere, una para
  cada perfil: administración, responsables, técnicos, operadores y consulta. La persona añade sus preferencias.
- **Qué se personaliza**: qué pantallas no salen en el menú y cuál se abre al entrar. «Mi resumen» siempre está.
- **Cómo se combinan**: de arriba abajo y, en cada nivel, primero lo de todos y después lo del perfil. Lo que oculta
  un nivel de arriba sigue oculto abajo: el de abajo no lo puede volver a enseñar. La pantalla de inicio la elige el
  nivel más cercano que diga una, siempre que no quede oculta.
- **Solo presentación**: ocultar una pantalla no quita ningún permiso. El servidor decide cada operación igual que
  antes y la búsqueda de pantallas sigue encontrándola. Hay una prueba que lo comprueba.
- **Quién la cambia**: quien administra la organización, desde «Administración › Menú e inicio». Cada cambio queda en
  la auditoría.
- **Las pantallas que existen**: el servidor tiene la misma lista de pantallas que el menú de la web, y una prueba
  comprueba que no se separan.

## Consecuencias

- Cada organización adapta lo que ve cada perfil sin tocar los permisos, y la central puede quitar algo a todas.
- No es una forma de restringir: para eso están los permisos, las restricciones por campo y los módulos.
