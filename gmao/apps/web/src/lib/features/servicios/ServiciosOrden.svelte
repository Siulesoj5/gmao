<script lang="ts">
  import { untrack } from 'svelte';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import Materiales from './Materiales.svelte';
  import Ofertas from './Ofertas.svelte';
  import Reclamaciones from './Reclamaciones.svelte';
  import Recepcion from './Recepcion.svelte';
  import Tiempos from './Tiempos.svelte';
  import Visitas from './Visitas.svelte';

  /** Lo que se trata con el proveedor de la orden. Si no hay nada y no se puede empezar, no sale. */
  type Orden = Respuesta<'/api/ordenes/{id}'>;
  let { orden, alCambiar }: { orden: Orden; alCambiar: () => void } = $props();
  const o = untrack(() => orden);
  const sesion = leerSesion();
  const planifica = sesion.puede('ordenes.planificar');
  const acabada = ['terminada', 'cerrada', 'cancelada'].includes(o.estado);
  const cerrada = ['cerrada', 'cancelada'].includes(o.estado);
  const deFuera = o.ejecucion !== 'interna' || !!o.cobertura.id;
  const servicios = sesion.tieneModulo('externos')
    ? api('GET', '/api/ordenes/{id}/servicios', { params: { id: o.id } })
    : null;
</script>

{#if servicios}
  <Cargando promesa={servicios} callado>
    {#snippet children(s)}
      {#if s.ofertas && (s.ofertas.length || (planifica && !acabada))}
        <Ofertas orden={o} ofertas={s.ofertas} puede={planifica && !acabada} {alCambiar} />
      {/if}
      {#if s.visitas.length || (planifica && deFuera && !acabada)}
        <Visitas orden={o.id} visitas={s.visitas} puede={planifica} nuevas={deFuera && !acabada} {alCambiar} />
      {/if}
      {#if s.tiempos || (planifica && deFuera && !cerrada)}
        <Tiempos orden={o.id} tiempos={s.tiempos} puede={planifica && !cerrada} {alCambiar} />
      {/if}
      {#if s.materiales.length || (planifica && deFuera && !cerrada)}
        <Materiales orden={o.id} materiales={s.materiales} puede={planifica} nuevos={deFuera && !cerrada} {alCambiar} />
      {/if}
      {#if s.criterios || s.recepciones.length || (planifica && deFuera && !cerrada)}
        <Recepcion
          orden={o}
          criterios={s.criterios}
          recepciones={s.recepciones}
          puede={planifica && deFuera && !cerrada}
          {alCambiar}
        />
      {/if}
      {#if s.reclamaciones.length || (planifica && o.cobertura.id && o.estado !== 'cancelada')}
        <Reclamaciones
          orden={o}
          reclamaciones={s.reclamaciones}
          puede={planifica && o.estado !== 'cancelada'}
          {alCambiar}
        />
      {/if}
    {/snippet}
  </Cargando>
{/if}
