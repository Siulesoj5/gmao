# 0061. Aviso de copias que fallan y copias de pruebas que no van a producción

- Estado: Aceptada
- Fecha: 2026-12-30

## Contexto

Las copias de seguridad las hace un programa aparte (`npm run copia`, [0025](0025-copias-de-seguridad.md)), en un equipo
de la empresa y fuera de Cloudflare. Lo que pasaba solo quedaba en un `registro.jsonl` al lado de las copias: si una
fallaba, o si el equipo que las programa se apagaba, nadie se enteraba hasta que hiciera falta una. Además, el
programa restauraba cualquier copia en cualquier base de datos vacía, también una copia de una instalación de pruebas
(con datos inventados) en la base de datos de producción.

## Decisión

- **El programa de copias informa al GMAO.** Con `GMAO_API` y `GMAO_CREDENCIAL` (una cuenta técnica), después de cada
  copia, comprobación o restauración manda qué hizo, cómo acabó, la copia, su tamaño, lo que tardó y, si falló, el
  motivo. También si falla. No manda la copia ni su clave. Si no puede informar lo dice, pero no cambia el resultado.
- **Solo informa una cuenta técnica que gestione los ajustes** (`POST /api/copias/registro`). Una persona con sesión no
  puede apuntar copias que no se han hecho. Lo informado no se cambia ni se borra por la API.
- **El estado se calcula** (`alertaCopias`): si la última copia falló, si no consta ninguna buena, si la última buena
  tiene más de 26 horas (una copia diaria con margen) o si la última comprobación o restauración falló. Mientras no se
  haya informado nada no se avisa: el aviso es para quien ya ha puesto el programa a informar.
- **Una tarea automática cada hora** avisa a quien gestiona los ajustes, una sola vez al día. La consola y
  Configuración enseñan el estado y lo informado.
- **Pruebas y producción.** La instalación dice si es de pruebas con el ajuste `entorno`; sin él es de producción, que
  es lo prudente. Cada copia lo guarda en su manifiesto y `restaurar` comprueba, antes de tocar el destino, que una copia
  de pruebas no va a producción. El destino es de producción con `--remote` salvo `--entorno-destino prueba`. Lo que se
  restaura en pruebas queda marcado como de pruebas. Las copias de antes de guardar el entorno cuentan como de
  producción.
- El ajuste `entorno` no se cambia desde el programa: lo pone quien instala, para que nadie desde dentro pueda quitar
  la protección.

## Alternativas descartadas

- **Que el GMAO haga las copias.** Seguirían dentro de la cuenta de Cloudflare, que es lo que se quiere evitar.
- **Detectar la falta de copias por el `registro.jsonl`.** Está en el equipo de las copias: si ese equipo falla, nadie
  lo lee.
- **Decir el entorno con un argumento al hacer la copia.** Depende de acordarse cada vez; el ajuste va con los datos.

## Consecuencias

- Si el equipo de las copias deja de funcionar, el GMAO lo nota en 26 horas.
- Una cuenta técnica con permiso para gestionar los ajustes vive en el equipo de las copias: su credencial se guarda
  como la clave de las copias y se revoca si el equipo se pierde.
- Restaurar solo una organización, las copias incrementales y la protección contra el borrado de las copias (que
  depende de dónde se guarden) siguen sin estar hechas.
