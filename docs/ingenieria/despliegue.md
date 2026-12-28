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

## Actualizar

Cada versión nueva: `npm run build`, aplicar las migraciones nuevas (`migrations apply … --remote`) y `npm run deploy`.
