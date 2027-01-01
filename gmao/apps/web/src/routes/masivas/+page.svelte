<script lang="ts">
  import { api, mensajeDeError } from '#lib/api/client.ts';
  import { page } from '$app/state';
  import { type FilaMaestra, leerLista } from '#lib/features/maestros/listas.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import type { Permiso } from '#lib/features/sesion/sesion.svelte.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { fecha } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Cambios en bloque: se elige la operación y las fichas, se simula (no cambia nada y dice qué pasaría con cada
   * una), y si convence se confirma. Cada ficha se cambia con las mismas reglas que una a una y el resultado dice qué
   * ha pasado con cada una. Lo que no es de la organización en la que se trabaja no se toca.
   */
  type Resultado = Awaited<ReturnType<typeof api<'POST', '/api/masivas'>>>;
  type Operacion = Resultado['operacion'];
  const OPERACIONES: {
    valor: Operacion;
    nombre: string;
    recurso: 'personas' | 'activos' | 'ordenes';
    motivo: boolean;
    permiso: Permiso;
  }[] = [
    {
      valor: 'personas.suspender',
      nombre: 'Suspender el acceso de personas',
      recurso: 'personas',
      motivo: true,
      permiso: 'usuarios.gestionar',
    },
    {
      valor: 'personas.reactivar',
      nombre: 'Volver a dar acceso a personas',
      recurso: 'personas',
      motivo: false,
      permiso: 'usuarios.gestionar',
    },
    {
      valor: 'activos.criticidad',
      nombre: 'Cambiar la criticidad de máquinas',
      recurso: 'activos',
      motivo: false,
      permiso: 'activos.editar',
    },
    {
      valor: 'activos.trasladar',
      nombre: 'Trasladar máquinas a otra ubicación',
      recurso: 'activos',
      motivo: true,
      permiso: 'activos.editar',
    },
    {
      valor: 'ordenes.planificar',
      nombre: 'Poner día y persona a órdenes',
      recurso: 'ordenes',
      motivo: false,
      permiso: 'ordenes.planificar',
    },
  ];
  const sesion = leerSesion();
  const disponibles = OPERACIONES.filter((o) => sesion.puede(o.permiso));
  // Desde la lista de órdenes se llega con las órdenes ya elegidas: ?operacion=ordenes.planificar&ids=3,8
  const pedida = disponibles.find((o) => o.valor === page.url.searchParams.get('operacion'))?.valor;
  let traidas: number[] = pedida ? (page.url.searchParams.get('ids') ?? '').split(',').map(Number).filter(Boolean) : [];
  let operacion = $state<Operacion | ''>(pedida ?? '');
  const def = $derived(OPERACIONES.find((o) => o.valor === operacion));

  type Ficha = { id: number; texto: string };
  let fichas = $state<Ficha[]>([]);
  let ubicaciones = $state<{ id: number; nombre: string }[]>([]);
  let elegidas = $state<number[]>([]);
  let buscar = $state('');
  let criticidad = $state<'A' | 'B' | 'C'>('A');
  let ubicacion = $state<number | null>(null);
  let personas = $state.raw<{ id: number; nombre: string }[]>([]);
  let motivosFecha = $state.raw<FilaMaestra[]>([]);
  let dia = $state('');
  let persona = $state(0);
  let motivoFecha = $state('');
  let hechas = $state(0);
  let motivo = $state('');
  let resultado = $state<Resultado | null>(null);
  let trabajando = $state(false);
  let error = $state('');

  $effect(() => {
    const r = def?.recurso;
    elegidas = traidas;
    traidas = [];
    resultado = null;
    if (!r) return;
    void (async () => {
      try {
        if (r === 'personas') {
          const l = await api('GET', '/api/usuarios');
          fichas = l.map((p) => ({ id: p.id, texto: `${p.nombre} · ${p.activo ? 'con acceso' : 'sin acceso'}` }));
        } else if (r === 'ordenes') {
          const [l, gente, motivos] = await Promise.all([
            api('GET', '/api/ordenes', { query: { estado: 'abiertas' } }),
            api('GET', '/api/asignables'),
            leerLista('motivos_fecha'),
          ]);
          personas = gente;
          motivosFecha = motivos.filas.filter((f) => f.activo);
          fichas = l
            .filter((o) => o.estado !== 'aviso' && o.estado !== 'terminada')
            .map((o) => ({
              id: o.id,
              texto: `${o.id} · ${o.titulo} · ${o.activo_codigo} · ${o.fecha_programada ? fecha(o.fecha_programada) : 'sin día'} · ${o.asignado ?? 'sin asignar'}`,
            }));
        } else {
          const l = await api('GET', '/api/activos');
          fichas = l.map((a) => ({
            id: a.id,
            texto: `${a.codigo} · ${a.nombre}${a.ubicacion ? ` · ${a.ubicacion}` : ''}`,
          }));
          ubicaciones = (await api('GET', '/api/ubicaciones')).map((u) => ({ id: u.id, nombre: u.nombre }));
        }
      } catch (e) {
        error = mensajeDeError(e);
      }
    })();
  });
  // Si cambia lo elegido, la simulación anterior ya no vale: hay que volver a simular antes de confirmar.
  $effect(() => {
    void elegidas;
    void criticidad;
    void [ubicacion, dia, persona, motivoFecha];
    resultado = null;
  });
  const q = $derived(buscar.trim().toLowerCase());
  const vistas = $derived(fichas.filter((f) => f.texto.toLowerCase().includes(q)));
  const alternar = (id: number) =>
    (elegidas = elegidas.includes(id) ? elegidas.filter((x) => x !== id) : [...elegidas, id]);

  const TANDA = 2;
  function juntar(a: Resultado, b: Resultado): Resultado {
    const suma = (k: keyof Resultado['resumen']) => a.resumen[k] + b.resumen[k];
    return {
      ...a,
      filas: [...a.filas, ...b.filas],
      avisos: [],
      resumen: {
        ...{ total: suma('total'), cambian: suma('cambian'), sin_cambio: suma('sin_cambio') },
        ...{ errores: suma('errores'), fuera: suma('fuera') },
      },
    };
  }
  function valores() {
    if (operacion === 'activos.criticidad') return { criticidad };
    if (operacion === 'activos.trasladar' && ubicacion !== null) return { ubicacion_id: ubicacion };
    if (operacion !== 'ordenes.planificar') return {};
    return {
      ...(dia ? { fecha_programada: dia } : {}),
      ...(persona ? { asignado_id: persona } : {}),
      ...(motivoFecha ? { motivo_fecha: motivoFecha } : {}),
    };
  }

  async function enviar(simular: boolean) {
    if (!operacion) return;
    trabajando = true;
    error = '';
    try {
      const pedir = (ids: number[]) =>
        api('POST', '/api/masivas', {
          body: {
            ...{ operacion: operacion as Operacion, ids, simular, valores: valores() },
            ...(motivo.trim() ? { motivo: motivo.trim() } : {}),
          },
        });
      if (simular) resultado = await pedir(elegidas);
      else {
        // De dos en dos: cada ficha mira muchas cosas, y así se ve cómo avanza.
        const ids = [...elegidas];
        let junto: Resultado | null = null;
        for (hechas = 0; hechas < ids.length; hechas += TANDA) {
          const x = await pedir(ids.slice(hechas, hechas + TANDA));
          junto = junto ? juntar(junto, x) : x;
          resultado = junto;
        }
      }
      if (!simular && resultado) avisos.ok(`Hecho: ${resultado.resumen.cambian} cambiadas`);
    } catch (e) {
      error = mensajeDeError(e);
    } finally {
      trabajando = false;
    }
  }
  const TEXTO: Record<Resultado['filas'][number]['resultado'], { texto: string; tono: string }> = {
    cambia: { texto: 'Cambiará', tono: 'azul' },
    hecho: { texto: 'Hecho', tono: 'verde' },
    sin_cambio: { texto: 'Ya estaba así', tono: 'gris' },
    error: { texto: 'No se puede', tono: 'rojo' },
    fuera_de_ambito: { texto: 'Fuera de tu ámbito', tono: 'gris' },
  };
  const listo = $derived(
    elegidas.length > 0 &&
      (!def?.motivo || motivo.trim().length > 0) &&
      (operacion !== 'activos.trasladar' || ubicacion !== null) &&
      (operacion !== 'ordenes.planificar' || Boolean(dia) || persona > 0),
  );
