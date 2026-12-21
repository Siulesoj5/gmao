<script lang="ts">
  /** Las iniciales de una persona en un círculo de color; el color sale del nombre, así cada persona tiene el suyo. */
  let { nombre, tamano = 24 }: { nombre: string | null | undefined; tamano?: number } = $props();
  const COLORES = ['#2563eb', '#7c3aed', '#0e7490', '#be185d', '#b45309', '#15803d', '#4f46e5', '#c2410c'];
  const iniciales = $derived(
    (nombre ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join(''),
  );
  const color = $derived(COLORES[[...(nombre ?? '')].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORES.length]);
</script>

{#if nombre}
  <span
    class="avatar"
    style:background={color}
    style:width="{tamano}px"
    style:height="{tamano}px"
    style:font-size="{Math.round(tamano * 0.42)}px"
    aria-hidden="true"
  >
    {iniciales}
  </span>
{/if}

<style>
  .avatar {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
    color: #fff;
    font-size: 10.5px;
    font-weight: 650;
    flex: none;
    vertical-align: middle;
  }
</style>
