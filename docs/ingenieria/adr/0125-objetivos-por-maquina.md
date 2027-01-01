# 0125. Objetivos por máquina o por sitio, y alertas que siguen abiertas

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Había un solo objetivo por indicador para toda la organización ([ADR 0055](0055-indicadores.md)). Una prensa vieja y un centro de mecanizado nuevo no pueden tener el mismo. Y el aviso de los indicadores lejos de su objetivo se repetía cada mes sin que constara quién lo miraba.

## Decisión

- Un objetivo puede ser de una máquina, de un sitio o de toda la organización. Manda el más cercano: el de la máquina, el del sitio en que está, el del sitio de más arriba y, por último, el general. La pantalla dice de quién es.
- Al quitar el de una máquina vuelve a valer el de más arriba.
- Un recuento (órdenes sin terminar) solo se compara con un objetivo puesto para eso mismo: el de toda la planta no dice nada de una máquina.
- Los indicadores se pueden ver de un sitio, con todo lo que hay dentro.
- Al cerrar el mes, un indicador de la organización que lleva lejos de su objetivo los meses que diga el objetivo abre una alerta. Se avisa una vez.
- La alerta se cierra cuando el indicador llega a su objetivo. Si solo se queda cerca sigue abierta, para que no se abra y se cierre cada mes. Un mes que no se puede calcular no la mueve.
- Alguien puede decir que lo mira y qué va a hacer. No la cierra.

## Consecuencias

- Solo avisan los objetivos de toda la organización, que son los que se guardan al cerrar el mes. Los de una máquina se ven al mirarla.
- Se usa el sitio en que está la máquina hoy, también para los periodos de antes.
- Volver a calcular un mes cerrado no cambia las alertas.
