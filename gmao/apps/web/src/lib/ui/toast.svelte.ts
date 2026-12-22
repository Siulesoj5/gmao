import { mensajeDeError } from '#lib/api/client.ts';

// Avisos cortos abajo en el centro de la pantalla («Guardado», «No se ha podido…»). Se van solos.

export type TipoAviso = 'info' | 'ok' | 'error';
export type Aviso = { id: number; tipo: TipoAviso; texto: string; deshacer?: () => Promise<void> };

const DURACION = 3500;
/** Los que se pueden deshacer duran más, para que dé tiempo a leerlos y pulsar. */
const DURACION_DESHACER = 8000;
const MAX = 4;

class Avisos {
  items = $state<Aviso[]>([]);
  /** Sube al deshacer algo desde otra pantalla: el marco vuelve a montar la actual, para que no enseñe lo de antes. */
  remontar = $state(0);
  private next = 1;
  private relojes = new Map<number, ReturnType<typeof setTimeout>>();

  show(texto: string, tipo: TipoAviso = 'info'): number {
    return this.poner({ id: this.next++, tipo, texto }, DURACION);
  }

  ok = (texto: string): number => this.show(texto, 'ok');
  error = (texto: string): number => this.show(texto, 'error');

  /**
   * El aviso de un cambio ya hecho, con el botón «Deshacer». `revertir` lo deja como estaba y `recargar` actualiza la
   * pantalla en la que se hizo. Solo se puede deshacer el último cambio: el siguiente quita el botón del anterior, para
   * que no se deshagan en desorden y uno pise al otro.
   */
  hecho(texto: string, revertir: () => Promise<unknown>, recargar: () => unknown): number {
    const donde = location.pathname;
    for (const a of this.items) if (a.deshacer) this.quitar(a.id);
    const id = this.next++;
    const deshacer = async () => {
      this.quitar(id);
      try {
        await revertir();
        this.ok('Cambio deshecho');
      } catch (e) {
        this.error(`No se ha podido deshacer: ${mensajeDeError(e)}`);
      }
      if (location.pathname === donde) await recargar();
      else this.remontar++;
    };
    return this.poner({ id, tipo: 'ok', texto, deshacer }, DURACION_DESHACER);
  }

  quitar(id: number): void {
    this.parar(id);
    this.items = this.items.filter((t) => t.id !== id);
  }

  /** Con el ratón o el foco encima, el aviso no se va. */
  parar(id: number): void {
    clearTimeout(this.relojes.get(id));
    this.relojes.delete(id);
  }

  seguir(a: Aviso): void {
    this.contar(a.id, a.deshacer ? DURACION_DESHACER : DURACION);
  }

  private contar(id: number, ms: number): void {
    this.parar(id);
    this.relojes.set(
      id,
      setTimeout(() => this.quitar(id), ms),
    );
  }

  private poner(a: Aviso, ms: number): number {
    this.items = [...this.items, a].slice(-MAX);
    this.contar(a.id, ms);
    return a.id;
  }
}

/** Los avisos de toda la pantalla. */
export const avisos = new Avisos();
