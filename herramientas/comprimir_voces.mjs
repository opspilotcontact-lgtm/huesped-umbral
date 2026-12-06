// Pasa los WAV de herramientas/tts/wav/ a voces/ en mono, 8 kHz y 16 bits (la radio del juego corta en 3 kHz:
// no se pierde nada que se vaya a oír), recorta el silencio de los bordes y escribe voces/indice.json.
// Si en voces/indice.json ya había tomas grabadas a mano (del estudio), se respetan: no se pisan.
import { readdirSync, readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';

const ORIGEN = new URL('./tts/wav/', import.meta.url), DESTINO = new URL('../voces/', import.meta.url), SR = 8000;
mkdirSync(DESTINO, { recursive: true });
const rutaIndice = new URL('indice.json', DESTINO);
const indice = existsSync(rutaIndice) ? JSON.parse(readFileSync(rutaIndice, 'utf8')) : {};
const aMano = new Set(Object.entries(indice).filter(([c, a]) => a !== `${c}.wav`).map(([c]) => c));

function leerWav(buf) {
  let i = 12, fmt = null, datos = null;
  while (i + 8 <= buf.length) {
    const id = buf.toString('ascii', i, i + 4), len = buf.readUInt32LE(i + 4);
    if (id === 'fmt ') fmt = { canales: buf.readUInt16LE(i + 10), sr: buf.readUInt32LE(i + 12), bits: buf.readUInt16LE(i + 22) };
    if (id === 'data') datos = buf.subarray(i + 8, i + 8 + len);
    i += 8 + len + (len & 1);
  }
  if (!fmt || !datos || fmt.bits !== 16) throw new Error('WAV no soportado');
  const n = Math.floor(datos.length / 2 / fmt.canales), x = new Float32Array(n);
  for (let k = 0; k < n; k++) { let s = 0; for (let c = 0; c < fmt.canales; c++) s += datos.readInt16LE((k * fmt.canales + c) * 2); x[k] = s / fmt.canales / 32768; }
  return { x, sr: fmt.sr };
}

function remuestrear({ x, sr }) {
  // paso bajo (media móvil del tamaño de la razón) y lectura interpolada
  const r = sr / SR, w = Math.max(1, Math.round(r)), y = new Float32Array(x.length);
  let acc = 0;
  for (let k = 0; k < x.length; k++) { acc += x[k]; if (k >= w) acc -= x[k - w]; y[k] = acc / Math.min(k + 1, w); }
  const n = Math.floor(x.length / r), out = new Float32Array(n);
  for (let k = 0; k < n; k++) { const p = k * r + (w - 1) / 2, a = Math.floor(p), f = p - a; out[k] = (y[a] || 0) * (1 - f) + (y[a + 1] || 0) * f; }
  return out;
}

function recortar(x) {
  const umbral = 0.01, margen = Math.floor(SR * 0.08);
  let a = 0, b = x.length - 1;
  while (a < b && Math.abs(x[a]) < umbral) a++;
  while (b > a && Math.abs(x[b]) < umbral) b--;
  return x.subarray(Math.max(0, a - margen), Math.min(x.length, b + margen));
}

function escribirWav(x) {
  const b = Buffer.alloc(44 + x.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write('WAVE', 8);
  b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(x.length * 2, 40);
  for (let k = 0; k < x.length; k++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(x[k] * 32767))), 44 + k * 2);
  return b;
}

let n = 0, bytes = 0;
for (const f of readdirSync(ORIGEN).filter(f => f.endsWith('.wav'))) {
  const clave = f.slice(0, -4);
  if (aMano.has(clave)) continue;
  const out = escribirWav(recortar(remuestrear(leerWav(readFileSync(new URL(f, ORIGEN))))));
  writeFileSync(new URL(f, DESTINO), out);
  indice[clave] = f; n++; bytes += out.length;
}
writeFileSync(rutaIndice, JSON.stringify(indice, null, 1));
console.log(`${n} voces en voces/ (${(bytes / 1048576).toFixed(1)} MB) · ${aMano.size} grabadas a mano respetadas · indice.json con ${Object.keys(indice).length}`);
