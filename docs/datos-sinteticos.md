# Datos sintéticos del GMAO

Base de datos de prueba con varios cursos de historia de un taller de mecanizado de un centro de Formación
Profesional: personas con sus roles, máquinas, uso diario, planes preventivos, avisos, averías clasificadas con la
taxonomía y su ciclo completo de órdenes de trabajo. Sirve para enseñar la aplicación, probar los indicadores y,
más adelante, el motor de fiabilidad.

Todo es inventado: el centro no existe, los nombres de las personas son inventados y los correos usan el dominio
reservado `.example` (RFC 2606). No hay números de serie.

## Cómo se genera

Desde `gmao/`:

```sh
GMAO_DATOS_CONTRASENA='…' node scripts/datos-sinteticos/generar.mjs   # opciones: --semilla --desde --hasta --salida
```

Deja en `gmao/datos-sinteticos/` (fuera de git):

- `datos-sinteticos.sql`: los datos como sentencias `INSERT`, para cargarlos sobre una base **vacía** que ya tenga
  todas las migraciones (incluida la `0006`).
  `npx wrangler d1 execute gmao --local -c apps/server/wrangler.toml --file datos-sinteticos/datos-sinteticos.sql`
- `gmao-sintetico.sqlite`: la base completa (migraciones y datos), para abrirla con cualquier visor de SQLite.
- `resumen.json`: recuento e indicadores por máquina.

Todas las cuentas tienen la contraseña que se pasa al generar. Si no se pasa, el script se inventa una y la enseña.
Con la misma semilla salen siempre los mismos datos (salvo el resumen cifrado de la contraseña, que lleva sal al azar).

## Cuánto hay: «al menos 1000 registros por máquina»

Un torno de un taller escolar no tiene 1000 averías: con las tasas de los estudios de campo tiene unas pocas al año.
Inventar 1000 averías por máquina obligaría a falsear la frecuencia o a simular siglos. Por eso cada máquina tiene
más de 1000 **registros** (registros de uso y órdenes de trabajo de todo tipo) en algo más de seis cursos, y el número
de averías es el que sale de tasas realistas.

Resultado con la semilla por defecto (del 1 de septiembre de 2020 al 14 de diciembre de 2026):

| Máquina                              | Registros | Usos | Preventivas | Averías | Avisos rechazados | Mejoras | Horas de uso por curso | Averías por curso | MTBF (h) | MTTR (h) | Disponibilidad (%) |
| ------------------------------------ | --------: | ---: | ----------: | ------: | ----------------: | ------: | ---------------------: | ----------------: | -------: | -------: | -----------------: |
| TOR-01 Torno paralelo                |      1380 | 1269 |          90 |      17 |                 3 |       1 |                    607 |               2,7 |      224 |     10,3 |               95,6 |
| TOR-02 Torno paralelo                |      1398 | 1289 |          89 |      19 |                 1 |       0 |                    617 |               3,0 |      204 |      4,3 |               98,0 |
| TOR-03 Torno paralelo                |      1414 | 1302 |          88 |      19 |                 2 |       3 |                    623 |               3,0 |      206 |     14,5 |               93,4 |
| TOR-04 Torno paralelo                |      1367 | 1258 |          90 |      17 |                 1 |       1 |                    604 |               2,7 |      223 |      9,5 |               95,9 |
| TOR-05 Torno paralelo (1988)         |      1408 | 1291 |          88 |      24 |                 1 |       4 |                    613 |               3,8 |      160 |      7,4 |               95,6 |
| TOR-06 Torno CNC                     |      1859 | 1499 |         346 |      11 |                 2 |       1 |                    656 |               1,8 |      375 |     12,7 |               96,7 |
| FRE-01 Fresadora universal           |      1353 | 1248 |          89 |      15 |                 1 |       0 |                    593 |               2,4 |      248 |      4,2 |               98,3 |
| FRE-02 Fresadora universal           |      1296 | 1192 |          89 |      13 |                 0 |       2 |                    567 |               2,1 |      274 |      3,5 |               98,7 |
| FRE-03 Fresadora universal (1992)    |      1323 | 1202 |          88 |      31 |                 2 |       0 |                    576 |               4,9 |      117 |     14,3 |               89,1 |
| FRE-04 Centro de mecanizado vertical |      1811 | 1444 |         346 |      18 |                 0 |       3 |                    638 |               2,9 |      223 |     20,5 |               91,6 |
| NEU-01 Compresor y red de aire       |      1462 | 1128 |         311 |      17 |                 3 |       3 |                    856 |               2,7 |      316 |      3,2 |               99,0 |

