# 0087. Se apunta qué sabe hacer cada persona, y lo obligatorio de una máquina se comprueba al asignar

- Estado: aceptada
- Fecha: 2026-12-31

## Contexto

El programa sabía qué habilitaciones tiene cada persona, que son papeles con caducidad, pero no qué sabe hacer. No se veía qué falta por
aprender ni qué depende de una sola persona.

## Decisión

- Cada organización hace su **lista de lo que hay que saber**, escrita como algo que se ve hacer, y dice cómo se comprueba.
- Cinco **niveles**: 0 no sabe, 1 con ayuda, 2 sin ayuda, 3 experta, 4 puede enseñar. «Sin evaluar» no es lo mismo que 0.
- **Vale la última evaluación por fecha**, y se conservan todas. Si se retira, la persona queda sin evaluar: no vuelve a valer la de antes. Pasar
  la fecha de volver a mirarlo avisa, pero no quita el nivel.
- **Nadie se evalúa a sí mismo.** Cada persona puede decir cómo se ve; se guarda aparte y no cuenta.
- El nivel se pide en un **perfil de trabajo**, en un tipo de máquina o en una máquina. El perfil no es el rol del programa: no da permisos.
- **Lo obligatorio de una máquina impide asignar la orden**, igual que una habilitación. No hay
  excepción. Si alguien deja de llegar, sus órdenes no se tocan, pero se enseñan a quien planifica.
- **Superar un curso no sube el nivel.** El nivel se pone al ver trabajar.
- Lo crítico necesita dos personas que lo hagan sin ayuda. Si hay menos, se avisa en la tabla.

## Alternativas descartadas

- **Traer una lista ya hecha.** Lo que hay que saber depende de cada taller, y una lista larga sin usar estorba.
- **Que el nivel caduque solo.** Nadie olvida un oficio en una fecha fija; quien organiza el trabajo es quien lo tiene que mirar.

## Consecuencias

- Migración 0151: ocho tablas nuevas. Mientras no se pida nada como obligatorio, asignar funciona como hasta ahora.
- Los certificados de los cursos todavía no se pueden adjuntar a la formación.
