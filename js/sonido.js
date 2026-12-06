// Sonido en 3D por la casa, sin archivos: todo se sintetiza al arrancar (pasos descalzos, roce dentro de la pared,
// puerta que cruje, respiración, uñas en el marco, golpe, tiza). Cada ruido sale de su sitio con HRTF y,
// si entre él y tu oído hay paredes escaneadas, pierde los agudos y volumen: suena al otro lado del tabique.
// El eco se ajusta al tamaño de la habitación en la que estás.
import * as THREE from 'three';

export class Sonido {
  constructor(cam) {
    this.listener = new THREE.AudioListener();
    cam.add(this.listener);
    this.ctx = this.listener.context;
    this.mapa = null;
    this.b = {};
    this.crearBuffers();
    // eco de la sala: envío común a un convolver
    this.eco = this.ctx.createConvolver();
    this.ecoGain = this.ctx.createGain(); this.ecoGain.gain.value = 0.32;
    this.eco.connect(this.ecoGain).connect(this.listener.getInput());
    this.areaEco = -1;
    this.ponerEco(12);
    this.tizaFuente = null;
    this.zumbido = null;
  }

  async despertar() { if (this.ctx.state !== 'running') await this.ctx.resume().catch(() => {}); }

  // ---------- reproducir ----------
  // tipo: nombre del buffer; pos: Vector3; opciones: vol, tono (playbackRate), alcance
  sonar(tipo, pos, { vol = 1, tono = 1, alcance = 1.2, variante = true } = {}) {
    const lista = this.b[tipo];
    if (!lista || this.ctx.state !== 'running') return null;
    const buf = Array.isArray(lista) ? lista[Math.floor(Math.random() * lista.length)] : lista;
    const s = new THREE.PositionalAudio(this.listener);
    s.setBuffer(buf);
    s.setRefDistance(alcance); s.setRolloffFactor(1.4); s.setDistanceModel('inverse');
    s.panner.panningModel = 'HRTF';
    s.setPlaybackRate(tono * (variante ? 0.94 + Math.random() * 0.12 : 1));
    // paredes de por medio
    const paredes = this.mapa?.listo ? this.mapa.paredesEntre(this.oido(), pos) : 0;
    const filtro = this.ctx.createBiquadFilter();
    filtro.type = 'lowpass';
    filtro.frequency.value = paredes === 0 ? 18000 : paredes === 1 ? 720 : 380;
    filtro.Q.value = 0.5;
    s.setFilter(filtro);
    s.setVolume(vol * Math.pow(0.55, paredes));
    // envío al eco (lo de otra habitación llega más seco: el eco es el de la tuya)
    const envio = this.ctx.createGain(); envio.gain.value = paredes ? 0.25 : 1;
    s.getOutput().connect(envio); envio.connect(this.eco);
    s.position.copy(pos);
    (this.escena || this.listener.parent).add(s);
    s.updateMatrixWorld(true);
    s.play();
    s.source.onended = () => { s.removeFromParent(); try { s.disconnect(); envio.disconnect(); } catch (e) { /* ya desconectado */ } };
    return { audio: s, paredes };
  }

  oido() { return this.listener.getWorldPosition(new THREE.Vector3()); }

