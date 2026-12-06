// La emisora (F4): lo que sale por el altavoz del walkie y lo que entra por su micrófono.
//
// Salida: canales del 1 al 40 (el 7 es el de Tomás y el del Largo, el 9 el de la comprobación, el 19 el de los
// camioneros, el 13 solo respira). Cada frase pasa por la cadena de una radio de banda ciudadana: 300-3.000 Hz,
// algo de saturación y estática. Tomás (T) lleva chasquido al empezar y al acabar y, detrás, el tictac del reloj de
// la oficina; la imitación torpe (I) son trozos de Tomás mal pegados con un eco que no toca; la fina (F) dice
// «cambio», pero sin reloj y sin el chasquido final; U es tu propio indicativo, deformado.
//
// Si una frase no está grabada todavía (estudio.html), suena un murmullo de radio con su ritmo y sale el subtítulo.
//
// Entrada: pulsar para hablar. Con micrófono se sabe si has hablado de verdad (y se graba tu indicativo); sin él
// (ordenador), mantener pulsado más de medio segundo cuenta como hablar. Pulsaciones cortas sin voz son clics:
// uno es sí, dos no, tres que repita. Hablar alto con el botón suelto se oye por la casa.
import * as THREE from 'three';
import { POR_CODIGO, HORAS, dicho } from './guion.js';

const CANALES_CON_ALGO = [7, 9, 13, 19];

export class Emisora {
  // radio: la Radio de F2 (pila, LED); cargarVoz(clave, ctx) → AudioBuffer|null
  constructor({ sonido, radio, walkie, informe, cargarVoz }) {
    this.sonido = sonido; this.radio = radio; this.walkie = walkie; this.informe = informe; this.cargarVoz = cargarVoz;
    this.ctx = sonido.ctx;
    this.canal = 7;
    this.cola = []; this.actual = null; this.encendido = true;
    this.t = 0;
    this.alSubtitulo = null;   // (texto, quien, canal, grabada) o (null) para quitarlo
    this.alHablado = null;     // ({ duracion, voz, durante }) al soltar el botón tras hablar
    this.alClics = null;       // (n)
    this.alGritar = null;      // () hablas alto sin pulsar
    this.alCanal = null;       // (canal)
    this.alMudo = null;        // (duracion) pulsas un rato y sueltas sin hablar
    this.indicativo = null;    // AudioBuffer con tu voz (los primeros 3 s que dices)
    this.pulsando = false; this.tPulso = 0; this.clics = 0; this.tUltimoClic = -9;
    this.vozDetectada = 0; this.vozAlta = 0;
    this.crearCadena();
  }

  // ---------- la cadena de la radio ----------
  crearCadena() {
    const c = this.ctx;
    this.entrada = c.createGain();
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 300; hp.Q.value = 0.7;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3000; lp.Q.value = 0.9;
    const pico = c.createBiquadFilter(); pico.type = 'peaking'; pico.frequency.value = 1500; pico.gain.value = 5; pico.Q.value = 1.2;
    const sat = c.createWaveShaper(); sat.curve = curvaSaturacion(2.4); sat.oversample = '2x';
    this.salida = c.createGain(); this.salida.gain.value = 1;
    this.entrada.connect(hp).connect(lp).connect(pico).connect(sat).connect(this.salida);
    // eco para la imitación torpe
    this.eco = c.createDelay(1); this.eco.delayTime.value = 0.19;
    const fb = c.createGain(); fb.gain.value = 0.38;
    this.envioEco = c.createGain(); this.envioEco.gain.value = 0;
    this.envioEco.connect(this.eco); this.eco.connect(fb).connect(this.eco); this.eco.connect(this.entrada);
    // estática de fondo del canal (entre frases, al cambiar de canal, con poca pila)
    this.ruido = c.createBufferSource(); this.ruido.buffer = bufferRuido(c, 2); this.ruido.loop = true;
    this.ruidoGain = c.createGain(); this.ruidoGain.gain.value = 0;
    const rb = c.createBiquadFilter(); rb.type = 'bandpass'; rb.frequency.value = 1700; rb.Q.value = 0.6;
    this.ruido.connect(rb).connect(this.ruidoGain).connect(this.salida);
    this.ruido.start();
    // el altavoz, pegado al walkie (con HRTF: al acercártelo a la oreja oyes el reloj)
    this.altavoz = new THREE.PositionalAudio(this.sonido.listener);
    this.altavoz.setNodeSource(this.salida);
    this.altavoz.setRefDistance(0.35); this.altavoz.setRolloffFactor(1.6);
    this.altavoz.panner.panningModel = 'HRTF';
    this.walkie.add(this.altavoz);
    this.bufTic = bufferTic(c); this.bufClic = bufferClic(c);
  }

