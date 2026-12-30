# 0045. Idiomas de la interfaz

- Estado: Aceptada
- Fecha: 2026-12-30

## Contexto

Las tablas maestras ya guardaban el nombre de cada código en otros idiomas, pero solo se veía si la pantalla lo pedía
con `?idioma=`. La preferencia de idioma de cada persona solo admitía el español y la interfaz estaba escrita
directamente en español.

## Decisión

- **El español es el idioma del programa.** Los textos se siguen escribiendo en español. Cada idioma tiene un
  diccionario (`apps/web/src/lib/i18n/`) cuya clave es el texto en español. Lo que aún no está traducido sale en
  español, nunca vacío, así que se puede traducir poco a poco.
- **Idiomas:** español, catalán e inglés. La persona lo elige en Mi cuenta. Es una preferencia de presentación más:
  no toca la seguridad.
- **Primero, lo que se ve siempre:** el menú (cada sección y cada pantalla), la cabecera y las preferencias. Una prueba
  comprueba que cada entrada del menú está en todos los diccionarios y que todos tienen las mismas claves.
- **Tablas maestras en el idioma de cada persona.** Sin `?idioma=`, `GET /api/maestros/{lista}` da el nombre en el
  idioma de las preferencias de quien pregunta, si lo tiene. El código no cambia nunca: solo cambia lo que se lee.
- **El idioma de la página** (`<html lang>`) sigue a la preferencia, para el lector de pantalla y el corrector.

## Alternativas

- **Claves abstractas (`menu.ordenes`).** Obligaría a reescribir todos los textos de una vez. Con el texto en español
  como clave, lo no traducido sigue leyéndose bien.
- **Una biblioteca de traducción.** Para diccionarios planos no hace falta. Se puede añadir si llegan plurales o
  formatos por idioma.

## Consecuencias

- Una entrada nueva del menú necesita su traducción en cada diccionario, o falla la prueba.
- Los mensajes del servidor y el resto de pantallas siguen en español hasta que se traduzcan.
