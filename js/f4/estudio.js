// Estudio de grabación de la voz de Tomás (estudio.html). Graba cada toma del guion con el micrófono,
// la guarda en IndexedDB (voces.js) y deja oírla tal cual o «por la radio».
import { GUION, tomas } from './guion.js';
import { guardarVoz, borrarVoz, listarVoces, blobVoz, cargarVoz } from './voces.js';

const SECCIONES = {
  T01: 'Fases 1 y 2 · Contacto y tiza',
  T13: 'Fases 3 y 4 · Apagón y cámara',
  T21: 'Fase 5 · El rastro',
  R01: 'Las mecánicas, dichas por radio',
  T30: 'Fases 6 y 7 · La caída y el cierre',
  A01: 'Ayudas y frases sueltas',
};
const QUIEN = { T: 'T Tomás', I: 'I imitación', F: 'F voz falsa', C: 'C otros canales', U: 'U tu voz' };
const MAX_MS = 30000;

const TOMAS = tomas();
const POR_CLAVE = new Map(TOMAS.map(t => [t.clave, t]));
const grabadas = new Set();
const duraciones = new Map();
const filas = new Map(); // clave → { li, grabar, oir, radio, borrar, dur }
let sel = null;
let filtroEstado = 'todas', filtroQuien = '';

const $ = s => document.querySelector(s);
const aviso = $('#aviso');
function decir(msg, error = false) { aviso.textContent = msg; aviso.classList.toggle('error', error); }

const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const conAcotaciones = s => esc(s).replace(/\([^)]*\)/g, m => `<em class="acot">${m}</em>`);
const fmt = s => { const d = Math.round(s * 10); return `${Math.floor(d / 600)}:${String(Math.floor(d / 10) % 60).padStart(2, '0')}${d < 100 ? ',' + (d % 10) : ''}`; };
const canal = c => c === 0 ? 'cualquier canal' : `canal ${c}`;

// ---------- Audio ----------
let ctx = null;
function audio() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
let decoCtx = null;
function deco() {
  if (!decoCtx) { try { decoCtx = new OfflineAudioContext(1, 1, 48000); } catch { decoCtx = audio(); } }
  return decoCtx;
}
let sonando = null;
function parar() { if (sonando) { try { sonando.stop(); } catch { /* ya parado */ } sonando = null; } }

function ruido(c, seg) {
  const b = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * seg)), c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}
function clic(c, t, vol, out) {
  const s = c.createBufferSource(); s.buffer = ruido(c, 0.025);
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 0.8;
  const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.025);
  s.connect(f).connect(g).connect(out); s.start(t);
}
function tic(c, t, out) {
  const o = c.createOscillator(); o.type = 'square'; o.frequency.value = 2600;
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.03, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
  o.connect(g).connect(out); o.start(t); o.stop(t + 0.04);
}
function curva(k) {
  const n = 1024, a = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = i * 2 / n - 1; a[i] = (1 + k) * x / (1 + k * Math.abs(x)); }
  return a;
}

async function bufferDe(clave) { return cargarVoz(clave, deco()); }

async function oir(clave, radio) {
  const c = audio();
  const buf = await bufferDe(clave);
  if (!buf) { decir(`No se ha podido leer la grabación de ${clave}.`, true); return; }
  parar();
  const quien = POR_CLAVE.get(clave).linea.quien;
  const t0 = c.currentTime + 0.05, src = c.createBufferSource(); src.buffer = buf;
  if (!radio) { src.connect(c.destination); src.start(t0); sonando = src; return; }

  const salida = c.createGain(); salida.gain.value = 0.9; salida.connect(c.destination);
  const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 300;
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3000;
  const ws = c.createWaveShaper(); ws.curve = curva(4); ws.oversample = '2x';
  const pre = c.createGain(); pre.gain.value = 1.4;
  src.connect(pre).connect(hp).connect(lp).connect(ws).connect(salida);

  const inicio = t0 + 0.12, fin = inicio + buf.duration;
  const lecho = c.createBufferSource(); lecho.buffer = ruido(c, 2); lecho.loop = true;
  const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 0.5;
  const gl = c.createGain(); gl.gain.value = 0.018;
  lecho.connect(bp).connect(gl).connect(salida);
  lecho.start(t0); lecho.stop(fin + 0.15);

  clic(c, t0, 0.5, salida);
  if (quien !== 'F') clic(c, fin + 0.1, 0.5, salida);
  if (quien === 'T') for (let t = inicio; t < fin; t += 1) tic(c, t, salida);
  src.start(inicio);
  sonando = { stop() { src.stop(); lecho.stop(); salida.disconnect(); } };
}

// ---------- Grabación ----------
let rec = null; // { clave, mr, stream, trozos, timer, reloj, t0 }