  // ---------- canales ----------
  cambiarCanal(d) {
    if (!this.encendido) return;
    this.canal = ((this.canal - 1 + d + 40) % 40) + 1;
    this.chasquido(0.6);
    this.rafaga(0.35);
    this.informe.log(`Canal ${this.canal}${CANALES_CON_ALGO.includes(this.canal) ? '' : ' (nada)'}`);
    this.alCanal?.(this.canal);
    // lo que suena en otro canal se deja de oír
    if (this.actual && !this.seOye(this.actual)) this.silenciar(this.actual);
  }
  seOye(item) { return this.encendido && (item.canal === 0 || item.canal === this.canal); }

  apagar() { this.encendido = false; this.cola.length = 0; if (this.actual) this.silenciar(this.actual); this.ruidoGain.gain.value = 0; this.informe.log('Walkie apagado'); }
  encender() { this.encendido = true; this.chasquido(1); this.rafaga(0.5); this.informe.log('Walkie encendido'); }

  // ---------- decir ----------
  // codigo: del guion; op: { var: 'cocina' | '0245', canal, prioridad, despues: () => {} }
  // Devuelve una promesa que se resuelve con { oido } al acabar.
  decir(codigo, op = {}) {
    // también vale una línea suelta { codigo, quien, canal, texto } con op.buffer (tu propia voz)
    const linea = typeof codigo === 'string' ? POR_CODIGO[codigo] : codigo;
    if (!linea) { console.warn('Sin frase', codigo); return Promise.resolve({ oido: false }); }
    return new Promise(res => {
      const item = { linea, codigo: linea.codigo, buffer: op.buffer, var: op.var, canal: op.canal ?? linea.canal, res, prioridad: op.prioridad || 0, interrumpe: !!op.interrumpe };
      if (op.interrumpe && this.actual) { this.silenciar(this.actual); this.cola.unshift(item); }
      else if (op.prioridad) this.cola.unshift(item); else this.cola.push(item);
    });
  }
  ocupada() { return !!this.actual || this.cola.length > 0; }
  callar() { for (const i of this.cola) i.res({ oido: false }); this.cola.length = 0; if (this.actual) this.silenciar(this.actual); }

