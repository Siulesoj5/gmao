# GMAO libre con predicción de vida de componentes

Gestión del mantenimiento asistido por ordenador (GMAO) de código abierto para talleres de máquina herramienta. Predice la vida de los componentes combinando cálculos de diseño de máquinas (ISO 281, ISO 3408) con los fallos registrados por muchos talleres en una base de datos compartida y anónima.

## Estado

En desarrollo. La aplicación del taller (`gmao/`) ya funciona: personas y roles, máquinas, órdenes de trabajo
con cierre clasificado, preventivo, etiquetas QR, indicadores y diagrama de Pareto. Ver `gmao/README.md`.

## Estructura

| Carpeta            | Contenido                                                                                                 |
| ------------------ | --------------------------------------------------------------------------------------------------------- |
| `gmao/`            | Aplicación web del GMAO que instala cada taller o empresa                                                 |
| `servidor-global/` | API que recibe los registros anónimos y web pública de la base de datos                                   |
| `fiabilidad/`      | Motor de cálculo: vida consumida, modelos de fallo, actualización bayesiana y diagnóstico por vibraciones |
| `taxonomia/`       | Taxonomía de fallos de equipos de taller, ampliación de la ISO 14224                                      |
| `docs/`            | Manuales de instalación y de uso; en `docs/ingenieria/`, arquitectura, roles, pruebas y decisiones (ADR)  |

## Licencias

- Código: AGPL-3.0 (ver `LICENSE`).
- Taxonomía: CC BY 4.0.
- Base de datos global: ODbL.

## Uso de IA

El código de este proyecto se ha desarrollado con ayuda de inteligencia artificial.