En total: 20 personas, 11 máquinas, 14 122 registros de uso, 1 949 órdenes de trabajo (201 averías) y 9 942
cambios de estado en el historial. MTBF, MTTR y disponibilidad con las definiciones de la pantalla de Indicadores
(UNE-EN 13306). Las diferencias entre máquinas iguales son las del azar: con 15-20 averías por máquina, la variación
de un ±25 % es la esperable en un proceso de Poisson.

## El taller simulado

**Máquinas.** Modelos habituales en talleres de FP de mecanizado; los datos de cada modelo salen de su ficha:

| Código          | Máquina                                              | Fabricante y modelo   | Año       | Criticidad |
| --------------- | ---------------------------------------------------- | --------------------- | --------- | ---------- |
| TOR-01 a TOR-03 | Torno paralelo                                       | Pinacho S-90/200      | 2004-2006 | B          |
| TOR-04          | Torno paralelo                                       | Pinacho S-90/180      | 2001      | B          |
| TOR-05          | Torno paralelo                                       | TOS Trenčín SN 40 C   | 1988      | C          |
| TOR-06          | Torno CNC (torreta de 12 posiciones)                 | Haas ST-10            | 2016      | A          |
| FRE-01 a FRE-03 | Fresadora universal con visualizador de cotas        | Lagun FTV-1           | 1992-2003 | B y C      |
| FRE-04          | Centro de mecanizado vertical                        | Haas VF-2             | 2014      | A          |
| NEU-01          | Compresor de pistón de 5,5 kW y 270 l, secador y red | ABAC B6000/270 FT 7,5 | 2012      | A          |

**Personas** (los cinco roles de la aplicación): una administradora; dos responsables de mantenimiento (uno se jubila
en 2023); cuatro técnicos (mecánica, eléctrica —hay relevo en 2022—, neumática e hidráulica) y una cuenta del servicio
técnico externo de las máquinas CNC; diez profesores y profesoras del taller como operadores, con interinos que cambian
de un curso a otro (los que ya no están quedan desactivados); y dos cuentas de solo consulta (dirección y jefatura de
estudios).

**Calendario y uso.**

- Días lectivos: de lunes a viernes, del 15 de septiembre al 20 de junio, sin fiestas nacionales, Navidad ni Semana
  Santa. Salen 176-182 días por curso, por encima del mínimo de 175 de la LOE (disposición adicional quinta).
- Franjas: mañana (8:00-14:30, ciclo de grado medio) y tarde (15:30-21:30, grado superior). Cada máquina se usa en una
  franja con cierta probabilidad (máquinas convencionales: 85 % por la mañana y 30 % por la tarde; CNC: 70-75 % y 60 %)
  y cada sesión tiene de 1,5 a 4 h de máquina en marcha. Sale una media de 570-660 h de uso por curso, coherente con
  un módulo de 275-400 h de «Fabricación por arranque de viruta» (según la comunidad autónoma) repartido entre varios
  grupos y máquinas.
- El compresor tiene una lectura diaria del horómetro: de 3 a 6,5 h de marcha en carga por día lectivo.
- El personal de mantenimiento trabaja de 8:00 a 15:00 los días laborables, salvo agosto, Navidad y de Jueves Santo a
  Lunes de Pascua.
- Las horas se guardan en UTC, como hace la aplicación, a partir de la hora oficial peninsular (cambio de hora de la
  Directiva 2000/84/CE).

## Modelos estadísticos