  async empezar(item) {
    this.actual = item;
    const l = item.linea, c = this.ctx;
    // la voz: grabada, montada con trozos de Tomás o, si no hay nada, murmullo
    const clave = l.var ? `${l.codigo}_${item.var}` : l.codigo;
    let partes = [];
    if (item.buffer) partes = [item.buffer];
    else if (l.var === 'hora') partes = [await this.cargarVoz(clave, c)];
    else {
      const b = await this.cargarVoz(clave, c);
      if (b) partes = [b];
      else if (l.monta) {
        const trozos = await Promise.all(l.monta.map(k => this.cargarVoz(k, c)));
        if (trozos.every(Boolean)) partes = [montar(c, trozos, l.lenta)];
      }
    }
    const grabada = partes.length && partes.every(Boolean);
    const voz = grabada ? partes[0] : l.codigo === 'C03' ? respiracion(c, hash(clave)) : murmullo(c, dicho(l.texto.replace('[HABITACIÓN]', 'la habitación').replace('[HORA]', 'las tres')), l.quien, hash(clave));
    if (this.actual !== item || item.cortada) return; // lo han callado mientras cargaba
    const oido = this.seOye(item);
    item.oido = oido;
    const t0 = c.currentTime + 0.05, quien = l.quien === 'R' || l.quien === 'N' || l.quien === 'K' || l.quien === 'A' ? 'T' : l.quien;
    const g = c.createGain(); g.gain.value = 0;
    g.connect(this.entrada);
    item.nodos = [g];
    const vol = oido ? 1 : 0;
    g.gain.setValueAtTime(vol, t0);
    // la pila: con poca carga, la voz se ahoga en estática
    const pila = this.radio.carga;
    const atenuar = pila <= 0 ? 0 : pila < 0.15 ? 0.45 : 1;
    g.gain.setValueAtTime(vol * atenuar, t0);
    let fin = t0;
    if (quien !== 'C' || l.codigo !== 'C03') {
      if (quien === 'T' || quien === 'F' || quien === 'U' || quien === 'C') { this.chasquido(0.8, t0 - 0.02, g); fin += 0.08; }
    }
    const s = c.createBufferSource(); s.buffer = voz;
    if (quien === 'U') s.playbackRate.value = 0.82;
    s.connect(g);
    if (quien === 'I' || quien === 'U') { const e = c.createGain(); e.gain.value = 1; s.connect(e).connect(this.envioEco); this.envioEco.gain.setValueAtTime(0.85, t0); item.nodos.push(e); }
    else this.envioEco.gain.setValueAtTime(0, t0);
    s.start(fin);
    const dur = voz.duration / s.playbackRate.value;
    item.nodos.push(s);
    // el reloj de la oficina: solo detrás de Tomás de verdad
    if (quien === 'T') {
      const tic = c.createBufferSource(); tic.buffer = this.bufTic; tic.loop = true;
      const tg = c.createGain(); tg.gain.value = 0.22;
      tic.connect(tg).connect(g); tic.start(t0); tic.stop(fin + dur + 0.4);
      item.nodos.push(tic, tg);
    }
    // estática del canal mientras habla
    this.ruidoGain.gain.setTargetAtTime(oido ? (pila < 0.15 ? 0.25 : 0.05) : 0, t0, 0.05);
    const cierre = fin + dur + 0.05;
    if (quien === 'T' || quien === 'C') this.chasquido(0.9, cierre, g); // F: sin chasquido final (lo delata)
    item.fin = cierre + 0.15;
    item.tFin = this.t + (item.fin - c.currentTime);
    item.dur = dur;
    const texto = l.texto.replace('[HABITACIÓN]', item.var ? nombreHab(item.var) : 'la habitación').replace('[HORA]', HORAS.find(([k]) => k === item.var)?.[1] || '');
    if (oido) this.alSubtitulo?.(dicho(texto) || `(${l.texto.replace(/[()]/g, '')})`, l.quien, item.canal, !!grabada);
    this.informe.log(`Radio c${item.canal || this.canal} ${l.codigo}${oido ? '' : ' (en otro canal)'}${grabada ? '' : ' [sin grabar]'}: «${dicho(texto).slice(0, 60)}${dicho(texto).length > 60 ? '…' : ''}»`);
  }

  silenciar(item) {
    const c = this.ctx;
    for (const n of item.nodos || []) { try { if (n.gain) n.gain.setTargetAtTime(0, c.currentTime, 0.02); if (n.stop) n.stop(c.currentTime + 0.1); } catch (e) { /* ya parado */ } }
    item.cortada = true;
    item.tFin = Math.min(item.tFin ?? this.t, this.t + 0.1);
  }

  // estática sola, larga (la caída): seg segundos a tope y luego se apaga
  estatica(seg) {
    const t = this.ctx.currentTime;
    this.ruidoGain.gain.cancelScheduledValues(t);
    this.ruidoGain.gain.setValueAtTime(0.45, t); this.ruidoGain.gain.setValueAtTime(0.45, t + seg); this.ruidoGain.gain.setTargetAtTime(0.02, t + seg, 0.4);
    this.tEstatica = this.t + seg;
  }

  chasquido(vol = 1, cuando = this.ctx.currentTime, destino = this.entrada) {
    const s = this.ctx.createBufferSource(); s.buffer = this.bufClic;
    const g = this.ctx.createGain(); g.gain.value = vol * 0.6;
    s.connect(g).connect(destino); s.start(Math.max(cuando, this.ctx.currentTime));
  }
  rafaga(seg) {
    const t = this.ctx.currentTime;
    this.ruidoGain.gain.cancelScheduledValues(t);
    this.ruidoGain.gain.setValueAtTime(0.35, t); this.ruidoGain.gain.setTargetAtTime(0.03, t + seg * 0.6, seg * 0.3);
  }

