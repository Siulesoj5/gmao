# 0013. Fundamentos de la administración: ámbito central, auditoría inalterable y permisos explicables

- Estado: Aceptada
- Fecha: 2026-12-20

## Contexto

Con varias organizaciones en una instalación (ADR 0012) quedaban huecos de seguridad y de gobierno:

- El administrador de una planta tenía los mismos permisos que el de la organización central, y con ellos podía
  cambiar los catálogos comunes a toda la instalación (monedas, especialidades, codificación de averías, proveedores)
  o los ajustes generales: es decir, cambiar lo de las demás organizaciones.
- Desde un entorno de prueba también se podían cambiar esos catálogos, y una entrada en un almacén de prueba
  recalculaba el precio medio real del repuesto: lo ensayado llegaba a los datos reales.
- No había forma de administrar la instalación sin ver los datos de mantenimiento de las organizaciones.
- Un permiso quitado a una persona se podía recuperar por un alcance de administración, los permisos sueltos no
  caducaban y no había forma de saber de dónde salía cada permiso.
- La auditoría solo guardaba quién, qué y un texto; se podía cambiar o borrar con una sentencia directa, y no
  apuntaba entradas, fallos ni intentos denegados.
- Los ajustes heredados no se podían imponer a las organizaciones de debajo, un módulo se podía apagar dejando
  activado otro que lo necesita, un cambio de estado excepcional no pedía motivo y dos administradores que
  editaban la misma organización se pisaban sin saberlo.
- Un gasto externo lo podía aprobar la misma persona que puso el presupuesto, y siempre bastaba una aprobación.

## Decisión

**Ámbito central.** La organización 1 (la que crea la primera migración) es la central. Los permisos que cambian lo
común a toda la instalación (`catalogos.gestionar`, nuevo, y `ajustes.gestionar`) solo valen si vienen de ella (la
persona es de la central o tiene un alcance puesto en ella) y nunca dentro de un entorno de prueba.
`maestros.gestionar` queda para lo de cada organización (ubicaciones y almacenes).

**Administración de la plataforma.** Rol nuevo `plataforma`: administra organizaciones, sus estados y módulos, los
catálogos comunes, los ajustes generales y la auditoría, sin ningún permiso de mantenimiento. Para mirar los datos de
una organización pide, como el soporte, un acceso que autoriza la propia organización; mientras dura solo mira y
cada consulta queda auditada. Copiar datos a un entorno de prueba pide poder ver las máquinas del origen.

**Entornos de prueba.** Desde uno no se cambian los catálogos comunes (repuestos y herramientas, gamas, tablas
maestras, codificación, proveedores) ni el precio medio de los repuestos (`requireCatalogoComun`, `enPrueba`). Lo
que se crea colgando de un entorno de prueba también es de prueba.

**Evaluación de permisos** (`evaluarPermisos`, en `usuarios/domain/roles.ts`): rol en su rama, permisos propios
vigentes, alcances y soporte, cada uno con su origen; después, las prohibiciones (permisos propios no concedidos)
prevalecen sobre todo; después, los centrales fuera de su ámbito se descartan. Un permiso propio puede caducar
(`hasta`, con motivo obligatorio) sin tocar el rol. La simulación (`GET /api/organizaciones/:id/permisos`) usa
exactamente el mismo cálculo que cada petición y explica cada permiso y cada descarte.

**Auditoría.** Cada apunte lleva organización, persona, acción, módulo, objeto, resultado, motivo, iniciador
(persona, soporte, sistema o vista de usuario), la persona real detrás en la vista de usuario, el identificador de la
petición y el entorno. Nunca lleva contraseñas, tokens ni el email escrito al entrar. Se apuntan las entradas, los
fallos, los bloqueos y las salidas, las sesiones cerradas por un administrador y los intentos denegados (403) en las
rutas de administración. Dos disparadores de la base de datos impiden cambiar o borrar apuntes (y, con ello, borrar
físicamente a una persona con historial: se da de baja). La consulta tiene filtros y páginas, y la puede ver quien
administra la organización o tiene `auditoria.ver` en ella. Un cambio de privilegios avisa a quien la administra.

**Configuración.** Un ajuste o un módulo puesto en una organización se puede marcar como obligatorio: se impone a todas
las de debajo, que no lo pueden cambiar ni quitar (409 diciendo quién lo impone). Cada módulo declara los que necesita
(`requiere`); no se deja uno activado sin otro que necesita (409 diciendo cuál). Apagar no borra datos.

**Estados.** Suspender, dar de baja, archivar, eliminar y reactivar piden motivo. Salir de «alta» pide una persona
responsable activa (de la organización o de las de arriba) y que la de arriba esté en uso. La organización central no
cuelga de ninguna otra.

**Concurrencia.** Las organizaciones tienen versión. Con `version` en el cambio, si otra persona la ha cambiado
entretanto se responde 409; la auditoría solo se apunta si el cambio se hizo (`sentenciaAuditoriaSiCambio`).

**Gasto externo.** Quien pone el presupuesto no lo aprueba, y desde el ajuste `umbral_doble_aprobacion` hacen falta
dos personas distintas. Las aprobaciones van ligadas al importe: si cambia el gasto, empiezan de cero.

## Alternativas

- Marcar cada organización como «central» con una columna, para tener varias: más flexible, pero no hace falta todavía
  y abre la puerta a que una organización de cliente se declare central. Si hiciera falta, se añade.
- Separar los permisos centrales en otro rol en lugar de por su origen: obligaría a dar dos roles a la misma persona.
- Encadenar los apuntes con resúmenes (hash) para detectar alteraciones: los disparadores ya impiden cambiarlos desde
  la aplicación y con sentencias; el encadenado se deja para cuando haya copias y exportaciones de la auditoría.
- Validar la versión siempre (no solo si llega): rompería clientes que aún no la mandan. La pantalla ya la manda.

## Consecuencias

- Un alcance de administración con `maestros.gestionar` ya no permite cambiar los catálogos comunes: hace falta
  `catalogos.gestionar` puesto en la organización central.
- El administrador de la central sigue viéndolo todo en su rama (como en ADR 0012). Para una instalación con clientes
  independientes, quien la administra debe tener el rol `plataforma`, no `administrador` en la central.
- La primera persona de una organización nueva la da de alta alguien con `usuarios.gestionar` en ella; la plataforma
  no gestiona personas.
- Siguen pendientes, porque dependen de decisiones de toda la instalación: segundo factor, entrada con un proveedor de
  identidad, caducidad por inactividad de la sesión y recuperación de la cuenta por correo.
- Separar persona, relación con cada organización y cuenta (y las delegaciones temporales) se hace en un cambio
  aparte.