function mimeBueno() {
  if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) return '';
  for (const m of ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4']) if (MediaRecorder.isTypeSupported(m)) return m;
  return '';
}

async function grabar(clave) {
  if (rec) { const misma = rec.clave === clave; terminar(); if (misma) return; }
  parar();
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    decir(window.isSecureContext
      ? 'Este navegador no deja grabar. Prueba con Chrome o con el navegador de las Quest.'
      : 'Para grabar hace falta abrir el estudio por https o desde localhost. Desde esta dirección el navegador no deja usar el micrófono.', true);
    return;
  }
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false } });
  } catch (e) {
    const n = e?.name;
    decir(n === 'NotAllowedError' || n === 'SecurityError'
      ? 'No hay permiso para el micrófono. Dale permiso en el candado de la barra de direcciones y vuelve a pulsar Grabar.'
      : n === 'NotFoundError' || n === 'OverconstrainedError'
        ? 'No se encuentra ningún micrófono. Conecta uno o prueba en el móvil.'
        : n === 'NotReadableError'
          ? 'El micrófono lo está usando otra aplicación. Ciérrala y vuelve a probar.'
          : 'No se ha podido abrir el micrófono.', true);
    return;
  }
  const mime = mimeBueno();
  let mr;
  try { mr = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream); }
  catch { stream.getTracks().forEach(t => t.stop()); decir('Este navegador no deja grabar audio.', true); return; }
  const trozos = [];
  mr.ondataavailable = e => { if (e.data && e.data.size) trozos.push(e.data); };
  mr.onstop = async () => {
    stream.getTracks().forEach(t => t.stop());
    const blob = new Blob(trozos, { type: mr.mimeType || mime || 'audio/webm' });
    if (!blob.size) { decir(`La grabación de ${clave} ha salido vacía.`, true); return; }
    if (!(await guardarVoz(clave, blob))) { decir('No se ha podido guardar. Puede que el navegador esté en modo privado.', true); return; }
    grabadas.add(clave);
    duraciones.delete(clave);
    await medir(clave);
    pintar(clave);
    decir(`${clave} guardada (${fmt(duraciones.get(clave) || 0)}).`);
  };
  const f = filas.get(clave), t0 = performance.now();
  rec = { clave, mr, stream, t0,
    timer: setTimeout(() => { if (rec?.clave === clave) { terminar(); decir(`${clave}: se para sola a los 30 segundos.`); } }, MAX_MS),
    reloj: setInterval(() => { f.grabar.textContent = `Parar ${fmt((performance.now() - t0) / 1000)}`; }, 200) };
  mr.start();
  f.grabar.classList.add('grabando'); f.grabar.classList.remove('pri');
  f.grabar.textContent = 'Parar 0:00,0';
  f.grabar.setAttribute('aria-label', `Parar la grabación de ${clave}`);
  decir(`Grabando ${clave}…`);
}

function terminar() {
  if (!rec) return;
  const { clave, mr, timer, reloj } = rec;
  clearTimeout(timer); clearInterval(reloj);
  rec = null;
  try { if (mr.state !== 'inactive') mr.stop(); } catch { /* nada */ }
  pintar(clave);
}

// ---------- Lista ----------
async function medir(clave) {
  const buf = await bufferDe(clave);
  if (buf) duraciones.set(clave, buf.duration);
}

function fila(t) {
  const l = t.linea, li = document.createElement('li');
  li.className = 'toma'; li.tabIndex = -1; li.dataset.clave = t.clave; li.dataset.quien = l.quien;
  li.setAttribute('aria-label', `Toma ${t.clave}`);
  const monta = l.monta ? `<p class="nota">Si no la grabas, el juego la monta con trozos de Tomás (${l.monta.join(', ')})${l.lenta ? ', más lenta' : ''}.</p>` : '';
  li.innerHTML = `
    <div class="cab"><span class="clave">${esc(t.clave)}</span>
      <span class="insignia q-${l.quien}" title="${esc(QUIEN[l.quien] || l.quien)}">${esc(QUIEN[l.quien] || l.quien)}</span>
      <span class="insignia">${canal(l.canal)}</span>
      <span class="cuando">${esc(l.cuando)}</span></div>
    <p class="texto">${conAcotaciones(t.texto)}</p>${monta}
    <div class="ctrl">
      <button class="pri" data-acc="grabar"></button>
      <button data-acc="oir">Escuchar</button>
      <button data-acc="radio">Por la radio</button>
      <button data-acc="borrar">Borrar</button>
      <span class="dur"></span>
    </div>`;
  const b = a => li.querySelector(`[data-acc="${a}"]`);
  filas.set(t.clave, { li, grabar: b('grabar'), oir: b('oir'), radio: b('radio'), borrar: b('borrar'), dur: li.querySelector('.dur') });
  b('oir').setAttribute('aria-label', `Escuchar ${t.clave} tal cual`);
  b('radio').setAttribute('aria-label', `Escuchar ${t.clave} por la radio`);
  return li;
}