  // ---------- micrófono y botón ----------
  async abrirMicro() {
    if (this.micro || this.microNegado) return;
    try {
      const st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const src = this.ctx.createMediaStreamSource(st);
      this.analizador = this.ctx.createAnalyser(); this.analizador.fftSize = 1024;
      src.connect(this.analizador);
      this.datosMicro = new Float32Array(this.analizador.fftSize);
      this.micro = st;
      this.grabador = typeof MediaRecorder !== 'undefined' ? new MediaRecorder(st) : null;
      this.informe.log('Micrófono abierto: el walkie te oye');
    } catch (e) { this.microNegado = true; this.informe.log('Sin micrófono: mantener pulsado cuenta como hablar'); }
  }

  nivelMicro() {
    if (!this.analizador) return 0;
    this.analizador.getFloatTimeDomainData(this.datosMicro);
    let s = 0; for (const v of this.datosMicro) s += v * v;
    return Math.sqrt(s / this.datosMicro.length);
  }

  pulsar(on) {
    if (on === this.pulsando) return;
    if (!this.encendido || this.radio.carga <= 0) { if (on) this.informe.log('El walkie no transmite: sin pila o apagado'); return; }
    this.pulsando = on;
    if (on) {
      this.abrirMicro();
      this.tPulso = this.t; this.vozDetectada = 0;
      this.chasquido(0.5);
      if (this.grabador && !this.indicativo && this.grabador.state === 'inactive') { this.trozos = []; this.grabador.ondataavailable = e => this.trozos.push(e.data); this.grabador.start(); }
      // pisar a quien habla: en una radio de verdad no se oye, pero Tomás se da cuenta
      this.pisando = this.actual && this.actual.oido && !this.actual.cortada;
    } else {
      const dur = this.t - this.tPulso;
      const voz = this.micro ? this.vozDetectada > 0.35 : dur > 0.5;
      if (this.grabador?.state === 'recording') {
        this.grabador.onstop = async () => {
          if (!voz || this.indicativo) return;
          try { const b = await new Blob(this.trozos).arrayBuffer(); this.indicativo = recortar(this.ctx, await this.ctx.decodeAudioData(b), 3); this.informe.log('Tu indicativo queda grabado'); } catch (e) { /* sin audio */ }
        };
        this.grabador.stop();
      }
      if (voz) { this.alHablado?.({ duracion: dur, durante: this.pisando ? this.actual?.codigo : null }); this.informe.log(`Hablas por el walkie (${dur.toFixed(1)} s)`); }
      else if (dur < 0.45) { this.clics++; this.tUltimoClic = this.t; }
      else this.alMudo?.(dur); // pulsado un rato sin decir nada (solo con micro)
      this.pisando = false;
    }
  }

  // un chasquido muy flojo de vez en cuando: alguien aprieta el botón en otro canal
  chasquidoLejano(t) {
    if (t - (this.tLejano || -9) < 4) return;
    this.tLejano = t;
    this.chasquido(0.12);
  }