</script>

<svelte:head><title>Cambios en bloque</title></svelte:head>

<h1>Cambios en bloque</h1>
<p class="muted">
  Elige qué hacer y a qué fichas. Primero se simula, sin cambiar nada; si convence, lo confirmas. Cada ficha se cambia
  con las mismas reglas que una a una, y queda en la auditoría con lo de antes y lo de después.
</p>
{#if error}<p class="error" role="alert">{error}</p>{/if}

<div class="paso">
  <label>
    Qué hacer
    <select bind:value={operacion}>
      <option value="">Elige una operación</option>
      {#each disponibles as o (o.valor)}<option value={o.valor}>{o.nombre}</option>{/each}
    </select>
  </label>
  {#if operacion === 'activos.criticidad'}
    <label>
      Criticidad nueva
      <select bind:value={criticidad}>
        <option value="A">A</option><option value="B">B</option><option value="C">C</option>
      </select>
    </label>
  {:else if operacion === 'activos.trasladar'}
    <label>
      A qué ubicación
      <select bind:value={ubicacion}>
        <option value={null}>Elige una ubicación</option>
        {#each ubicaciones as u (u.id)}<option value={u.id}>{u.nombre}</option>{/each}
      </select>
    </label>
  {:else if operacion === 'ordenes.planificar'}
    <label>
      Día
      <CampoFecha aria-label="Día" bind:value={dia} />
    </label>
    <label>
      Persona
      <select bind:value={persona}>
        <option value={0}>No cambiarla</option>
        {#each personas as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
      </select>
    </label>
    <label>
      Por qué se cambia, si la semana está acordada
      <select bind:value={motivoFecha}>
        <option value="">Sin decirlo</option>
        {#each motivosFecha as m (m.codigo)}<option value={m.codigo}>{m.nombre}</option>{/each}
      </select>
    </label>
  {/if}
  {#if def}
    <label class="ancho">
      Motivo{def.motivo ? '' : ' (opcional)'}
      <input bind:value={motivo} maxlength="300" placeholder="Queda en la auditoría" />
    </label>
  {/if}
</div>

{#if def}
  <div class="elegir">
    <div class="cabeza">
      <input type="search" bind:value={buscar} placeholder="Buscar" aria-label="Buscar" />
      <button
        class="btn sutil peq"
        type="button"
        onclick={() => (elegidas = [...new Set([...elegidas, ...vistas.map((f) => f.id)])])}
      >
        Elegir las {vistas.length} que se ven
      </button>
      <button class="btn sutil peq" type="button" onclick={() => (elegidas = [])}>Ninguna</button>
      <span class="muted">{elegidas.length} elegidas</span>
    </div>
    <ul>
      {#each vistas as f (f.id)}
        <li>
          <label>
            <input type="checkbox" checked={elegidas.includes(f.id)} onchange={() => alternar(f.id)} />
            {f.texto}
          </label>
        </li>
      {/each}
    </ul>
  </div>
  <div class="botones">
    <button class="btn" type="button" disabled={!listo || trabajando} onclick={() => enviar(true)}>Simular</button>
    {#if resultado?.simulada && resultado.resumen.cambian > 0}
      <button class="btn primario" type="button" disabled={!listo || trabajando} onclick={() => enviar(false)}>
        Confirmar y cambiar {resultado.resumen.cambian}
      </button>
    {/if}
    {#if trabajando && hechas}<span class="muted" role="status">{hechas} de {elegidas.length}…</span>{/if}
  </div>
{/if}

{#if resultado}
  {@const r = resultado.resumen}
  <h2>{resultado.simulada ? 'Simulación: no se ha cambiado nada' : 'Resultado'}</h2>
  <p>
    {resultado.simulada ? 'Cambiarían' : 'Cambiadas'}: <b>{r.cambian}</b> · Ya estaban así: <b>{r.sin_cambio}</b> · No
    se pueden: <b>{r.errores}</b> · Fuera de tu ámbito: <b>{r.fuera}</b>
  </p>
  {#if resultado.avisos.length}
    <ul class="junta">
      {#each resultado.avisos as x (x)}<li><span class="chapa aviso">Ojo</span> {x}</li>{/each}
    </ul>
  {/if}
  <div class="tabla-ancha">
    <table>
      <thead><tr><th>Ficha</th><th>Antes</th><th>Después</th><th>Qué pasa</th></tr></thead>
      <tbody>
        {#each resultado.filas as f (f.id)}
          <tr>
            <td>{f.nombre ?? `#${f.id}`}</td>
            <td>{f.antes ?? '—'}</td>
            <td>{f.despues ?? '—'}</td>
            <td>
              <span class="chapa {TEXTO[f.resultado].tono}">{TEXTO[f.resultado].texto}</span>
              {#if f.mensaje}<span class="muted pequeno">{f.mensaje}</span>{/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{/if}

<style>
  .paso {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    align-items: end;
    margin: 12px 0;
  }
  .paso label {
    display: grid;
    gap: 4px;
  }
  .paso .ancho {
    flex: 1 1 280px;
  }
  .elegir {
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 8px 12px;
  }
  .cabeza {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 8px 0 0;
    max-height: 320px;
    overflow: auto;
  }
  li + li {
    margin-top: 4px;
  }
  .botones {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 12px 0;
  }
  table {
    width: 100%;
  }
  .pequeno {
    font-size: 13px;
    margin-left: 6px;
  }
</style>
