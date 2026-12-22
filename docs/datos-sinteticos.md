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

## Almacén

`scripts/datos-sinteticos/almacen.mjs` añade a los datos del taller su almacén: proveedores, artículos, existencias,
pedidos y movimientos desde septiembre de 2020. No es una lista suelta: cada salida va a una orden de trabajo que de
verdad gastó ese material, y cada orden que estuvo «en espera» tiene su pedido, que llega cuando la orden se reanuda.

```sh
node scripts/datos-sinteticos/almacen.mjs   # mismas opciones: --semilla --desde --hasta --salida
```

Deja en `gmao/datos-sinteticos/`:

- `almacen.sql`: se carga sobre una base que ya tenga los datos de `generar.mjs` (con la misma semilla y fechas) y el
  almacén vacío. Las personas, las máquinas y los almacenes se buscan por su correo o su código.
- `quitar-almacen.sql`: quita lo anterior y devuelve a las órdenes el coste que tenían. Es para usarlo antes de trabajar
  con el almacén: si ya hay pedidos nuevos con estos artículos, la base de datos no deja borrarlos.
- `gmao-sintetico-con-almacen.sqlite` y `resumen-almacen.json`.

Con la semilla por defecto: 163 artículos, 9 proveedores, 4 almacenes, 216 pedidos y 3 058 movimientos, con
material en 1 354 órdenes. Quedan unos 11 612 € en existencias propias.

**Cambia el coste de materiales de las órdenes terminadas.** En `generar.mjs` es un número al azar dentro de un
intervalo; con el almacén pasa a ser la suma de lo que salió para esa orden, que es lo que hace la aplicación al
terminarla. En los trabajos de un tercero (rebobinados, gas del secador) se conserva el importe y se suman las piezas.

### Cómo se simula

- **Consumo:** `catalogo-almacen.mjs` dice qué gasta cada trabajo y cada plan preventivo.
- **Reposición:** los lunes se pide lo que ha llegado a su punto de pedido, agrupado por proveedor, hasta su máximo y
  en múltiplos del envase. Antes de los cambios de aceite y de taladrina se hace acopio.
- **Entregas:** el plazo pactado por una lognormal (mediana 0,8, σ = 0,3); una de cada diez en dos veces, un 5 % con
  incidencia y un 2 % anuladas.
- **Precio medio ponderado**, como la aplicación (`almacen/domain/valoracion.ts`), e inventario cada julio.
- Si falta algo y la orden no esperó, se compra en el mostrador del proveedor un 8 % más caro.
- El último día quedan un pedido en camino, uno recibido en parte, un borrador y tres artículos por debajo de sus
  niveles, puestos a propósito (`FINAL`) para que haya algo que ver en cada pantalla.

### Qué es real y qué es un supuesto

**Referencia y precio de una tarifa publicada** (tiendas consultadas en diciembre de 2026, sin IVA):

| Artículo                                    | Precio            | Fuente                              |
| ------------------------------------------- | ----------------- | ----------------------------------- |
| SKF 6205-2RSH                               | 8,43 €            | RS España                           |
| Schneider LC1D09B7                          | 58,82 €           | RS España                           |
| Mersen FR10GG50V4 (caja de 10)              | 19,16 €           | RS España                           |
| SMC KQ2H08-02AS                             | 12,37 €           | RS España                           |
| SMC AF30P-060S                              | 3,91-5,49 €       | RS España                           |
| SKF LGEP 2/1                                | 41,95 €           | RS España                           |
| Loctite 243 y 577, 50 ml                    | 55,46 € y 31,37 € | RS España                           |
| Mitutoyo 500-196-30 y 2046A                 | 124,21 € y ~50 €  | RS España                           |
| Fluke 117 y 1507                            | 264 € y 793 €     | RS España                           |
| 3M 6200                                     | 24,45 €           | RS España                           |
| Cogelsa Ultrasol E55, 20 l                  | 172,48 €          | Lubricalia                          |
| Mobil Vactra Oil No. 2, 20 l                | 109-159 €         | tiendas de Países Bajos y Finlandia |
| Bomba de taladrina MB-1/40, 0,12 kW, 142 mm | 189,77 €          | Corefluid                           |

**Referencia comprobada, precio estimado:** Telemecanique XCKN2118P20 y XCKP2118P16, Schneider ZBE102, XB4BS8442 y
LRD14, ContiTech XPA 1250, Optibelt 17×1250, SMC KQ2H10-02AS, Condor MDR 3/11, ABAC 2236113054 (placa de válvulas del
B6000) y 2236116963 (aceite Pro), Haas 93-2309 (cabezal del enclavamiento Euchner), 93-3018 y 93-5810 (rascadores de
las VF; en un distribuidor de EE. UU., 50,95 y 10 dólares). Mobil DTE 25 es ISO VG 46 y DTE 26, VG 68 (ficha de Mobil).

**Supuestos**, a falta de los despieces de cada máquina:

- Todos los demás precios y las referencias que no están en las listas anteriores: son designaciones habituales
  escritas de memoria, sin contrastar con el catálogo del fabricante.
- **Qué pieza lleva cada máquina.** Las medidas de correas, rodamientos y retenes de los tornos, las fresadoras y el
  compresor son plausibles por tamaño y potencia, pero no salen de su manual. No sirven para pedir recambios. Los
  recambios sin referencia de fabricante la tienen vacía a propósito.
