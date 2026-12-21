<script lang="ts">
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { creadorPara } from '#lib/features/maestros/alta-rapida.svelte.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { conAlta } from '#lib/ui/desplegable.ts';

  /**
   * Desplegable de proveedores: se busca por nombre o código y el que falta se añade sin salir del formulario. Con
   * `homologado` solo se pueden elegir los que tienen la homologación vigente; los demás salen en gris, con el motivo.
   */
  let {
    valor = $bindable(0),
    vacio,
    servicio = false,
    homologado = false,
    required = false,
  }: {
    valor?: number;
    /** Cómo se llama no elegir ninguno. Sin él, sale «Elige…». */
    vacio?: string;
    /** Solo los que hacen trabajos (servicio técnico, subcontrata o fabricante). */
    servicio?: boolean;
    homologado?: boolean;
    required?: boolean;
  } = $props();
  type Proveedor = Respuesta<'/api/proveedores'>[number];
  const sesion = leerSesion();
  let lista = $state.raw<Proveedor[]>([]);
  const cargar = async () => {
    lista = await api('GET', '/api/proveedores').catch(() => lista);
  };
  void cargar();
  const HACEN_TRABAJOS: Proveedor['tipo'][] = ['servicio_tecnico', 'subcontrata', 'fabricante'];
  const visibles = $derived(
    lista.filter((p) => p.id === valor || (p.activo && (!servicio || HACEN_TRABAJOS.includes(p.tipo)))),
  );
  const nota = (p: Proveedor) =>
    p.homologacion_vigente ? '' : p.homologado ? ' (homologación caducada)' : ' (sin homologar)';
  const alta = $derived(
    conAlta(() =>
      creadorPara(
        sesion,
        { tipo: 'proveedor', servicio: servicio || homologado, homologado },
        async (x) => {
          await cargar();
          const p = lista.find((l) => l.id === x.id);
          if (p && (!homologado || p.homologacion_vigente)) valor = p.id;
        },
        cargar,
      ),
    ),
  );
</script>

<select {required} bind:value={valor} {@attach alta}>
  <option value={0} disabled={required}>{vacio ?? 'Elige…'}</option>
  {#each visibles as p (p.id)}
    <option value={p.id} disabled={homologado && !p.homologacion_vigente}>{p.nombre} · {p.codigo}{nota(p)}</option>
  {/each}
</select>
