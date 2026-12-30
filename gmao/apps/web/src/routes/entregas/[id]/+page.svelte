<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import Cosas from '#lib/features/entregas/Cosas.svelte';
  import Dar from '#lib/features/entregas/Dar.svelte';
  import type { Ficha } from '#lib/features/entregas/vista.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { fecha, fechaLocal, numero } from '#lib/ui/formato.ts';

  /** Lo que tiene una persona. Al imprimirla sale el justificante, con sitio para firmar. */
  const id = $derived(Number(page.params.id));
  let ficha = $state.raw<Ficha | null>(null);
  let dando = $state(false);
  const leer = async () => {
    ficha = await api('GET', '/api/entregas/personas/{id}', { params: { id } });
  };
  const carga = $derived((void id, leer()));
</script>

<p class="no-imprimir"><a href={resolve('/entregas')}>← Herramientas y EPI</a></p>
<Cargando promesa={carga}>
  {#if ficha}
    <h1>{ficha.nombre}</h1>
    <p class="solo-imprimir">Herramientas y equipos de protección a su nombre el {fecha(fechaLocal())}.</p>
    {#if dando}
      <Dar
        persona_id={id}
        alGuardar={() => {
          dando = false;
          void leer();
        }}
        alCancelar={() => (dando = false)}
      />
    {:else}
      <div class="fila no-imprimir">
        <button class="btn primario" type="button" onclick={() => (dando = true)}>
          <Icono nombre="plus" tamano={15} />Darle algo
        </button>
        <button class="btn" type="button" onclick={() => print()}>
          <Icono nombre="printer" tamano={15} />Imprimir justificante
        </button>
      </div>
    {/if}
    {#if ficha.dotacion.length}
      <h2>Lo que tiene que tener</h2>
      <ul class="dotacion">
        {#each ficha.dotacion as d (d.nombre)}
          <li>
            <span class="chapa {d.falta ? 'alerta' : 'bien'}">{d.falta ? 'Falta' : 'Lo tiene'}</span>
            {d.nombre}{d.cantidad > 1 ? `: tiene ${numero(d.tiene)} de ${numero(d.cantidad)}` : ''}
          </li>
        {/each}
      </ul>
    {/if}
    <h2>Lo que tiene</h2>
    <Cosas {ficha} persona_id={id} alCambiar={leer} />
    <div class="solo-imprimir firmas">
      <div>Quien lo entrega</div>
      <div>{ficha.nombre}</div>
    </div>
  {/if}
</Cargando>

<style>
  .fila {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin: 12px 0;
  }
  .dotacion {
    list-style: none;
    padding: 0;
    display: grid;
    gap: 6px;
  }
  .solo-imprimir {
    display: none;
  }
  @media print {
    .solo-imprimir {
      display: block;
    }
    .firmas {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 40px;
      margin-top: 90px;
    }
    .firmas div {
      border-top: 1px solid #000;
      padding-top: 4px;
    }
  }
</style>
