# 0165. Hojas de cálculo, planos y copias de autómatas

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Solo se podían guardar fotos y PDF. El plano eléctrico, la hoja con los repuestos o la copia del programa del autómata se quedaban en el ordenador de alguien, que es justo lo que falta el día que la máquina no arranca.

## Decisión

- Se admite además una lista cerrada de terminaciones de ofimática, planos y copias de autómatas. El navegador no suele saber qué es un plano, así que manda la terminación y, donde el formato tiene una firma conocida, se comprueba que el contenido encaja.
- Un programa no entra, tenga el nombre que tenga.
- Solo se descargan, con un tipo que el navegador no interpreta. No hay visor.
- Se retiene, como ya se hacía con los PDF, lo que lleva macros, programas u objetos incrustados, y el ZIP cifrado o que no se puede leer. Se mira el índice del ZIP (APPNOTE.TXT 4.3.12), sin descomprimir nada.
- Los títulos de las personas siguen siendo una foto o un PDF.

## Consecuencias

- No es un antivirus: de los formatos propios de cada fabricante solo se comprueba que no sean un programa.
- Sigue el límite de 1,5 MB por archivo, porque se guardan en la base de datos. Un modelo grande tendrá que ir por enlace hasta que haya un almacén de archivos aparte.
- No lleva migración.
