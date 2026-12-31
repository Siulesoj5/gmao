# Despliegue en Cloudflare

El GMAO corre en Cloudflare Workers con la base de datos en D1. El plan gratuito basta para un taller.

El plan gratuito deja leer 5 millones de filas de D1 al día (se cuenta de medianoche a medianoche, UTC) y ese cupo es
de **toda la cuenta**: si el GMAO lo gasta, dejan de funcionar también las demás aplicaciones de la cuenta que usen D1.
Las pruebas vigilan que ninguna consulta lea tablas enteras una y otra vez (ver `pruebas.md`).

## Lo que hace falta

- Una cuenta de Cloudflare.
- Un token de API con la plantilla «Edit Cloudflare Workers» y, además, el permiso **Account → D1 → Edit**,
  limitado a tu cuenta. Se guarda en la variable `CLOUDFLARE_API_TOKEN`; nunca en el repositorio.

## Pasos

```sh
cd gmao
npm ci
npx wrangler d1 create gmao                       # crea la base de datos y enseña su id
# pon ese id en apps/server/wrangler.toml (database_id)
npx wrangler d1 migrations apply gmao --remote -c apps/server/wrangler.toml
openssl rand -base64 32 | npx wrangler secret put CLAVE_SECRETOS -c apps/server/wrangler.toml
npm run build                                     # compila la pantalla en apps/web/build
npm run deploy -w apps/server                     # sube el Worker con la pantalla
```

Al abrir la dirección que da Cloudflare (`https://gmao.<tu-subdominio>.workers.dev`), el programa pide crear la cuenta
de administrador. Después, en Configuración, pon el enlace al código fuente (licencia AGPL).

`CLAVE_SECRETOS` cifra los secretos del segundo factor. Guarda una copia fuera de Cloudflare: sin ella hay que
restablecer el segundo factor de todas las personas.

## Si el único administrador se queda fuera

Si ha perdido el móvil y los códigos de recuperación, y no hay nadie más que administre, se quita su segundo factor en la
base de datos. La próxima vez que entre con su contraseña tendrá que configurarlo de nuevo:

```sh
npx wrangler d1 execute gmao --remote -c apps/server/wrangler.toml --command \
  "DELETE FROM segundo_factor WHERE usuario_id = (SELECT id FROM usuarios WHERE email = 'su@email')"
```

## Copias de seguridad

Se hacen con `npm run copia`, desde `gmao/`. Lo que guarda y por qué está en el
[ADR 0025](adr/0025-copias-de-seguridad.md).

```sh
openssl rand -base64 32                           # una vez: es la clave de las copias
export CLAVE_COPIAS='…'                           # guárdala fuera de Cloudflare y del equipo donde estén las copias
npm run copia -- crear --remote --carpeta ~/copias-gmao
npm run copia -- comprobar ~/copias-gmao/gmao-….gmaocopia
```

Lleva cada copia a un sitio que no dependa de la cuenta de Cloudflare y donde quien usa el GMAO no pueda borrarla. Para
hacerlas solas, programa la orden `crear` en un equipo de la empresa, fuera de horas de trabajo.

**Ensayo.** Cada pocos meses, y antes de fiarse de las copias, restaura una en una base de datos nueva. No toca la buena:

```sh
npx wrangler d1 create gmao-ensayo
npm run copia -- restaurar ~/copias-gmao/gmao-….gmaocopia --destino gmao-ensayo --remote --confirmar gmao-ensayo
```

Lo que ha tardado queda en `registro.jsonl`, al lado de la copia, y, si el programa de copias informa al GMAO, en
Configuración, donde se registra como ensayo de un servicio del plan de continuidad y se compara con sus objetivos
([ADR 0062](adr/0062-plan-de-continuidad.md)). Después borra la base de datos del ensayo.

**Aviso si una falla.** Para que el programa sepa cómo van las copias, crea una cuenta técnica con un rol que gestione
los ajustes y pasa su credencial al programa de copias. Cada copia, comprobación y restauración, buena o mala, se
informa al programa; si la última copia falla, si la última comprobación o restauración falla o si pasan más de 26
horas sin una copia buena, avisa una vez al día a quien gestiona los ajustes. Se ve en Configuración, con lo informado.
No se manda la copia ni su clave.

