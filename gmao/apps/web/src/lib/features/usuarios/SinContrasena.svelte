<script lang="ts">
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { descargarCsv } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { contrasenaAlAzar } from './contrasenas.ts';

  /**
   * Quien se ha dado de alta desde una hoja entra sin contraseña. Aquí se le pone a cada persona la suya, al azar y de
   * un solo uso, y se baja la lista para repartirla. Va de una en una: si se corta, las que faltan siguen saliendo.
   */
  let { personas, hecho }: { personas: Respuesta<'/api/usuarios'>; hecho: () => void } = $props();
  const faltan = $derived(
    personas.filter((p) => p.sin_contrasena && p.principal && p.activo && p.relacion_estado === 'activa' && !p.tecnica),
  );
  let van = $state<number | null>(null);

  async function dar() {
    if (van !== null) return;
    const para = [...faltan];
    const lista: string[][] = [];
    let fallo = '';
    van = 0;
    for (const p of para) {
      const password = contrasenaAlAzar();
      try {
        await api('POST', '/api/usuarios/{id}/contrasena', { params: { id: p.id }, body: { password } });
      } catch (err) {
        fallo = mensajeDeError(err);
        break;
      }
      lista.push([p.nombre, p.email, password]);
      van = lista.length;
    }
    if (lista.length) descargarCsv('contrasenas-de-un-solo-uso.csv', ['nombre', 'email', 'contrasena'], lista);
    if (fallo) avisos.error(`Se ha quedado en ${String(lista.length)} de ${String(para.length)}: ${fallo}`);
    else avisos.ok('La lista se ha bajado. Dale a cada persona la suya y borra el archivo.');
    van = null;
    hecho();
  }
</script>

{#if faltan.length || van !== null}
  <div class="panel sin-contrasena" role="status">
    <p>
      <strong>
        {faltan.length === 1
          ? `${faltan[0]!.nombre} todavía no puede entrar`
          : `${String(faltan.length)} personas todavía no pueden entrar`}
      </strong>
      porque no tienen contraseña. Se les puede dar trabajo igualmente. Al dársela se baja una lista con la de cada una, y
      la cambian la primera vez que entran.
    </p>
    <button class="btn" type="button" disabled={van !== null} onclick={dar}>
      <Icono nombre="lock" tamano={15} />{van === null ? 'Darles contraseña' : `Van ${String(van)}…`}
    </button>
  </div>
{/if}

<style>
  .sin-contrasena {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px;
  }
  .sin-contrasena p {
    flex: 1 1 280px;
    margin: 0;
  }
</style>
