<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { api, mensajeDeError } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import {
    AMBITOS,
    atiende,
    CLASES,
    ESTADOS,
    type EstadoExpediente,
    PRIORIDADES,
    TIPOS,
    type TipoExpediente,
    tonoEstado,
  } from '#lib/features/soporte/etiquetas.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Soporte: los expedientes que ve cada uno (los suyos; quien administra, los de su organización; el soporte, todos),
   * abrir uno nuevo y las soluciones que ya sirvieron a otros.
   */
  const sesion = leerSesion();
  const deSoporte = $derived(atiende(sesion.yo?.rol));
  let filtro = $state<EstadoExpediente | ''>('');
  let lista = $state(api('GET', '/api/expedientes'));
  const recargar = () => (lista = api('GET', '/api/expedientes', { query: filtro ? { estado: filtro } : {} }));
  const conocimiento = api('GET', '/api/expedientes/conocimiento');

  const tipos = $derived((Object.keys(TIPOS) as TipoExpediente[]).filter((t) => t !== 'mantenimiento' || deSoporte));
  let nuevo = $state({
    tipo: 'incidencia' as TipoExpediente,
    titulo: '',
    descripcion: '',
    prioridad: 3 as 1 | 2 | 3 | 4,
    ambito: '',
    clase: '',
  });

  async function abrir(e: SubmitEvent) {
    e.preventDefault();
    try {
      const tecnico = nuevo.tipo === 'mantenimiento';
      const r = await api('POST', '/api/expedientes', {
        body: {
          tipo: nuevo.tipo,
          titulo: nuevo.titulo,
          descripcion: nuevo.descripcion,
          prioridad: nuevo.prioridad,
          ...(tecnico ? { ambito: nuevo.ambito, clase: nuevo.clase } : {}),
        },
      });
      avisos.ok(`Expediente ${r.id} abierto`);
      await goto(resolve('/soporte/[id]', { id: String(r.id) }));
    } catch (err) {
      avisos.error(mensajeDeError(err));
    }
  }
</script>

<h1>Soporte</h1>
<p class="muted">
  Cada expediente lleva la versión instalada y el entorno, y unos plazos según la prioridad: urgente, respuesta en 1 h y
  solución en 8 h; alta, 4 h y 24 h; normal, 8 h y 3 días; baja, 1 día y 7 días.
</p>

<details>
  <summary>Abrir un expediente</summary>
  <form class="formulario" onsubmit={abrir}>
    <label>
      Qué es
      <select bind:value={nuevo.tipo}>
        {#each tipos as t (t)}<option value={t}>{TIPOS[t]}</option>{/each}
      </select>
    </label>
    <label>
      Prioridad
      <select bind:value={nuevo.prioridad}>
        {#each [1, 2, 3, 4] as const as p (p)}<option value={p}>{PRIORIDADES[p]}</option>{/each}
      </select>
    </label>
    <label>Título <input bind:value={nuevo.titulo} required maxlength="200" /></label>
    <label>
      Qué pasa, desde cuándo y qué has probado
      <textarea bind:value={nuevo.descripcion} maxlength="4000"></textarea>
    </label>
    {#if nuevo.tipo === 'mantenimiento'}
      <label>
        Parte de la plataforma
        <select bind:value={nuevo.ambito} required>
          <option value="" disabled>Elige</option>
          {#each Object.entries(AMBITOS) as [k, v] (k)}<option value={k}>{v}</option>{/each}
        </select>
      </label>
      <label>
        Clase
        <select bind:value={nuevo.clase} required>
          <option value="" disabled>Elige</option>
          {#each Object.entries(CLASES) as [k, v] (k)}<option value={k}>{v}</option>{/each}
        </select>
      </label>
    {/if}
    <div><button class="btn primario">Abrir</button></div>
  </form>
</details>

<h2 class="doc-seccion">Expedientes</h2>
<label>
  Estado
  <select bind:value={filtro} onchange={recargar}>
    <option value="">Todos</option>
    {#each Object.entries(ESTADOS) as [k, v] (k)}<option value={k}>{v}</option>{/each}
  </select>
</label>
<Cargando promesa={lista}>
  {#snippet children(expedientes)}
    {#if expedientes.length}
      <div class="tabla-ancha">
        <table>
          <thead>
            <tr>
              <th>Número</th><th>Expediente</th><th>Prioridad</th><th>Estado</th><th>Plazo</th>
              {#if deSoporte}<th>Organización</th><th>Asignado</th>{/if}
            </tr>
          </thead>
          <tbody>
            {#each expedientes as e (e.id)}
              <tr>
                <td><a href={resolve('/soporte/[id]', { id: String(e.id) })}>{e.id}</a></td>
                <td>
                  {e.titulo}
                  <div class="muted">{TIPOS[e.tipo]} · {e.abierto_por} · {fechaHora(e.creado)}</div>
                </td>
                <td>{PRIORIDADES[e.prioridad as 1 | 2 | 3 | 4]}</td>
                <td><span class="chapa {tonoEstado(e.estado)}">{ESTADOS[e.estado]}</span></td>
                <td>
                  {#if e.fuera_de_plazo}<span class="chapa alerta">Fuera de plazo</span>
                  {:else if e.estado === 'resuelto' || e.estado === 'cerrado'}—
                  {:else}{fechaHora(e.vence_resolucion)}{/if}
                </td>
                {#if deSoporte}<td>{e.organizacion}</td><td>{e.asignado ?? '—'}</td>{/if}
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {:else}
      <p class="muted">No hay expedientes.</p>
    {/if}
  {/snippet}
</Cargando>

<h2 class="doc-seccion">Soluciones conocidas</h2>
<Cargando promesa={conocimiento}>
  {#snippet children(k)}
    {#if k.length}
      {#each k as s (s.id)}
        <details>
          <summary>{s.titulo} <span class="muted">· {TIPOS[s.tipo]}</span></summary>
          <p>{s.solucion}</p>
          {#if s.causa_raiz}<p class="muted">Causa: {s.causa_raiz}</p>{/if}
        </details>
      {/each}
    {:else}
      <p class="muted">Todavía no hay soluciones publicadas.</p>
    {/if}
  {/snippet}
</Cargando>
