# 0154. Pantallas del taller

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

En muchos talleres hay una tele con lo que está parado y lo que toca hoy. Para tenerla había que dejar abierta la cuenta de alguien, con todo lo que esa persona puede ver y hacer, delante de cualquiera que pase.

## Decisión

- Cada pantalla tiene su enlace, `/pantalla#código`. El código son 32 bytes al azar. Va detrás de «#», que el navegador no manda al servidor, y viaja en la cabecera `Authorization`, no en la dirección. En la base solo queda su resumen.
- El código solo abre `GET /api/pantalla`. No crea sesión, y ninguna otra ruta lo acepta.
- Se elige qué enseña de una lista cerrada de cuatro cosas y, si se quiere, solo las máquinas de un sitio. Salen códigos y nombres de máquinas, números de orden, estados y fechas. No salen nombres de personas, títulos ni otros textos escritos a mano, ni dinero.
- La prepara quien administra la organización. Apagarla, hacer otro enlace o borrarla la corta en la siguiente consulta, como mucho un minuto después. También se corta si la organización se archiva.
- Cada cambio queda en la auditoría, sin el código. Se apunta cuándo se vio por última vez, como mucho cada cinco minutos.
- Si se va la conexión se sigue viendo lo último, con la hora que tiene.

## Consecuencias

- Quien copie el enlace ve lo mismo que la pantalla hasta que se haga otro. Por eso no lleva nada reservado.
- No hay avisos sonoros ni se puede tocar nada en ella.