- Los litros de cada cambio, salvo los 114 l del depósito de las ST-10 (Haas). La FTV-1 lleva cono R8.
- El índice de precios por año, los niveles de existencias y los plazos de entrega.
- Los **proveedores son inventados**, con dominios `.example` y sin NIF ni teléfono, para no atribuir a una empresa real
  pedidos ni incidencias que no existieron.

`tests/scripts/almacen-sintetico.test.ts` comprueba que las existencias son la suma de los movimientos y nunca bajan de
cero, que cada salida cae dentro del trabajo de su orden, que los pedidos cuadran con las entradas, que cada espera
tiene su pedido, que cada pieza va en la máquina en la que se usa y que `quitar-almacen.sql` lo deja todo como estaba.

## Apartados que faltaban

`scripts/datos-sinteticos/apartados.mjs` rellena lo que `generar.mjs` y `almacen.mjs` dejaban vacío, para que cada
pantalla tenga algo que enseñar. Parte de una base con el taller y el almacén ya cargados:

```sh
node scripts/datos-sinteticos/apartados.mjs --base datos-sinteticos/gmao-sintetico-con-almacen.sqlite \
  --hoy 2026-12-22   # también --semilla y --salida
```

Deja `apartados.sql`, `quitar-apartados.sql` (lo deshace), `gmao-sintetico-completo.sqlite` y
`resumen-apartados.json`. **El SQL usa los identificadores de la base con la que se generó.** Si en la de destino se ha
apuntado algo después, hay que exportarla otra vez y volver a generarlo. Son unas 7 000 filas escritas en D1, contando
los índices, de las 100 000 diarias del plan gratuito.

### Qué añade

- **Máquinas:** riesgos, consignación, EPI, centro de coste, garantía, proveedor, valor de reposición y ciclo ideal de
  las dos CNC. Tres equipos nuevos: instalación eléctrica, extintores y extractor de neblina.
- **Preventivo:** 18 gamas con sus pasos, el checklist de las órdenes del último año, 4 inspecciones obligatorias con
  su historia, 15 puntos de medida con dos años de lecturas y 3 rondas. Las medidas que llegan a la alarma tienen su orden.
- **Órdenes:** partes de horas y ayudantes, trabajos externos y su factura, y nueve órdenes en distintos momentos:
  avisos, una en espera de repuesto, una con la máquina parada y gasto por aprobar, otra aprobada y otra rechazada.
- **Producción y OEE** desde el curso pasado, a partir de los registros de uso de las dos CNC.
- **Presupuestos** de tres años, análisis de causa raíz con las averías que estudian, acciones, sugerencias, avisos y
  ventanas de parada.
- **Personas y administración:** puesto, coste por hora, habilitaciones (una caducada), permisos temporales, un taller de
  soldadura en alta y dos peticiones de acceso del soporte. La cuenta de soporte no puede entrar.

### Qué cambia de lo que ya había

- `horas_uso` crece con el uso de los días que faltaban hasta `--hoy`, y `TOR-05` queda parada.
- En los rebobinados y la recarga de gas, la factura pasa de «materiales» a «servicio externo». Si era menor de 280 € en
  un rebobinado, sube a 280 €. Las órdenes del servicio técnico externo suman su factura, que antes no estaba.
- El servicio técnico externo deja de contar como capacidad propia (0 h a la semana) y sale un pasador del almacén.

### Qué es real y qué es un supuesto

**Con fuente:**

- Inspección del depósito de aire cada 3 años en el nivel A, según el RD 809/2021, anexo III
  ([TÜV SÜD](https://www.tuvsud.com/es-es/servicios/inspecciones/inspecciones-reglamentarias-organismo-control/instalaciones-mecanicas/inspecciones-oca-equipos-presion)).
  No se ha cotejado con el texto del BOE, y quién puede hacerla depende de la presión por el volumen del depósito.
- Límites de vibración de la clase I de la ISO 10816-1 (1,8 y 4,5 mm/s,
  [tabla](https://vibromera.eu/glossary/iso-10816-1)), sustituida por la ISO 20816-1.
- OEE y sus factores según la ISO 22400-2, con las funciones de la aplicación.

**Supuestos:** los valores de reposición, los costes por hora, las facturas externas, los ciclos ideales, las horas de
cada gama, los límites de las medidas que no son de vibración, la alarma de 4,5 mm/s de `FRE-04`, las habilitaciones y
los presupuestos (el gasto del año anterior y un 4 % más). Las fichas de consignación son un ejemplo: **no sustituyen al
procedimiento del fabricante**.

### Qué se deja vacío a propósito

- NIF y teléfono de los proveedores y números de serie: uno inventado podría ser de alguien real.
- El registro de auditoría: no se inventan apuntes. Se llena solo con el uso.
- Los ajustes del dueño de la copia (nombre del taller y enlace al código) y las fotos.

`tests/scripts/apartados-sinteticos.test.ts` comprueba que no queda ninguna otra tabla vacía, que los historiales siguen
las transiciones de la aplicación, que las horas, el uso y las existencias cuadran, que la tarea de cada hora no crearía
órdenes por condición de más y que `quitar-apartados.sql` lo deja todo como estaba.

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