  // Eco según el área de la habitación donde estás (baño pequeño, pasillo, salón).
  ponerEco(area) {
    if (Math.abs(area - this.areaEco) < 2) return;
    this.areaEco = area;
    const dur = Math.min(1.6, 0.35 + area * 0.05), sr = this.ctx.sampleRate, n = Math.floor(dur * sr);
    const ir = this.ctx.createBuffer(2, n, sr);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2) * (i < sr * 0.004 ? 0 : 1);
    }
    this.eco.buffer = ir;
  }

  // La tiza rasca mientras pinta: bucle con volumen según la velocidad de la mano.
  tiza(pos, vel) {
    if (this.ctx.state !== 'running') return;
    if (!this.tizaFuente) {
      const s = new THREE.PositionalAudio(this.listener);
      s.setBuffer(this.b.tiza); s.setLoop(true); s.setRefDistance(0.6); s.setVolume(0);
      s.panner.panningModel = 'HRTF';
      (this.escena || this.listener.parent).add(s);
      s.play();
      this.tizaFuente = s;
    }
    this.tizaFuente.position.copy(pos);
    const v = Math.min(1, vel / 0.5);
    this.tizaFuente.gain.gain.setTargetAtTime(0.9 * v, this.ctx.currentTime, 0.03);
    this.tizaFuente.setPlaybackRate(0.85 + v * 0.35);
  }
  tizaCalla() { if (this.tizaFuente) this.tizaFuente.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05); }

  // Zumbido eléctrico de la casa (nevera, transformador). En el apagón se para: el silencio se nota.
  encenderZumbido() {
    if (this.zumbido || this.ctx.state !== 'running') return;
    const g = this.ctx.createGain(); g.gain.value = 0.035;
    const o1 = this.ctx.createOscillator(), o2 = this.ctx.createOscillator();
    o1.frequency.value = 50; o2.frequency.value = 100; o2.type = 'sawtooth';
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260;
    const g2 = this.ctx.createGain(); g2.gain.value = 0.25;
    o1.connect(g); o2.connect(g2).connect(f).connect(g);
    g.connect(this.listener.getInput());
    o1.start(); o2.start();
    this.zumbido = { g, o1, o2 };
  }
  apagarZumbido(seg = 1.2) {
    if (!this.zumbido) return;
    const { g, o1, o2 } = this.zumbido, t = this.ctx.currentTime;
    o1.frequency.setTargetAtTime(32, t, seg / 2); o2.frequency.setTargetAtTime(64, t, seg / 2);
    g.gain.setTargetAtTime(0, t + 0.1, seg / 3);
    setTimeout(() => { try { o1.stop(); o2.stop(); } catch (e) { /* parado */ } }, seg * 2000);
    this.zumbido = null;
  }

  // ---------- síntesis ----------
  crearBuffers() {
    const sr = this.ctx.sampleRate;
    const buf = (seg, fn) => {
      const n = Math.floor(seg * sr), b = this.ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
      fn(d, n, sr);
      normalizar(d);
      return b;
    };
    // Paso descalzo: golpe sordo del talón + palmada de la planta + crujido leve de suelo.
    this.b.paso = Array.from({ length: 6 }, (_, v) => buf(0.32, (d, n) => {
      const lp1 = paso_bajo(), lp2 = paso_bajo(), bp = banda();
      for (let i = 0; i < n; i++) {
        const t = i / sr, r = Math.random() * 2 - 1;
        const talon = lp1(r, 160 + v * 12) * Math.exp(-t * 38) * 2.4;
        const t2 = t - 0.055 - v * 0.006;
        const planta = t2 > 0 ? bp(r, 1400 + v * 120, 1.2) * Math.exp(-t2 * 70) * 0.55 : 0;
        const roce = lp2(r, 900) * Math.exp(-Math.abs(t - 0.12) * 30) * 0.12;
        d[i] = talon + planta + roce;
      }
    }));
    // Roce largo dentro de la pared: algo que se arrastra por el yeso.
    this.b.roce = [0, 1].map(v => buf(1.8, (d, n) => {
      const bp = banda(), lp = paso_bajo();
      let env = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr, r = Math.random() * 2 - 1;
        const objetivo = (Math.sin(t * 7.3 + v) * 0.5 + 0.5) * (Math.sin(t * 2.1) * 0.4 + 0.6) * Math.min(1, t * 3) * Math.min(1, (1.8 - t) * 3);
        env += (objetivo - env) * 0.002;
        d[i] = (bp(r, 1100 + 300 * Math.sin(t * 3), 0.8) * 0.8 + lp(r, 300) * 0.6) * env;
      }
    }));
    // Puerta que cruje: tirones de un gozne seco (stick-slip) a través de dos resonancias de madera.
    this.b.puerta = [0, 1].map(v => buf(2.2, (d, n) => {
      const r1 = resonador(sr, 610 + v * 80, 0.9965), r2 = resonador(sr, 1280 + v * 140, 0.9955), r3 = resonador(sr, 2350, 0.994);
      let fase = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        const ritmo = 34 - 22 * (t / 2.2) + 6 * Math.sin(t * 5 + v);   // se frena al abrirse
        fase += ritmo / sr;
        let x = 0;
        if (fase >= 1) { fase -= 1; x = (0.6 + Math.random() * 0.6) * Math.min(1, t * 4) * Math.min(1, (2.2 - t) * 2); }
        d[i] = r1(x) * 1.0 + r2(x) * 0.7 + r3(x) * 0.25;
      }
    }));
    // Respiración lenta, húmeda, demasiado profunda.
    this.b.respira = buf(4.2, (d, n) => {
      const bp = banda(), bp2 = banda();
      for (let i = 0; i < n; i++) {
        const t = i / sr, r = Math.random() * 2 - 1;
        const dentro = t < 1.7 ? Math.sin(Math.PI * t / 1.7) : 0;
        const fuera = t > 2.0 && t < 4.1 ? Math.sin(Math.PI * (t - 2.0) / 2.1) : 0;
        d[i] = bp(r, 620, 1.4) * dentro * 0.7 + bp2(r, 420 + 120 * fuera, 1.0) * fuera * 1.0;
      }
    });
    // Uñas contra el marco: tres toques secos.
    this.b.unas = buf(0.9, (d, n) => {
      const res = resonador(sr, 2900, 0.985), res2 = resonador(sr, 4300, 0.98);
      const golpes = [0.02, 0.21, 0.36, 0.62];
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        let x = 0;
        for (const g of golpes) if (Math.abs(t - g) < 0.0008) x = (Math.random() * 2 - 1) * 0.9;
        d[i] = res(x) + res2(x) * 0.5;
      }
    });
    // Golpe dentro de la pared.
    this.b.golpe = buf(0.7, (d, n) => {
      const lp = paso_bajo();
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        d[i] = Math.sin(2 * Math.PI * 78 * t) * Math.exp(-t * 9) + lp(Math.random() * 2 - 1, 500) * Math.exp(-t * 40) * 1.5;
      }
    });
    // Tiza sobre yeso: ruido agudo con grano.
    this.b.tiza = buf(1.0, (d, n) => {
      const bp = banda(), bp2 = banda();
      for (let i = 0; i < n; i++) {
        const t = i / sr, r = Math.random() * 2 - 1;
        const grano = Math.random() < 0.03 ? 2.2 : 1;
        d[i] = (bp(r, 3400, 1.1) * 0.8 + bp2(r, 6800, 2) * 0.4) * grano * (0.8 + 0.2 * Math.sin(t * 90));
      }
    });
    // Estática corta (para cuando algo se acerca a la radio; se usa más en F2).
    this.b.estatica = buf(0.8, (d, n) => { for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < 0.01 ? 2 : 0.5); });
  }
}

// ---------- filtros sencillos para la síntesis ----------
function paso_bajo() { let y = 0; return (x, fc) => { const a = 1 - Math.exp(-2 * Math.PI * fc / 48000); y += a * (x - y); return y; }; }
function banda() {
  let lo = 0, bp = 0;
  return (x, fc, q = 1) => { const f = 2 * Math.sin(Math.PI * Math.min(fc, 12000) / 48000); const hp = x - lo - bp / q; bp += f * hp; lo += f * bp; return bp; };
}
function resonador(sr, f, r) {
  const w = 2 * Math.PI * f / sr, a1 = 2 * r * Math.cos(w), a2 = -r * r;
  let y1 = 0, y2 = 0;
  return x => { const y = x + a1 * y1 + a2 * y2; y2 = y1; y1 = y; return y * (1 - r); };
}
function normalizar(d) {
  let m = 0; for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i]));
  if (m > 0) for (let i = 0; i < d.length; i++) d[i] *= 0.9 / m;
  const f = Math.min(400, d.length); // sin chasquidos al empezar y acabar
  for (let i = 0; i < f; i++) { d[i] *= i / f; d[d.length - 1 - i] *= i / f; }
}
