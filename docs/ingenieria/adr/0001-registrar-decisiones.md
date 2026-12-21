# 0001. Registrar las decisiones de arquitectura

- Estado: Aceptada
- Fecha: 2026-12-14

## Contexto

El proyecto lo van a leer personas que no estuvieron cuando se tomaron las decisiones: quien lo evalúe, quien lo
instale en su taller y quien quiera contribuir. Sin el porqué, una decisión razonable parece arbitraria.

## Decisión

Cada decisión que cuesta deshacer (tecnología, estructura, reglas de negocio de fondo) se apunta como un ADR corto en
esta carpeta, con la plantilla `plantilla.md`.

## Alternativas

- Explicarlo solo en la memoria del proyecto: queda lejos del código y no se actualiza con él.
- No apuntarlo: el conocimiento se pierde.

## Consecuencias

Un PR que cambia una decisión trae su ADR. Los ADR no se borran; se sustituyen.
