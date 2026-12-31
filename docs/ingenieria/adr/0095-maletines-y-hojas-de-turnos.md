# 0095. Lo que va en un maletín sale del almacén, y los turnos se traen de una hoja

- Estado: aceptada
- Fecha: 2026-12-31

## Contexto

Un técnico sale con un maletín y en la máquina descubre que falta algo. El almacén no sabe qué hay dentro. Aparte, los turnos de un mes suelen
estar ya en una hoja de cálculo, y copiarlos día a día es largo y se cometen errores.

## Decisión

- Un maletín tiene una **lista de lo que tiene que llevar** (artículos del almacén y aparatos de medida concretos) y, aparte, **lo que lleva**.
  La diferencia es lo que falta. Lo caducado no cuenta.
- Lo que se mete **sale del almacén** con su movimiento y su lote, y lo que se saca vuelve. No se puede meter más de lo que falta.
- Un aparato de medida solo se mete si se puede medir con él, y no puede estar a la vez en otro maletín ni a nombre de una persona.
- **Contarlo** es decir cuántos hay de cada cosa. Lo que no está deja de constar; no se inventa si se gastó o se perdió. Si falta algo se avisa al
  almacén. Un aparato que no aparece queda fuera de servicio. Cada cuenta se guarda y no se cambia.
- Lo prepara quien lleva el almacén. Quien lleva el maletín ve el suyo y lo cuenta.
- Los turnos se traen de una hoja con **una fila por persona y día**. Se guardan como cambios de un día, así que el plan ya los tiene en cuenta.
- Primero se comprueba y se dice qué le pasa a cada fila. **O entran todas o ninguna.** Repetir la hoja no hace nada, y un día que ya tiene otras
  horas solo cambia si se pide.

## Alternativas descartadas

- **Un almacén por maletín.** Llenaría la lista de almacenes y mezclaría lo que se puede coger con lo que ya lleva alguien.
- **Usar la dotación de cada persona.** Dice lo que tiene que tener quien hace un trabajo; un maletín cambia de manos con todo dentro.
- **Sacar los turnos que rotan de la hoja.** Quien los tiene escritos día a día ya sabe lo que toca; adivinar el ciclo daría errores callados.

## Consecuencias

- Migración 0159: cuatro tablas nuevas. Los datos que ya hay no cambian.
- El correo sirve para distinguir a dos personas con el mismo nombre en la hoja. No sale del programa.
