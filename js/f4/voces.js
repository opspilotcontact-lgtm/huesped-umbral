// Las voces grabadas de Tomás. Se guardan en este navegador (IndexedDB) desde estudio.html y el juego las lee de aquí;
// si una toma no está, la busca en la carpeta voces/ del repo (los archivos que liste voces/indice.json, que exporta el estudio).
// Todo falla en blando: sin IndexedDB o sin archivo, se devuelve null o [] y el juego sigue sin esa voz.

const DB = 'huesped-voces', ALMACEN = 'tomas';

let dbProm = null;
function abrir() {
  if (dbProm) return dbProm;
  dbProm = new Promise(res => {
    try {
      if (typeof indexedDB === 'undefined' || !indexedDB) return res(null);
      const pet = indexedDB.open(DB, 1);
      pet.onupgradeneeded = () => { if (!pet.result.objectStoreNames.contains(ALMACEN)) pet.result.createObjectStore(ALMACEN); };
      pet.onsuccess = () => res(pet.result);
      pet.onerror = () => res(null);
      pet.onblocked = () => res(null);
    } catch { res(null); }
  }).then(db => { if (!db) dbProm = null; return db; });
  return dbProm;
}

async function tx(modo, fn) {
  const db = await abrir();
  if (!db) return null;
  return new Promise(res => {
    try {
      const t = db.transaction(ALMACEN, modo), pet = fn(t.objectStore(ALMACEN));
      let valor = null;
      if (pet) pet.onsuccess = () => { valor = pet.result; };
      t.oncomplete = () => res(valor === undefined ? null : valor);
      t.onerror = t.onabort = () => res(null);
    } catch { res(null); }
  });
}

const cache = new Map(); // clave → Promise<AudioBuffer|null>

export async function guardarVoz(clave, blob) {
  cache.delete(clave);
  const db = await abrir();
  if (!db || !blob) return false;
  return new Promise(res => {
    try {
      const t = db.transaction(ALMACEN, 'readwrite');
      t.objectStore(ALMACEN).put({ blob, fecha: Date.now() }, clave);
      t.oncomplete = () => res(true);
      t.onerror = t.onabort = () => res(false);
    } catch { res(false); }
  });
}

export async function borrarVoz(clave) {
  cache.delete(clave);
  await tx('readwrite', s => s.delete(clave));
}

export async function listarVoces() {
  const r = await tx('readonly', s => s.getAllKeys());
  return Array.isArray(r) ? r.map(String) : [];
}

export async function blobVoz(clave) {
  const r = await tx('readonly', s => s.get(clave));
  return r && r.blob instanceof Blob ? r.blob : null;
}

async function decodificar(ctx, ab) {
  try { return await ctx.decodeAudioData(ab); } catch { return null; }
}

async function buscar(clave, ctx) {
  const b = await blobVoz(clave);
  if (b) {
    try { const buf = await decodificar(ctx, await b.arrayBuffer()); if (buf) return buf; } catch { /* sigue con los archivos */ }
  }
  // en la carpeta solo se busca lo que dice voces/indice.json ({ clave: 'archivo' }): así no hay un 404 por frase
  const indice = await leerIndice();
  const archivo = indice[clave];
  if (archivo) {
    try {
      const r = await fetch(`voces/${encodeURIComponent(archivo)}`);
      if (r.ok) { const buf = await decodificar(ctx, await r.arrayBuffer()); if (buf) return buf; }
    } catch { /* sin red o file:// */ }
  }
  return null;
}

let indicePromesa = null;
function leerIndice() {
  indicePromesa ||= fetch('voces/indice.json').then(r => (r.ok ? r.json() : {})).catch(() => ({}));
  return indicePromesa;
}

export async function cargarVoz(clave, ctx) {
  if (!ctx) return null;
  if (!cache.has(clave)) cache.set(clave, buscar(clave, ctx).catch(() => null));
  return cache.get(clave);
}

export function limpiarCache() { cache.clear(); indicePromesa = null; }
