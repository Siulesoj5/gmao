# 0089. Quien avisa dice qué se nota, y no qué ha fallado

- Estado: aceptada
- Fecha: 2026-12-31

## Contexto

Quien avisaba podía tocar unos síntomas frecuentes, pero solo se escribían en el título: no se podían contar ni comparar. Una avería era de
una sola máquina, y lo que se contaba por teléfono quedaba a nombre de quien lo apuntaba.

## Decisión

- **Lo que se nota es una tabla maestra**, como las demás. Cada organización puede añadir lo suyo. Al avisar salen primero los más usados
  en las máquinas de la misma clase.
- Lo que dice **quien avisó** y lo que comprueba **mantenimiento** se guardan por separado. El modo, el mecanismo y la causa siguen
  siendo del cierre: notar algo no es saber qué ha fallado.
- Un aviso puede decir **a qué afecta**, qué alarma sale y **a qué otras máquinas** les pasa lo mismo. La orden sigue siendo de una
  máquina, y sus horas y costes también.
- Si ya hay avisos abiertos, salen primero los que se notan igual. No se unen solos.
- Quien planifica puede **apuntar un aviso en nombre de otra persona**. Si tiene cuenta, se le contesta a ella. Si no, se guarda su
  nombre.

## Alternativas descartadas

- **Usar los modos de fallo de la ISO 14224.** Son la clasificación de quien repara, y quien avisa no tiene por qué saberla.
- **Fijar a mano qué se puede notar en cada clase de máquina.** El orden por uso lo consigue sin mantener otra lista.
- **Repartir horas y costes entre varias máquinas.** Haría falta una orden por máquina, y ya se puede crear.

## Consecuencias

- Migración 0153: cuatro tablas nuevas. Los avisos anteriores se quedan sin nada elegido.
- El nombre de quien avisó sin cuenta es un dato personal. No sale de la instalación.
