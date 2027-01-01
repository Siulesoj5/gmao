<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, mensajeDeError } from '#lib/api/client.ts';
  import { BLOQUES } from '#lib/features/marco/menu.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Personalizar la interfaz de una organización, para todos o por perfil: qué pantallas no salen en el menú y cuál se
   * abre al entrar. Se suma a lo que pongan las organizaciones de arriba, que aquí no se puede quitar. Es solo
   * presentación: quien tiene el permiso sigue pudiendo hacerlo (ADR 0202).
   */
  let { id }: { id: number } = $props();
  type Perfil = '' | 'administrador' | 'responsable' | 'tecnico' | 'operador' | 'consulta';
  const PERFILES: { valor: Perfil; nombre: string }[] = [
    { valor: '', nombre: 'Todos' },
    { valor: 'administrador', nombre: 'Administración' },
    { valor: 'responsable', nombre: 'Responsables' },
    { valor: 'tecnico', nombre: 'Técnicos' },
    { valor: 'operador', nombre: 'Operadores' },
    { valor: 'consulta', nombre: 'Consulta' },
  ];
  const secciones = BLOQUES.flat();
  let version = $state(0);
  const datos = $derived.by(() => {
    void version;
    return api('GET', '/api/organizaciones/{id}/interfaz', { params: { id } });
  });
  let perfil = $state<Perfil>('');
  let ocultas = $state<string[]>([]);
  let inicio = $state('');
  let ocupado = $state(false);

  /** Al elegir un perfil, el formulario parte de lo que tiene guardado. */
  async function elegir(p: Perfil) {
    perfil = p;
    const fila = (await datos).find((x) => x.perfil === p);
    ocultas = [...(fila?.propio.ocultas ?? [])];
    inicio = fila?.propio.inicio ?? '';
  }
  $effect(() => {
    void id;
    void elegir('');
  });

  async function guardar(e: SubmitEvent) {
    e.preventDefault();
    ocupado = true;
    try {
      await api('PUT', '/api/organizaciones/{id}/interfaz', {
        params: { id },
        body: { perfil, ocultas, inicio: inicio || null },
      });
      avisos.ok('Guardado');
      version++;
    } catch (err) {
      avisos.error(mensajeDeError(err));
    } finally {
      ocupado = false;
    }
  }
</script>

<Cargando promesa={datos}>
  {#snippet children(lista)}
    {@const fila = lista.find((x) => x.perfil === perfil)}
    {@const heredadas = fila?.heredado.ocultas ?? []}
    <form class="formulario" onsubmit={guardar}>
      <p class="muted">
        Quita del menú las pantallas que aquí no se usan y elige con cuál se entra. No quita ningún permiso: quien puede
        hacer algo lo sigue pudiendo hacer, aunque no lo vea en el menú. Lo que sale en «Mi resumen» se prepara en <a
          href={resolve('/paneles')}
        >
          los paneles de la organización
        </a>.
      </p>
      <label>
        Para
        <select value={perfil} onchange={(e) => elegir(e.currentTarget.value as Perfil)}>
          {#each PERFILES as p (p.valor)}<option value={p.valor}>{p.nombre}</option>{/each}
        </select>
      </label>
      <div class="secciones">
        {#each secciones as s (s.nombre)}
          <fieldset>
            <legend>{s.nombre}</legend>
            {#each s.paginas as p (p.ruta)}
              {@const arriba = heredadas.includes(p.ruta)}
              {#if arriba}
                <label class="casilla" title="La oculta una organización de arriba">
                  <input type="checkbox" checked disabled />
                  {p.nombre}<span class="muted"> (desde arriba)</span>
                </label>
              {:else}
                <label class="casilla">
                  <input type="checkbox" value={p.ruta} bind:group={ocultas} disabled={p.ruta === '/'} />
                  {p.nombre}
                </label>
              {/if}
            {/each}
          </fieldset>
        {/each}
      </div>
      <label>
        Al entrar, abrir
        <select bind:value={inicio}>
          <option value="">
            {fila?.heredado.inicio ? `La que diga arriba (${fila.heredado.inicio})` : 'Mi resumen'}
          </option>
          {#each secciones.flatMap((s) => s.paginas) as p (p.ruta)}
            {#if !ocultas.includes(p.ruta) && !heredadas.includes(p.ruta)}<option value={p.ruta}>
                {p.nombre}
              </option>{/if}
          {/each}
        </select>
      </label>
      <p class="muted">
        Queda así: {fila?.efectivo.ocultas.length ?? 0} pantallas ocultas{fila?.efectivo.inicio
          ? `, se entra en ${fila.efectivo.inicio}`
          : ''}.
      </p>
      <div><button class="btn primario" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar'}</button></div>
    </form>
  {/snippet}
</Cargando>

<style>
  .secciones {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
    gap: 10px;
  }
  fieldset {
    display: grid;
    gap: 4px;
  }
</style>
