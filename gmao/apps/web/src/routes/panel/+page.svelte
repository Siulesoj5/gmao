<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import Cifra from '#lib/features/inicio/Cifra.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { fecha, numero } from '#lib/ui/formato.ts';

  /**
   * Panel de control: lo que pide atención hoy en la organización en la que se trabaja. Cada bloque sale solo si su
   * módulo está activado y la persona puede verlo.
   */
  const panel = api('GET', '/api/panel');
  const TIPO_CADUCIDAD = { habilitacion: 'Habilitación', homologacion: 'Homologación', calibracion: 'Calibración' };
</script>

<Cargando promesa={panel}>
  {#snippet children(p)}
    {@const importe = (n: number) => `${numero(n)} ${p.moneda.simbolo}`}
    <h1>Panel de control <span class="muted">· {p.organizacion}</span></h1>

    <section>
      <h2>Órdenes de trabajo</h2>
      <div class="rejilla">
        <Cifra valor={p.ordenes.abiertas} nombre="Abiertas" ruta="/ordenes" />
        <Cifra valor={p.ordenes.urgentes} nombre="Urgentes" ruta="/ordenes" alerta />
        <Cifra valor={p.ordenes.atrasadas} nombre="Atrasadas" ruta="/ordenes" alerta />
        <Cifra valor={p.ordenes.preventivas_atrasadas} nombre="Preventivas atrasadas" ruta="/preventivo" alerta />
        <Cifra valor={p.ordenes.avisos} nombre="Avisos por aprobar" ruta="/ordenes" />
        <Cifra valor={p.maquinas_paradas} nombre="Máquinas paradas" ruta="/ordenes" alerta />
      </div>
      <p class="muted">
        Por tipo: {p.ordenes.por_tipo.correctiva} correctivas, {p.ordenes.por_tipo.preventiva} preventivas y
        {p.ordenes.por_tipo.mejora} de mejora. Por quién las hace: {p.ordenes.por_ejecucion.interna} internas,
        {p.ordenes.por_ejecucion.externa} externas y {p.ordenes.por_ejecucion.mixta} mixtas. Trabajo pendiente:
        {numero(p.ordenes.horas_pendientes, 1)} h estimadas.
      </p>
    </section>

    {#if p.gastos_por_aprobar.length}
      <section>
        <h2>Gastos de proveedores por aprobar</h2>
        <table>
          <thead><tr><th>Orden</th><th>Máquina</th><th>Trabajo</th><th class="num">Presupuesto</th></tr></thead>
          <tbody>
            {#each p.gastos_por_aprobar as g (g.orden_id)}
              <tr>
                <td><a href={resolve('/ordenes/[id]', { id: String(g.orden_id) })}>{g.orden_id}</a></td>
                <td>{g.activo_codigo}</td>
                <td>{g.titulo}</td>
                <td class="num">{importe(g.importe)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </section>
    {/if}

    {#if p.stock}
      <section>
        <h2>Almacén</h2>
        <div class="cifras">
          <span class:alerta={p.stock.critico > 0}>
            <span class="grande">{p.stock.critico}</span> bajo el stock crítico
          </span>
          <span class:alerta={p.stock.seguridad > 0}>
            <span class="grande">{p.stock.seguridad}</span> bajo el stock de seguridad
          </span>
          <span><span class="grande">{p.stock.a_pedir}</span> en el punto de pedido</span>
        </div>
        {#if p.stock.articulos.length}
          <ul>
            {#each p.stock.articulos as a (a.id)}
              <li>
                <a href={resolve('/almacen/[id]', { id: String(a.id) })}>{a.codigo}</a>
                {a.descripcion}: quedan {numero(a.disponible)}
                <span class="chapa" class:alerta={a.nivel === 'critico'}>
                  {a.nivel === 'critico' ? 'Crítico' : 'Seguridad'}
                </span>
              </li>
            {/each}
          </ul>
        {/if}
      </section>
    {/if}

    {#if p.caducidades.length}
      <section>
        <h2>Lo que caduca</h2>
        <table>
          <thead><tr><th>Qué</th><th>De quién</th><th>Fecha</th><th>Estado</th></tr></thead>
          <tbody>
            {#each p.caducidades as c, i (i)}
              <tr>
                <td>{TIPO_CADUCIDAD[c.tipo]}</td>
                <td>{c.nombre}</td>
                <td>{fecha(c.fecha)}</td>
                <td>
                  <span class="chapa" class:alerta={c.estado === 'caducada'}>
                    {c.estado === 'caducada' ? 'Caducada' : 'Caduca pronto'}
                  </span>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </section>
    {/if}

    <section class="fila otros">
      {#if p.sugerencias_nuevas !== null}
        <a href={resolve('/sugerencias')}>{p.sugerencias_nuevas} sugerencias nuevas en el buzón</a>
      {/if}
      {#if p.soporte_pendiente}
        <a href={resolve('/administracion')}>{p.soporte_pendiente} accesos de soporte por autorizar</a>
      {/if}
      {#if p.coste_mes}
        <a href={resolve('/costes')}>
          Coste del mes: {importe(p.coste_mes.total)} (de proveedores, {importe(p.coste_mes.externo)})
        </a>
      {/if}
    </section>
  {/snippet}
</Cargando>

<style>
  section {
    margin-bottom: 28px;
  }
  .otros {
    gap: 8px 32px;
  }
</style>