function pintar(clave) {
  const f = filas.get(clave); if (!f) return;
  const hay = grabadas.has(clave), grabando = rec?.clave === clave;
  f.li.classList.toggle('hecha', hay);
  if (!grabando) {
    f.grabar.textContent = hay ? 'Grabar otra vez' : 'Grabar';
    f.grabar.classList.add('pri'); f.grabar.classList.remove('grabando');
    f.grabar.setAttribute('aria-label', `${hay ? 'Grabar otra vez' : 'Grabar'} ${clave}`);
  }
  f.oir.disabled = f.radio.disabled = f.borrar.disabled = !hay || grabando;
  f.borrar.textContent = 'Borrar'; delete f.borrar.dataset.seguro;
  f.borrar.setAttribute('aria-label', `Borrar la grabación de ${clave}`);
  const d = duraciones.get(clave);
  f.dur.textContent = hay ? (d ? fmt(d) : '…') : 'sin grabar';
  if (!enLote) aplicarFiltros();
}
let enLote = false;
function pintarTodas() { enLote = true; for (const t of TOMAS) pintar(t.clave); enLote = false; aplicarFiltros(); }

function construir() {
  const lista = $('#lista'); lista.innerHTML = '';
  const porLinea = new Map();
  for (const t of TOMAS) { if (!porLinea.has(t.linea.codigo)) porLinea.set(t.linea.codigo, []); porLinea.get(t.linea.codigo).push(t); }
  let ul = null;
  for (const l of GUION) {
    if (SECCIONES[l.codigo] || !ul) {
      const sec = document.createElement('section'); sec.className = 'seccion';
      sec.innerHTML = `<h2>${esc(SECCIONES[l.codigo] || 'Guion')}</h2>`;
      ul = document.createElement('ul'); ul.className = 'plano'; sec.append(ul); lista.append(sec);
    }
    const ts = porLinea.get(l.codigo) || [];
    if (!l.var) { ul.append(fila(ts[0])); continue; }
    const li = document.createElement('li'), det = document.createElement('details');
    det.className = 'grupo'; li.dataset.grupo = l.codigo;
    const base = l.var === 'hora'
      ? 'Solo la hora, como si contestara a «Yo tengo…». Una toma por cada cuarto de hora.'
      : conAcotaciones(l.texto).replace('[HABITACIÓN]', '<b>[habitación]</b>') + ' <span class="mut">Una toma por habitación.</span>';
    det.innerHTML = `<summary><span class="clave">${esc(l.codigo)}</span> <span class="insignia q-${l.quien}">${esc(QUIEN[l.quien])}</span>
      <span class="cuando">${esc(l.cuando)}</span> · <span class="cuenta"></span><p class="nota" style="margin:6px 0 0">${base}</p></summary>`;
    const dentro = document.createElement('ul'); dentro.className = 'plano dentro';
    for (const t of ts) dentro.append(fila(t));
    det.append(dentro); li.append(det); ul.append(li);
  }
  pintarTodas();
}

function aplicarFiltros() {
  let n = 0;
  for (const t of TOMAS) {
    const hay = grabadas.has(t.clave); if (hay) n++;
    const ver = (filtroEstado === 'todas' || (filtroEstado === 'grabadas') === hay) && (!filtroQuien || t.linea.quien === filtroQuien);
    filas.get(t.clave)?.li.classList.toggle('ocultar', !ver);
  }
  for (const li of document.querySelectorAll('[data-grupo]')) {
    const vis = li.querySelectorAll('.toma:not(.ocultar)').length, tot = li.querySelectorAll('.toma').length;
    const hechas = [...li.querySelectorAll('.toma')].filter(x => grabadas.has(x.dataset.clave)).length;
    li.classList.toggle('ocultar', !vis);
    li.querySelector('.cuenta').textContent = `${hechas} de ${tot} grabadas`;
  }
  for (const sec of document.querySelectorAll('.seccion')) sec.classList.toggle('ocultar', !sec.querySelector('.toma:not(.ocultar)'));
  $('#progreso').textContent = `${n} de ${TOMAS.length} grabadas`;
  $('#vacio').hidden = !!document.querySelector('.toma:not(.ocultar)');
}

function visibles() { return [...document.querySelectorAll('.toma')].filter(li => !li.classList.contains('ocultar') && !li.closest('.ocultar')); }

function seleccionar(clave, foco = false) {
  if (sel) filas.get(sel)?.li.classList.remove('sel');
  sel = clave;
  const f = filas.get(clave); if (!f) return;
  f.li.classList.add('sel');
  const det = f.li.closest('details'); if (det && !det.open) det.open = true;
  if (foco) { f.li.focus({ preventScroll: true }); f.li.scrollIntoView({ block: 'nearest' }); }
}

