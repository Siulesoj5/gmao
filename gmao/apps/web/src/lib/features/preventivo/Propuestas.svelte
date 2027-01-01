<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import { diaCorto } from '#lib/features/ordenes/lista.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Las órdenes del preventivo que esperan a que alguien las acepte. Se aceptan varias a la vez; para decir que no a
   * una se abre, porque hace falta poner hasta cuándo.
   */
  let { alCambiar }: { alCambiar: () => void } = $props();
  const datos = api('GET', '/api/planes/propuestas').catch(() => []);
  let elegidas = $state<number[]>([]);
  void datos.then((l) => (elegidas = l.map((p) => p.id)));
  const form = new EstadoForm();
  const POR = { plan: 'Lo pide el plan', organizacion: '', tope: 'Hoy ya se han mandado muchas' } as const;

  const aceptar = () =>
    form.run(async () => {
      const r = await api('POST', '/api/planes/propuestas', { body: { ordenes: elegidas } });
      avisos.ok(r.aceptadas === 1 ? 'Aceptada: ya se puede asignar' : `Aceptadas ${r.aceptadas}: ya se pueden asignar`);
      alCambiar();
    });
</script>

{#await datos then lista}
  {#if lista.length}
    <section class="panel">
      <h2>{lista.length === 1 ? 'Una propuesta por aceptar' : `${lista.length} propuestas por aceptar`}</h2>
      <ul>
        {#each lista as p (p.id)}
          <li>
            <input type="checkbox" value={p.id} bind:group={elegidas} aria-label="Aceptar «{p.titulo}»" />
            <span>
              <a href={resolve('/ordenes/[id]', { id: String(p.id) })}>{p.titulo}</a>
              <span class="muted">
                {p.activo_codigo} · {p.activo_nombre}{p.toca ? ` · tocaba el ${diaCorto(p.toca)}` : ''}{p.horas
                  ? ` · ${numero(p.horas)} h`
                  : ''}{POR[p.por] ? ` · ${POR[p.por]}` : ''}
              </span>
            </span>
          </li>
        {/each}
      </ul>
      <div class="fila">
        <button
          class="btn primario"
          type="button"
          disabled={form.ocupado || !elegidas.length}
          onclick={() => void aceptar()}
        >
          {elegidas.length === lista.length && lista.length > 1 ? 'Aceptar todas' : `Aceptar (${elegidas.length})`}
        </button>
        <span class="muted">Para dejar una para otro día, ábrela.</span>
      </div>
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    </section>
  {/if}
{/await}

<style>
  section {
    display: grid;
    gap: 10px;
    margin-bottom: 18px;
  }
  h2 {
    margin: 0;
    font-size: 16px;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 8px;
  }
  li {
    display: grid;
    grid-template-columns: 20px minmax(0, 1fr);
    gap: 8px;
    align-items: start;
  }
  li input {
    margin-top: 4px;
  }
  li .muted {
    display: block;
    font-size: 13px;
  }
  .fila {
    flex-wrap: wrap;
  }
</style>