- **Tiempo hasta el fallo** de cada modo, en horas de uso de la máquina: Weibull de dos parámetros, como en los estudios
  de campo de máquina herramienta (Keller et al., 1982, con forma β entre 0,8 y 1,07 para la máquina completa; Wang et
  al., 1999; Yang et al., 2013). Por modo: β = 1 (exponencial) para fallos aleatorios o por error de operación, y
  β de 1,2 a 2,5 para desgaste (correas, guías, tuercas, rodamientos, juntas). Se simula como proceso de renovación:
  tras la reparación el componente vuelve a empezar. Para no empezar con la máquina nueva, se simula antes el uso
  previo de cada máquina (unas 550-850 h por año de antigüedad).
- **Horas de trabajo de la reparación**: lognormal (mediana del modo, σ = 0,5), la distribución que mejor describe los
  tiempos de reparación de máquinas CNC (Keller et al., 1982) y la que recomienda la NASA para datos de campo de
  mantenibilidad (práctica AT-2).
- **Esperas**: el aviso se aprueba y asigna según la prioridad; el servicio técnico externo tarda unos días más en venir;
  si hace falta una pieza, la orden pasa a «en espera» de 2 a 30 días según la pieza.
- **Horas de parada**: horas de la franja de uso de la máquina (solo días lectivos) entre la avería y el final de la
  reparación. Las averías que no impiden usar la máquina (una fuga, una lámpara, el visualizador) tienen 0 h de parada.
- **Detección en preventivo**: en las revisiones con inspección, un fallo por desgaste que está en el último 5 % de su
  vida media se ve con probabilidad 0,15 en cada revisión. Sale un 14 % de averías detectadas en preventivo; el resto
  se ven al pedir que funcione (OD), por observación casual (CO), al afectar a la práctica (PI) o por una alarma del
  control (CMC).
- **Avisos que no son averías**: 0,25 por cada 1000 h de uso (seta pulsada, palanca en punto muerto, aviso repetido…).
  El responsable los rechaza.

## Tasas de fallo: de dónde salen

Lo que **sale de una fuente**:

| Dato                                                                                                                                                                        | Fuente                                                                                                                                                                                                                                                              |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| El tiempo entre fallos de máquinas CNC se ajusta a una Weibull con β ≈ 0,8-1,07; los tiempos de reparación, a una lognormal o Weibull.                                      | Keller, Kamath y Perera, «Reliability analysis of CNC machine tools», _Reliability Engineering_ 3(6):449-473, 1982 (35 máquinas, 3 años).                                                                                                                           |
| En tornos CNC los subsistemas que más fallan son el eléctrico y electrónico, la torreta y el control numérico.                                                              | Wang, Jia, Yu y Yi, «Field failure database of CNC lathes», _Int. J. Quality & Reliability Management_ 16(4), 1999 (unos 80 tornos, 2 años), y «Failure probabilistic model of CNC lathes», _Reliability Engineering & System Safety_, 1999.                        |
| Reparto de averías en centros de mecanizado: hidráulico 18 %, almacén de herramientas 12,9 %, eléctrico 12,6 %, amarre 10,6 %, protecciones 10,4 %, husillo 9,4 %.          | Yang, Chen, Chen, Hao y Xu, «Reliability analysis of machining center based on the field data», _Eksploatacja i Niezawodność_ 15(2):147-155, 2013 (12 máquinas, 5 años). Las cifras de detalle se han tomado de un resumen secundario (blog técnico de igus, 2026). |
| Una máquina herramienta CNC falla unas cuatro veces al año, con tasas de fallo y reparación casi constantes.                                                                | Patil, Mellal, Bewoor y Al-Dahidi, _Acta Polytechnica Hungarica_ 18(6), 2021.                                                                                                                                                                                       |
| MTBF de máquinas CNC completas: unas 600 h en las de gama alta chinas antes de 2009 y más de 2000 h después; más de 5000 h en las de fabricantes extranjeros.               | Informes del sector (fuentes secundarias; solo como orden de magnitud).                                                                                                                                                                                             |
| En compresores alternativos, las válvulas son la primera causa de paradas; las láminas fallan por fatiga.                                                                   | Guías de mantenimiento de compresores alternativos (Reliability Magazine, Unitecd).                                                                                                                                                                                 |
| Las fugas de una red de aire mal mantenida suelen ser un 20-30 % del caudal del compresor.                                                                                  | Programa _Compressed Air Challenge_ del Departamento de Energía de EE. UU. (documento de NREL).                                                                                                                                                                     |
| Calendario preventivo de las máquinas CNC: taladrina semanal; engrase de ejes mensual; prueba de lubricación y cambio de taladrina cada seis meses; aceites una vez al año. | Haas Automation, «Lathe Maintenance Schedule» (RD0035) y el calendario equivalente de fresadoras verticales.                                                                                                                                                        |
| Cambio de aceite del compresor cada 500 h. Filtro de aspiración: revisar cada mes y cambiar cada 3-6 meses.                                                                 | Ficha del aceite ABAC Pro para compresores de pistón; guías de mantenimiento de compresores.                                                                                                                                                                        |
| Características de cada modelo (potencia, torreta, depósito…).                                                                                                              | Fichas del fabricante (Haas, ABAC) y anuncios de máquinas de segunda mano (Pinacho, TOS, Lagun).                                                                                                                                                                    |
| Duración del título de Técnico en Mecanizado (2000 h) y horas del módulo de arranque de viruta (275-408 h según la comunidad).                                              | Real Decreto 1398/2007 y currículos de Madrid y Castilla y León.                                                                                                                                                                                                    |
| Mínimo de 175 días lectivos.                                                                                                                                                | Ley Orgánica 2/2006 (LOE), disposición adicional quinta.                                                                                                                                                                                                            |