  // ---------- fotograma ----------
  actualizar(t, dt, { forzarVoz = false } = {}) {
    this.t = t;
    // la cola: una frase detrás de otra, con un respiro
    if (this.actual && this.actual.tFin !== undefined && t >= this.actual.tFin) {
      const a = this.actual; this.actual = null;
      this.alSubtitulo?.(null);
      if (!(this.tEstatica > t)) this.ruidoGain.gain.setTargetAtTime(this.encendido && this.radio.carga > 0 ? 0.02 : 0, this.ctx.currentTime, 0.2);
      a.res({ oido: a.oido && !a.cortada });
      this.tLibre = t + 0.6;
    }
    if (!this.actual && this.cola.length && t >= (this.tLibre || 0) && this.ctx.state === 'running') {
      // Tomás (y el Largo con su voz) espera hasta 15 s si estás en otro canal: como quien repite «¿Umbral?» a la nada
      const sig = this.cola[0];
      if (!this.seOye(sig) && sig.linea.quien !== 'C' && sig.canal !== 0 && this.encendido) {
        sig.tEspera ??= t;
      }
      if (sig.tEspera !== undefined && !this.seOye(sig) && t - sig.tEspera < 15) this.chasquidoLejano(t);
      else this.empezar(this.cola.shift());
    }
    // un item que se queda cargando sin tFin (voz en camino) no bloquea más de 10 s
    // clics: se cuentan cuando dejas de pulsar 1,3 s
    if (this.clics && !this.pulsando && t - this.tUltimoClic > 1.3) { const n = this.clics; this.clics = 0; this.informe.log(`Clics: ${n}`); this.alClics?.(n); }
    // la voz por el micrófono
    const nivel = this.nivelMicro();
    if (this.pulsando) { if (nivel > 0.035 || forzarVoz) this.vozDetectada += dt; }
    else {
      this.vozAlta = nivel > 0.12 ? this.vozAlta + dt : Math.max(0, this.vozAlta - dt * 2);
      if (this.vozAlta > 0.5) { this.vozAlta = -3; this.alGritar?.(); }
    }
    // sin pila: muda
    this.salida.gain.value = this.encendido && this.radio.carga > 0 ? 1 : 0;
  }

  texto() { return `Canal ${this.canal}${this.encendido ? '' : ' · apagado'}${this.actual ? ' · ' + this.actual.codigo : ''}${this.cola.length ? ' · cola ' + this.cola.length : ''}`; }
}

// ---------- sonidos de la radio, sintetizados ----------
function curvaSaturacion(k) { const n = 1024, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(k * x) / Math.tanh(k); } return c; }
function bufferRuido(ctx, seg) { const b = ctx.createBuffer(1, ctx.sampleRate * seg, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (0.7 + 0.3 * Math.random()); return b; }
function bufferClic(ctx) {
  const sr = ctx.sampleRate, n = Math.floor(sr * 0.09), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) { const t = i / sr; d[i] = (Math.random() * 2 - 1) * Math.exp(-t * 90) * 0.9 + Math.sin(2 * Math.PI * 180 * t) * Math.exp(-t * 60) * 0.4 + (Math.random() * 2 - 1) * 0.15 * Math.exp(-Math.abs(t - 0.04) * 120); }
  return b;
}
// el reloj de pared de la oficina: tic-tac a un segundo, seco, con su resonancia de caja de madera
function bufferTic(ctx) {
  const sr = ctx.sampleRate, n = sr * 2, b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
  for (const [t0, f] of [[0, 2600], [1, 2100]]) {
    const i0 = Math.floor(t0 * sr);
    for (let i = 0; i < sr * 0.05; i++) { const t = i / sr; d[i0 + i] += (Math.random() * 2 - 1) * Math.exp(-t * 300) * 0.8 + Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 120) * 0.5 + Math.sin(2 * Math.PI * 420 * t) * Math.exp(-t * 50) * 0.25; }
  }
  return b;
}

