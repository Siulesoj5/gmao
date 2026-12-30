# 0019. Tablas maestras gobernadas: estados, validación, extensiones locales y unidades con conversión

- Estado: Aceptada
- Fecha: 2026-12-28

## Contexto

Las tablas maestras (especialidades, familias, riesgos, unidades, modos de fallo…) son comunes a toda la instalación
(ADR 0013) y solo las cambiaba la organización central: un código estaba en uso o de baja, y nada más. Con varias
organizaciones (ADR 0012) aparecen necesidades que eso no cubre: que un código nuevo lo revise otra persona antes de
ofrecerse, que una planta pida un código sin poder imponerlo a las demás o tenga los suyos propios, juntar dos códigos
que resultan ser el mismo sin reescribir la historia, saber cómo se llama un código en el sistema del fabricante o en
un ERP, nombrar los códigos en otro idioma, cargar muchos de una vez y convertir entre unidades de la misma magnitud.

## Decisión

- **Ficha de gobierno aparte.** Cada código puede tener una fila en `maestro_fichas` (lista, código): estado,
  organización (nula = catálogo común), quién lo propuso y quién lo validó, por cuál se sustituye y el motivo del último
  cambio. Sin ficha, el estado sale de la columna `activo` de siempre (activo o suspendido). Así no se tocan las
  dieciocho tablas ni sus consultas, y `activo` sigue siendo lo único que miran los desplegables: solo un código
  **activo** se ofrece para usarlo.
- **Estados y pasos.** borrador → pendiente → activo ⇄ suspendido → obsoleto → archivado, con vuelta de pendiente a
  borrador y de obsoleto a activo. De activo no se vuelve a borrador; archivado ya no cambia. Rechazar es archivar un
  pendiente. Lo que deja un código sin uso (suspender por estado, obsoleto, archivar, devolver) pide motivo, y todo
  paso queda en la auditoría.
- **Validación por otra persona.** Si la instalación lo pide (ajuste general `validar_maestros`), lo que añade la
  central al catálogo común entra pendiente. Lo que propone quien administra otra organización entra pendiente
  siempre. Valida (pendiente → activo) quien tenga `catalogos.gestionar` desde la central y no sea quien lo propuso.
- **Cambio de nombre propuesto.** El código no cambia nunca; el nombre sí. Pero si el código ya se usa y la
  instalación pide validar los maestros, el nombre no se cambia directamente: se propone (`maestro_renombres`, con el
  nombre de antes, el nuevo y el motivo) y lo acepta o lo rechaza, con motivo, otra persona que pueda cambiar el código.
  Quien administra una organización puede proponer un nombre para un código del catálogo común, y lo acepta la
  central. Solo hay una propuesta pendiente por código; quien la hizo puede retirarla. Si el nombre ha cambiado desde
  que se propuso, no se acepta. Cada paso queda en la auditoría y se avisa a quien tiene que resolverla y a quien la
  propuso.
- **Extensiones locales.** Quien administra una organización puede añadir códigos propios de ella (`local`): entran
  activos, los ven ella y las de debajo y nadie más, y solo los cambia quien la administra. Un código común nunca se
  sustituye por uno local, porque las demás no lo verían. El código es único en toda la tabla, también entre locales.
- **Consolidar, nunca fusionar.** Los posibles duplicados (mismas palabras sin contar las vacías, o nombres casi
  iguales: distancia de Levenshtein ≤ 2 con 6 letras o más) se listan para revisarlos; nunca se juntan solos. Al
  consolidar, el que sobra queda obsoleto apuntando al que se usa en su lugar. Lo que ya lo usaba no cambia: es
  historia, y una orden cerrada debe seguir diciendo lo que se apuntó.
- **Códigos externos y nombres en otros idiomas.** El código propio no cambia nunca. `maestro_codigos_externos` guarda
  su correspondencia en otros sistemas: uno por sistema para cada código, y en cada sistema un código externo lleva a
  un solo código propio (hay consulta inversa). `maestro_traducciones` guarda el nombre en otro idioma (ISO 639-1); la
  lectura acepta `?idioma=` y cae al nombre propio si no hay traducción.
- **Unidades con magnitud y conversión.** Cada unidad dice su magnitud y cómo pasa a la unidad base del SI
  (BIPM, _Le Système international d'unités_, 9.ª ed., 2019): valor en la base = valor × factor + desplazamiento. Se
  convierte pasando por la base, y solo entre unidades de la misma magnitud; las que solo cuentan (unidad, juego,
  caja) no se convierten. El desplazamiento cubre las escalas con otro cero (°C = K − 273,15).
- **Carga desde hoja.** Una hoja con código (opcional: sale del nombre), nombre y el dato de más se comprueba entera
  antes de crear nada: con algún error no se crea ninguno, y los posibles duplicados se avisan sin parar la carga. Lo
  cargado entra con el mismo estado que si se añadiera a mano.

## Alternativas

- **Columna `estado` en cada tabla maestra.** Más directo, pero obliga a cambiar dieciocho tablas y todas las
  consultas que leen `activo`, y a repetir la lógica en cada una.
- **Fusionar duplicados reescribiendo las referencias.** Deja una sola fila, pero cambia órdenes y averías cerradas y
  pierde lo que se apuntó entonces.
- **Tablas maestras por organización.** Cada una con su copia: se pierde la codificación común con la que se comparan
  las plantas, que es para lo que existen.

## Consecuencias

- Los desplegables no cambian: siguen mirando `activo`, y lo pendiente o lo obsoleto no se ofrece.
- Lo local solo se filtra al leer la tabla maestra; quien conozca un código local de otra organización por otra vía
  puede llegar a elegirlo. Si hace falta cerrarlo, hay que comprobar el ámbito en cada sitio que valida un código.
- Se traducen los nombres de los códigos, no la interfaz.
- Una propuesta cambia o crea un código; proponer el cambio de nombre de uno que ya está en uso queda para más
  adelante.
- D1 limita los SELECT unidos en una sentencia: las migraciones insertan fila a fila (hay una prueba que lo vigila).
