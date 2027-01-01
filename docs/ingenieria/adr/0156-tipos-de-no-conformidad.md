# 0156. Tipos de no conformidad

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Al apuntar una no conformidad había que acordarse de encargársela a alguien y de ponerle fecha, y cada uno la valoraba a su manera. Lo que pide una ley o un cliente se mezclaba con lo que se pone la casa.

## Decisión

- Cada organización define sus tipos: quién lleva las de ese tipo, quién autoriza aceptar algo fuera de lo pedido, lo menos grave que puede ser y los días para cerrarla según la gravedad. Lo más grave no puede tener más plazo que lo menos grave.
- Cada cambio es una versión que vale desde un día, nunca anterior a hoy. Cada no conformidad guarda la versión que valía cuando se le puso el tipo, así que un cambio no toca las que ya había.
- Un tipo retirado no se puede poner, pero las que lo tienen lo conservan.
- La fecha escrita a mano manda. Sin ella la pone el tipo, contando desde que se vio. Si era la del tipo y cambia la gravedad, cambia con ella.
- Una fecha es de la casa, de un contrato o de una ley. Las dos últimas avisan a quien planifica tres días antes y al pasarse, sin esperar los días de retraso que haya puesto la organización.
- Quien suple en una ausencia a la persona que autoriza puede autorizar por ella. Los avisos de quien falta ya llegaban a su suplente.

## Consecuencias

- Migración 0315: dos tablas vacías y dos columnas. Las que ya hay se quedan sin tipo y con la fecha como de la casa.
- No hacen falta tipos para apuntar: sin ninguno todo sigue como antes.
- Los tipos los cambia quien gestiona las tablas maestras.