// Murmullo de voz por radio, para las frases sin grabar: pulsos glotales con formantes que cambian por sílaba,
// al ritmo de un hombre mayor que habla despacio. Se entiende que es una voz, no qué dice.
function murmullo(ctx, texto, quien, semilla) {
  const sr = ctx.sampleRate, palabras = texto.split(/\s+/).filter(Boolean);
  const silabas = palabras.reduce((s, p) => s + Math.max(1, Math.round(p.replace(/[^aeiouáéíóú]/gi, '').length || 1)), 0);
  const dur = Math.min(14, 0.4 + silabas * 0.19 + (texto.match(/[.,…?!]/g) || []).length * 0.25);
  const n = Math.floor(sr * dur), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
  let rnd = semilla >>> 0; const r = () => ((rnd = (rnd * 1664525 + 1013904223) >>> 0) / 4294967296);
  const F0 = quien === 'C' ? 125 : 98;
  const VOC = [[730, 1090], [530, 1840], [270, 2290], [570, 840], [300, 870]];
  let fase = 0, sil = 0, tSil = 0, lenSil = 0.19, voc = VOC[0], vocN = VOC[1], pausa = 0;
  const f1 = { a: 0, b: 0 }, f2 = { a: 0, b: 0 };
  const res = (st, f, x, bw) => { const R = Math.exp(-Math.PI * bw / sr), c = 2 * R * Math.cos(2 * Math.PI * f / sr); const y = x + c * st.a - R * R * st.b; st.b = st.a; st.a = y; return y * (1 - R); };
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    if (t - tSil > lenSil) { tSil = t; sil++; voc = vocN; vocN = VOC[Math.floor(r() * VOC.length)]; lenSil = 0.15 + r() * 0.1; pausa = r() < 0.09 ? 0.25 + r() * 0.2 : 0; if (pausa) lenSil += pausa; }
    const k = (t - tSil) / lenSil, env = pausa && k > 1 - pausa / lenSil ? 0 : Math.sin(Math.PI * Math.min(1, k / (1 - (pausa ? pausa / lenSil : 0)))) ** 0.6;
    const f0 = F0 * (1 + 0.08 * Math.sin(t * 2.1 + semilla) - 0.12 * (t / dur));
    fase += f0 / sr; let x = 0; if (fase >= 1) { fase -= 1; x = 1; }
    x += (r() - 0.5) * 0.05;
    const fa = voc[0] + (vocN[0] - voc[0]) * k, fb = voc[1] + (vocN[1] - voc[1]) * k;
    d[i] = (res(f1, fa, x, 90) * 1.0 + res(f2, fb, x, 120) * 0.6) * env * 3.2;
  }
  return b;
}

// C03: alguien respira pegado al micrófono, despacio. Ruido soplado con la forma de cada inspiración y espiración.
function respiracion(ctx, semilla) {
  const sr = ctx.sampleRate, dur = 9, n = sr * dur, b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
  let rnd = semilla >>> 0; const r = () => ((rnd = (rnd * 1664525 + 1013904223) >>> 0) / 4294967296);
  let lp = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr, ciclo = (t % 3) / 3, dentro = ciclo < 0.4;
    const env = dentro ? Math.sin(Math.PI * ciclo / 0.4) ** 2 * 0.7 : Math.sin(Math.PI * (ciclo - 0.45) / 0.55) ** 2 * (ciclo > 0.45 ? 1 : 0);
    lp += ((r() * 2 - 1) - lp) * (dentro ? 0.35 : 0.2);
    d[i] = lp * env * 0.9;
  }
  return b;
}

// La imitación torpe: trozos de las tomas de Tomás, cortados y pegados con cortes secos y fuera de orden.
function montar(ctx, bufs, lenta) {
  const sr = ctx.sampleRate, trozos = [];
  bufs.forEach((b, i) => {
    const len = Math.min(b.duration, 0.5 + Math.random() * 0.7), ini = Math.random() * Math.max(0, b.duration - len);
    trozos.push({ b, ini, len });
  });
  if (lenta) trozos.length = 1;
  const total = trozos.reduce((s, t) => s + t.len + 0.12, 0), out = ctx.createBuffer(1, Math.floor(sr * total * (lenta ? 1.4 : 1)), sr), d = out.getChannelData(0);
  let o = 0;
  for (const t of trozos) {
    const src = t.b.getChannelData(0), i0 = Math.floor(t.ini * sr), L = Math.floor(t.len * sr), paso = lenta ? 0.72 : 1;
    for (let i = 0; i * paso < L && o < d.length; i++, o++) d[o] = src[i0 + Math.floor(i * paso)] || 0;
    o += Math.floor(sr * (0.05 + Math.random() * 0.1));
  }
  return out;
}
function recortar(ctx, b, seg) { const n = Math.min(b.length, Math.floor(seg * b.sampleRate)), o = ctx.createBuffer(1, n, b.sampleRate); o.getChannelData(0).set(b.getChannelData(0).subarray(0, n)); return o; }
function hash(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
function nombreHab(k) { return { dormitorio: 'el dormitorio', bano: 'el baño', cocina: 'la cocina', salon: 'el salón', pasillo: 'el pasillo', otra: 'la otra habitación' }[k] || 'la habitación'; }

// Tu indicativo, deformado (U01, U02): lo dice el Largo con tu voz
export function vozPropia(emisora) { return emisora.indicativo; }