```sh
export GMAO_API='https://…'                       # la dirección del programa
export GMAO_CREDENCIAL='…'                        # la de la cuenta técnica de las copias
npm run copia -- crear --remote --carpeta ~/copias-gmao
```

**Pruebas y producción.** Una instalación de pruebas se marca con el ajuste `entorno` = `prueba`
(`npx wrangler d1 execute <base> --remote --command "INSERT INTO ajustes (clave, valor) VALUES ('entorno', 'prueba')"`).
Sus copias lo llevan y `restaurar` se niega a ponerlas sobre producción antes de tocar el destino. El destino es de
producción con `--remote` y de pruebas sin él; `--entorno-destino prueba` dice que una base de Cloudflare es de
pruebas, y lo restaurado en pruebas queda marcado como de pruebas.

**Una organización sola.** Para ver cómo estaban los datos de una organización, restáurala sola en una base de
pruebas nueva. Lleva lo que hereda de arriba y los catálogos comunes; las personas de otras organizaciones que aparecen
quedan sin datos personales. Nunca va a producción: lo que haya que recuperar se corrige a mano en la real
([ADR 0063](adr/0063-restaurar-una-organizacion.md)).

```sh
npx wrangler d1 create gmao-ensayo
npm run copia -- restaurar ~/copias-gmao/gmao-….gmaocopia --destino gmao-ensayo --remote --confirmar gmao-ensayo \
  --entorno-destino prueba --organizacion 2
```

**Si se pierde todo**, restaura igual en una base de datos nueva, pon su id en `wrangler.toml`, vuelve a poner la misma
`CLAVE_SECRETOS` y despliega. Todas las personas tienen que entrar de nuevo y hay que dar otra credencial a cada
integración.

**Si lo que falla es algo de estos días** (una migración, un borrado), es más rápido volver atrás en la misma base de datos.
Se pierde lo que se haya hecho desde ese momento:

```sh
npx wrangler d1 time-travel restore gmao --timestamp 2026-12-28T10:00:00Z -c apps/server/wrangler.toml
```

## Actualizar

En «Versión y novedades» se ve qué versión está instalada y, para quien gestiona los ajustes, si a la base de datos le falta alguna migración ([ADR 0064](adr/0064-versiones-y-retirada.md)).

Cada versión nueva: `npm run build`, aplicar las migraciones nuevas y `npm run deploy`. Las migraciones se aplican con
`npm run copia -- migrar`, que hace antes una copia, las ensaya en ella y solo si salen bien las aplica; después
comprueba que están todas y que las relaciones cuadran ([ADR 0065](adr/0065-migraciones-ensayadas.md)):

```sh
npm run copia -- migrar --remote --confirmar gmao --carpeta ~/copias-gmao
```

Si falla en el ensayo, no se ha tocado nada: corrige la migración. Si falla al aplicarla, restaura la copia que acaba
de hacer (la dice el mensaje) como en «Si se pierde todo».

Antes de una actualización que no sea urgente, anúnciala en «Versión y novedades» con 24 horas de aviso, dentro de la
ventana de la instalación y diciendo cómo se comprobó ([ADR 0069](adr/0069-actualizaciones-anunciadas.md)). No hace
falta marcarla como hecha: la tarea de cada hora ve la versión nueva en marcha y lo hace.

## Entornos: de desarrollo a producción

Cada instalación tiene un solo programa para todas sus organizaciones, así que el programa se promueve de instalación en
instalación ([ADR 0068](adr/0068-ambitos-de-entorno.md)):

1. **Desarrollo**: en local, con `npm run dev` y la base local.
2. **Pruebas o preproducción**: otra instalación (otro Worker con su propia base D1), con la base marcada como de
   pruebas (ajuste `entorno` = `prueba`, ver «Copias de seguridad»). Sus datos, si hacen falta, se restauran de una copia
   de producción con `--entorno-destino prueba`.
3. **Producción**.

Se promueve siempre la misma versión: se despliega en pruebas, se aplican allí las migraciones con `npm run copia --
migrar`, se comprueba en «Versión y novedades» que la versión es la nueva y la base está al día, y solo entonces se hace
lo mismo en producción. Los datos solo bajan de producción a pruebas, nunca suben.

Dentro de una instalación, los entornos de una organización (desarrollo, pruebas, preproducción, formación o simulación)
se crean desde Administración. Todos tienen las mismas barreras: no cambian nada real.
