// Saca del guion las tomas que dice la voz sintética (Microsoft Pablo) y las deja en herramientas/tts/tomas.json.
// Las imitaciones torpes (I) no se generan: el juego las monta con trozos de Tomás. C03 es solo respiración.
// Acotaciones: (pausa) → [[900]], (pausa larga) → [[1800]], (silencio) → [[2000]]; las demás se quitan. «…» → [[350]].
import { tomas } from '../js/f4/guion.js';
import { mkdirSync, writeFileSync } from 'node:fs';

const voz = l => (l.codigo === 'C02' ? 'central' : l.quien === 'C' ? 'camionero' : 'tomas');
const pausas = t => t
  .replace(/\((pausa larga)[^)]*\)/gi, ' [[1800]] ')
  .replace(/\((pausa)[^)]*\)/gi, ' [[900]] ')
  .replace(/\((silencio)[^)]*\)/gi, ' [[2000]] ')
  .replace(/\([^)]*\)/g, ' ')
  .replace(/…/g, ' [[350]] ')
  .replace(/\s+/g, ' ').trim();

const lista = tomas()
  .filter(t => t.linea.quien !== 'I' && t.linea.codigo !== 'C03')
  .map(t => ({ clave: t.clave, voz: voz(t.linea), texto: pausas(t.texto) }))
  .filter(t => t.texto.replace(/\[\[\d+\]\]/g, '').trim());

mkdirSync(new URL('./tts/', import.meta.url), { recursive: true });
writeFileSync(new URL('./tts/tomas.json', import.meta.url), JSON.stringify(lista, null, 1));
console.log(`${lista.length} tomas en herramientas/tts/tomas.json`);