// ---------- Eventos ----------
$('#lista').addEventListener('click', e => {
  const li = e.target.closest('.toma'); if (!li) return;
  const clave = li.dataset.clave; seleccionar(clave);
  const acc = e.target.closest('button')?.dataset.acc; if (!acc) return;
  if (acc === 'grabar') grabar(clave);
  else if (acc === 'oir') oir(clave, false);
  else if (acc === 'radio') oir(clave, true);
  else if (acc === 'borrar') {
    const b = filas.get(clave).borrar;
    if (!b.dataset.seguro) {
      b.dataset.seguro = '1'; b.textContent = '¿Seguro? Pulsa otra vez';
      b.setAttribute('aria-label', `Confirmar: borrar la grabación de ${clave}`);
      setTimeout(() => { if (b.dataset.seguro) pintar(clave); }, 3000);
      return;
    }
    parar();
    borrarVoz(clave).then(() => { grabadas.delete(clave); duraciones.delete(clave); pintar(clave); decir(`${clave} borrada.`); });
  }
});

document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const tg = e.target, tag = tg.tagName;
  // En botones, enlaces, campos y desplegables las teclas hacen lo suyo de siempre.
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY') return;
  const vis = visibles(); if (!vis.length) return;
  const i = vis.findIndex(li => li.dataset.clave === sel);
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    const j = i < 0 ? 0 : Math.max(0, Math.min(vis.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)));
    seleccionar(vis[j].dataset.clave, true);
  } else if (e.key === ' ' && sel) {
    e.preventDefault(); grabar(sel);
  } else if (e.key === 'Enter' && sel && grabadas.has(sel)) {
    e.preventDefault(); oir(sel, true);
  }
});

for (const b of document.querySelectorAll('[data-estado]')) b.addEventListener('click', () => {
  filtroEstado = b.dataset.estado;
  document.querySelectorAll('[data-estado]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  aplicarFiltros();
});
for (const b of document.querySelectorAll('[data-quien]')) b.addEventListener('click', () => {
  filtroQuien = b.dataset.quien;
  document.querySelectorAll('[data-quien]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  aplicarFiltros();
});

const EXT = { 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/wave': 'wav', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'video/webm': 'webm' };
const extDe = blob => EXT[(blob.type || '').split(';')[0].trim()] || 'webm';

$('#exportar').addEventListener('click', async () => {
  const claves = TOMAS.map(t => t.clave).filter(c => grabadas.has(c));
  if (!claves.length) { decir('Todavía no hay nada grabado que exportar.'); return; }
  decir(`Descargando ${claves.length} archivos…`);
  let n = 0, m4a = 0;
  const indice = {};
  for (const c of claves) {
    const blob = await blobVoz(c); if (!blob) continue;
    const ext = extDe(blob); if (ext === 'm4a') m4a++;
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    indice[c] = `${c}.${ext}`;
    a.href = url; a.download = `${c}.${ext}`; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    n++;
    await new Promise(r => setTimeout(r, 350));
  }
  // el índice: el juego solo pide a la carpeta lo que aparece aquí
  const ind = URL.createObjectURL(new Blob([JSON.stringify(indice, null, 1)], { type: 'application/json' })), a = document.createElement('a');
  a.href = ind; a.download = 'indice.json'; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(ind), 10000);
  decir(`${n} archivos descargados, más indice.json. Mételos todos en la carpeta voces/ del repo (indice.json sustituye al que hay).` +
    (m4a ? ` Ojo, ${m4a} son .m4a (grabadas en un iPhone o Safari): no todos los navegadores las leen.` : ''), m4a > 0);
});

$('#importar').addEventListener('click', () => $('#archivos').click());
$('#archivos').addEventListener('change', async e => {
  const files = [...e.target.files]; let ok = 0; const fuera = [];
  for (const f of files) {
    const clave = f.name.replace(/\.[^.]+$/, '');
    if (!POR_CLAVE.has(clave)) { fuera.push(f.name); continue; }
    if (await guardarVoz(clave, f)) { grabadas.add(clave); duraciones.delete(clave); await medir(clave); pintar(clave); ok++; }
  }
  e.target.value = '';
  decir(`${ok} importadas.${fuera.length ? ` No son de ninguna toma: ${fuera.slice(0, 6).join(', ')}${fuera.length > 6 ? '…' : ''}.` : ''}`, ok === 0 && fuera.length > 0);
});

// ---------- Arranque ----------
construir();
const yaHay = await listarVoces();
for (const c of yaHay) if (POR_CLAVE.has(c)) grabadas.add(c);
pintarTodas();
if (typeof indexedDB === 'undefined') decir('Este navegador no deja guardar grabaciones aquí.', true);
for (const c of grabadas) { await medir(c); pintar(c); }
