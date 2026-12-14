// Avisos cortos abajo en el centro de la pantalla («Guardado», «No se ha podido…»). Se van solos.

export type TipoAviso = 'info' | 'ok' | 'error';
export type Aviso = { id: number; tipo: TipoAviso; texto: string };

const DURACION = 3500;
const MAX = 4;

class Avisos {
  items = $state<Aviso[]>([]);
  private next = 1;

  show(texto: string, tipo: TipoAviso = 'info'): number {
    const id = this.next++;
    this.items = [...this.items, { id, tipo, texto }].slice(-MAX);
    setTimeout(() => this.quitar(id), DURACION);
    return id;
  }

  ok = (texto: string): number => this.show(texto, 'ok');
  error = (texto: string): number => this.show(texto, 'error');

  quitar(id: number): void {
    this.items = this.items.filter((t) => t.id !== id);
  }
}

/** Los avisos de toda la pantalla. */
export const avisos = new Avisos();
