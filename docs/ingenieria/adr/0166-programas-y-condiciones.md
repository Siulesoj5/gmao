# 0166. Los programas de una máquina y cómo trabaja

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Cuando se avería un autómata hace falta saber qué versión llevaba y tener su copia. Y de cada máquina no había dónde apuntar si trabaja a turnos, si está entre polvo o qué energías tiene.

## Decisión

- De cada autómata, pantalla o variador se apunta el equipo, con qué programa se abre, quién tiene acceso y cada versión que se le ha cargado, con su fecha y el motivo del cambio. Las anteriores se quedan.
- La copia es un archivo de la misma máquina. Se guarda su huella, y mientras sea la copia de una versión no se puede borrar.
- Se pide quién guarda la clave, nunca la clave.
- Desde aquí no se carga ni se ejecuta nada en la máquina.
- Aparte, la ficha dice cuánto trabaja la máquina, en qué sitio está y qué energías tiene. Las energías son las que hay que separar al consignar (RD 1215/1997, anexo I; NTP 1117 del INSST, 2018).

## Consecuencias

- Migración 0324: tres tablas vacías.
- Cómo se consigna sigue escrito en el apartado de seguridad. Las energías no lo sustituyen.
