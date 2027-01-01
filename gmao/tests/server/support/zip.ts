/** Un ZIP mínimo, sin comprimir, con esos nombres dentro (APPNOTE.TXT 4.3). */
export function zip(nombres: string[], { cifrado = false, cuantos = nombres.length } = {}): Uint8Array<ArrayBuffer> {
  const locales: Buffer[] = [];
  const indice: Buffer[] = [];
  let desde = 0;
  for (const n of nombres) {
    const nombre = Buffer.from(n, 'latin1');
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(cifrado ? 1 : 0, 6);
    local.writeUInt16LE(nombre.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(cifrado ? 1 : 0, 8);
    central.writeUInt16LE(nombre.length, 28);
    central.writeUInt32LE(desde, 42);
    locales.push(local, nombre);
    indice.push(central, nombre);
    desde += 30 + nombre.length;
  }
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0);
  fin.writeUInt16LE(cuantos, 8);
  fin.writeUInt16LE(cuantos, 10);
  fin.writeUInt32LE(Buffer.concat(indice).length, 12);
  fin.writeUInt32LE(desde, 16);
  return Uint8Array.from(Buffer.concat([...locales, ...indice, fin]));
}