Lo que **es un supuesto de ingeniería**, a falta de datos publicados de talleres escolares:

- La **tasa de cada modo de fallo** (en `scripts/datos-sinteticos/catalogo.mjs`). Están elegidas para que la suma por
  máquina quede en el orden de los estudios de campo y para que el reparto entre subsistemas se parezca al publicado:
  unos 4,2-4,6 fallos por cada 1000 h en las máquinas convencionales (MTBF ≈ 220-240 h) y unos 3,8-4 en las CNC
  (MTBF ≈ 250-260 h). Son más fallos por hora que en la industria porque en un taller de formación se apuntan también
  los fallos menores y los provocados por el alumnado (choques, pasadores rotos, garras dañadas), que aquí son la
  causa «error de operación» (3.2) de un 25-30 % de las averías.
- Las máquinas más viejas (TOR-05, de 1988, y FRE-03, de 1992) multiplican por 1,3 y 1,15 las tasas que no dependen
  del operador.
- Las horas de reparación, los costes de materiales y los días de espera de cada pieza: estimaciones con precios de
  repuesto habituales en España.
- Las probabilidades de uso de cada franja, la plantilla y sus relevos.

Los artículos de pago no se han podido leer enteros: las cifras de las fuentes son las que dan sus resúmenes o
fuentes secundarias que los citan. Antes de usar estas cifras en un trabajo conviene leer los originales.

## Comprobaciones

`tests/scripts/datos-sinteticos.test.ts` comprueba, con valores calculados a mano, la función gamma, la Weibull, la
fecha de Pascua y el cambio de hora, y sobre los datos generados que:

- cada máquina tiene al menos 1000 registros y entre 1 y 6 averías por curso;
- toda avería cerrada está clasificada con un elemento de la clase de su máquina, modo, mecanismo, causa y detección;
- las fechas van en orden y el historial de cada orden sigue las transiciones de `ordenes/domain/estados.ts`;
- las horas de uso de cada máquina son la suma de sus registros de uso;
- todos los correos son de dominios reservados;
- con la misma semilla sale lo mismo.

Además se ha cargado en una D1 local con `wrangler` y la pantalla de Indicadores da, para el último año, MTBF 206 h,
MTTR 8,3 h, disponibilidad 96,1 % y 83 % de las horas de mantenimiento en preventivo.

## Limitaciones

- Un solo taller: para la base de datos global haría falta simular varios talleres con condiciones distintas.
- Las tasas no cambian con la carga de corte de cada práctica; cuando exista el cálculo de vida consumida (Kienzle,
  ISO 281, ISO 3408) se podrá hacer que los fallos de rodamientos y husillos dependan de él.
- Los avisos no llevan fotos ni comentarios intermedios más allá de la espera de repuesto.
