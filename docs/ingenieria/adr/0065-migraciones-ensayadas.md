# 0065. Migraciones con copia previa, ensayo y comprobación

- Estado: Aceptada
- Fecha: 2026-12-30

## Contexto

Las migraciones se aplicaban con `wrangler d1 migrations apply` después de hacer una copia a mano. Si una fallaba a
mitad, la base podía quedar con parte de los cambios, y nada comprobaba después que estuvieran todas ni que las
relaciones siguieran bien. La guía de despliegue pedía la copia, pero no la hacía nadie por ti.

## Decisión

`npm run copia -- migrar [--remote --confirmar <base>]` hace, en este orden:

1. **Copia previa**, como `crear`, comprobada al abrirla.
2. **Qué falta**: compara `migrations/` con las aplicadas que constan en la propia copia (`d1_migrations`).
3. **Ensayo** en la copia, en memoria: cada migración en su propio punto de guardado (si falla, se deshace entera) y,
   al final, la base tiene que estar sana y con las relaciones bien. Si algo falla, se para y **no se toca la base
   real**.
4. **Aplicar** con Wrangler.
5. **Comprobar después** que constan todas y que no hay relaciones rotas. Si algo falla, dice qué copia restaurar y
   dónde está el procedimiento.

Cada paso queda en `registro.jsonl` con las migraciones aplicadas, el resultado y lo que tardó. El historial de lo
aplicado está además en `d1_migrations`, y la página «Versión y novedades» enseña si falta alguna
([0064](0064-versiones-y-retirada.md)).

## Alternativas descartadas

- **Revertir con migraciones «hacia atrás».** SQLite no deshace todos los cambios de esquema y lo escrito después se
  perdería; la vuelta atrás es la copia previa, que se ensaya ([0062](0062-plan-de-continuidad.md)).
- **Ensayar en una base de Cloudflare aparte.** Tarda más y cuesta una base nueva; el ensayo en memoria usa el mismo
  SQLite con los mismos datos.

## Consecuencias

- Una migración que no se puede aplicar a los datos reales se descubre antes de tocarlos.
- Si falla al aplicarla de verdad (un corte, por ejemplo), la recuperación es restaurar la copia previa: está
  documentada en `despliegue.md` y la dice el propio programa.
