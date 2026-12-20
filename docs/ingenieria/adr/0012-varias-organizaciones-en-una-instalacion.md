# 0012. Varias organizaciones en una instalación, con permisos por ámbito

- Estado: Aceptada
- Fecha: 2026-12-20

## Contexto

Una instalación tiene que servir a varias empresas, plantas o talleres a la vez, cada una con sus datos, su
configuración y sus administradores, y a un grupo que las supervisa desde arriba. Hace falta además poder dar
soporte sin entrar en los datos de nadie sin permiso, y probar cambios sin tocar los datos reales.

## Decisión

- Las organizaciones forman un árbol (grupo, empresa, planta, taller…; los niveles son una tabla maestra). Cada
  dato operativo (máquinas, órdenes, almacenes, existencias, planes, rondas, personas…) pertenece a una sola
  organización. Los catálogos (familias, especialidades, monedas, motivos de externalización, tipos de habilitación,
  codificación de averías, artículos) son comunes a toda la instalación y los edita la administración central.
- Siete estados (alta, prueba, activa, suspendida, baja, archivada, eliminada) con pasos permitidos y qué se puede
  hacer en cada uno (`organizaciones/domain/estados.ts`). Eliminar borra los datos personales de sus personas.
- Ajustes y módulos activados se heredan: lo que no se pone en una organización se toma de la de arriba
  (`organizaciones/domain/herencia.ts`). Un módulo apagado deja de responder en el servidor y desaparece del menú.
- Permisos efectivos por organización (`usuarios/domain/roles.ts`, `permisosEfectivos`): los del rol solo en la
  rama de la propia organización, más los permisos propios de la persona, más los de cada alcance de administración
  que cubra esa organización. Se pueden limitar las máquinas que ve cada persona.
- Soporte: un rol sin permisos. Pide acceso a una organización; un administrador de ella lo autoriza por unas horas
  y lo puede revocar. Mientras dura solo mira, y todo queda en la auditoría.
- Entornos de prueba: una organización en estado «prueba» que se crea como copia de una real. Los datos solo se copian
  de la real a la de prueba, nunca al revés. Los códigos de la copia llevan el sufijo `-P<id>` para seguir siendo
  únicos en toda la instalación.
- La organización en la que se trabaja se elige en la pantalla y viaja en una cookie; el servidor comprueba en cada
  petición que la persona tiene acceso.

## Alternativas

- Una base de datos por organización: aislamiento total, pero sin vista de grupo, sin catálogos comunes y con una
  migración por cada una. Se descarta por ahora; el aislamiento se hace con filtros en el servidor y está cubierto
  por pruebas.
- Roles distintos por organización (una fila de rol por persona y organización): más flexible, pero más difícil de
  explicar. Se prefiere el rol en su organización más alcances de administración y permisos propios.

## Consecuencias

- Toda consulta de datos operativos tiene que filtrar por la organización activa (`filtroActivos`, `filtroOrg`). Una
  ruta nueva sin ese filtro es un fallo de seguridad; las pruebas de la API comprueban el aislamiento.
- Un entorno de prueba no se refresca: cada copia crea uno nuevo.
- El precio medio ponderado de un artículo sigue siendo único para toda la instalación.
- Los avisos por permiso se envían según la matriz de roles, no según los alcances.
