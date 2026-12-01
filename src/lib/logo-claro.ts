import { inflateSync } from "node:zlib";

// Dice si un logo PNG es claro sobre fondo transparente (por ejemplo blanco): sobre un documento blanco no se veria,
// asi que se le pone un fondo oscuro. Solo PNG de 8 bits sin entrelazado; ante la duda responde false.
export function logoEsClaro(bytes: Uint8Array): boolean {
  try {
    const b = Buffer.from(bytes);
    if (b.length < 33 || b.readUInt32BE(0) !== 0x89504e47) return false;
    let ancho = 0, alto = 0, tipo = 0, plte: Buffer | null = null, trns: Buffer | null = null;
    const idat: Buffer[] = [];
    for (let i = 8; i + 8 <= b.length; ) {
      const n = b.readUInt32BE(i), id = b.toString("ascii", i + 4, i + 8), d = b.subarray(i + 8, i + 8 + n);
      if (id === "IHDR") { ancho = d.readUInt32BE(0); alto = d.readUInt32BE(4); tipo = d[9]; if (d[8] !== 8 || d[12] !== 0) return false; }
      else if (id === "PLTE") plte = d;
      else if (id === "tRNS") trns = d;
      else if (id === "IDAT") idat.push(d);
      i += 12 + n;
    }
    const canales = ({ 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 } as Record<number, number>)[tipo];
    if (!canales || !ancho || !alto || ancho * alto > 25_000_000) return false;
    const largo = ancho * canales;
    const crudo = inflateSync(Buffer.concat(idat), { maxOutputLength: (largo + 1) * alto });
    let prev = Buffer.alloc(largo), transparentes = 0, visibles = 0, luz = 0;
    for (let y = 0; y < alto; y++) {
      const p = y * (largo + 1), filtro = crudo[p], fila = Buffer.from(crudo.subarray(p + 1, p + 1 + largo));
      for (let x = 0; x < largo; x++) {
        const a = x >= canales ? fila[x - canales] : 0, up = prev[x], c = x >= canales ? prev[x - canales] : 0;
        let suma = 0;
        if (filtro === 1) suma = a;
        else if (filtro === 2) suma = up;
        else if (filtro === 3) suma = (a + up) >> 1;
        else if (filtro === 4) { const q = a + up - c, pa = Math.abs(q - a), pb = Math.abs(q - up), pc = Math.abs(q - c); suma = pa <= pb && pa <= pc ? a : pb <= pc ? up : c; }
        fila[x] = (fila[x] + suma) & 255;
      }
      prev = fila;
      for (let x = 0; x < largo; x += canales) {
        let r = fila[x], g = r, bl = r, alfa = 255;
        if (tipo === 2 || tipo === 6) { g = fila[x + 1]; bl = fila[x + 2]; if (tipo === 6) alfa = fila[x + 3]; }
        else if (tipo === 4) alfa = fila[x + 1];
        else if (tipo === 3) { const k = fila[x]; if (!plte) return false; r = plte[k * 3]; g = plte[k * 3 + 1]; bl = plte[k * 3 + 2]; alfa = trns && k < trns.length ? trns[k] : 255; }
        if (alfa < 40) { transparentes++; continue; }
        visibles++;
        luz += (0.2126 * r + 0.7152 * g + 0.0722 * bl) / 255;
      }
    }
    return visibles > 0 && transparentes / (ancho * alto) > 0.05 && luz / visibles > 0.8;
  } catch { return false; }
}
