// El fax de la harinera (su pareja aparece en tu casa, enchufado a tu pared).
// Metes la foto seca boca abajo en la ranura, marcas el número de la oficina en el teclado (los tonos suenan),
// pulsas # y el fax llama, conecta y chilla 15 s mientras traga la foto: lo oye toda la casa.
// Si la foto está mojada, se atasca. Después, Tomás contesta: el fax imprime su hoja y la arrancas.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const TECLAS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];

export class Fax {
  constructor({ scene, manos, sonido, informe, numero }) {
    this.scene = scene; this.manos = manos; this.sonido = sonido; this.informe = informe;
    this.numero = numero; this.marcado = ''; this.ultimo = '';
    this.estado = 'LISTO'; this.doc = null; this.hojas = [];
    this.papel = 1;            // hojas que quedan en el rollo de dentro: la segunda respuesta ya no cabe
    this.pendiente = null;
    this.t = 0; this.cola = []; // reloj del juego: lo que pasa dentro de x segundos
    this.grupo = this.modelar();
    this.pantalla('LISTO');
    // soltar una foto cerca de la ranura: entra boca abajo
    manos.zona(obj => {
      if (!obj.userData.esFoto || this.doc || this.ocupado) return false;
      if (obj.getWorldPosition(new THREE.Vector3()).distanceTo(this.ranura.getWorldPosition(new THREE.Vector3())) > 0.16) return false;
      this.meter(obj); return true;
    });
    // el rollo nuevo: se suelta encima del fax
    manos.zona(obj => {
      if (!obj.userData.rollo) return false;
      if (obj.getWorldPosition(new THREE.Vector3()).distanceTo(this.grupo.getWorldPosition(new THREE.Vector3()).setY(this.grupo.position.y + 0.12)) > 0.3) return false;
      this.cargarRollo(obj); return true;
    });
    this.alEnviar = null; this.alRecibir = null;
  }

  modelar() {
    const g = new THREE.Group();
    const beige = new THREE.MeshStandardMaterial({ color: 0xc9bea6, roughness: 0.55 });
    const oscuro = new THREE.MeshStandardMaterial({ color: 0x5a554c, roughness: 0.6 });
    const cuerpo = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.1, 0.28, 3, 0.012), beige); cuerpo.position.y = 0.05;
    const rampa = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.03, 0.1, 2, 0.006), beige); rampa.position.set(-0.03, 0.105, -0.1); rampa.rotation.x = -0.35;
    const bandeja = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.004, 0.08), oscuro); bandeja.position.set(-0.03, 0.03, 0.17); bandeja.rotation.x = 0.12;
    // auricular sobre su horquilla
    const auri = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.035, 0.22, 3, 0.012), beige); auri.position.set(0.14, 0.12, 0); auri.rotation.x = 0;
    const cable = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.003, 6, 30, Math.PI * 6), oscuro); cable.position.set(0.17, 0.06, 0.12); cable.rotation.y = Math.PI / 2;
    g.add(cuerpo, rampa, bandeja, auri, cable);
    // pantalla verde
    this.cv = document.createElement('canvas'); this.cv.width = 256; this.cv.height = 64;
    this.texLcd = new THREE.CanvasTexture(this.cv); this.texLcd.colorSpace = THREE.SRGBColorSpace;
    const lcd = new THREE.Mesh(new THREE.PlaneGeometry(0.075, 0.019), new THREE.MeshStandardMaterial({ map: this.texLcd, emissive: 0xffffff, emissiveMap: this.texLcd, emissiveIntensity: 0.35, roughness: 0.3 }));
    lcd.rotation.x = -Math.PI / 2 + 0.15; lcd.position.set(0.04, 0.101, 0.04);
    g.add(lcd);
    // teclado 3×4: cada tecla se pulsa tocándola
    this.teclas = new Map();
    TECLAS.forEach((k, i) => {
      const cx = document.createElement('canvas'); cx.width = cx.height = 64;
      const x = cx.getContext('2d'); x.fillStyle = '#e8e2d4'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#26221d'; x.font = 'bold 38px Arial'; x.textAlign = 'center'; x.fillText(k, 32, 46);
      const t = new THREE.CanvasTexture(cx); t.colorSpace = THREE.SRGBColorSpace;
      const m = new THREE.Mesh(new RoundedBoxGeometry(0.016, 0.008, 0.013, 2, 0.002), [beige, beige, new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 }), beige, beige, beige]);
      m.position.set(0.01 + (i % 3) * 0.021, 0.103, 0.075 + Math.floor(i / 3) * 0.018);
      g.add(m);
      this.teclas.set(k, m);
      this.manos.registrar(m, { radio: 0.012, toque: true, alCoger: () => this.pulsar(k) });
    });
    // ranura del documento (arriba, detrás) y salida del papel recibido (delante)
    this.ranura = new THREE.Object3D(); this.ranura.position.set(-0.03, 0.13, -0.12); g.add(this.ranura);
    const boca = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.004, 0.006), new THREE.MeshStandardMaterial({ color: 0x0b0b0b })); boca.position.set(-0.03, 0.112, -0.06); g.add(boca);
    this.salidaHoja = new THREE.Object3D(); this.salidaHoja.position.set(-0.03, 0.09, 0.13); g.add(this.salidaHoja);
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.userData.nombre = 'fax';
    g.userData.fondo = 0.28;
    return g;
  }

  pantalla(txt, sub = '') {
    const x = this.cv.getContext('2d');
    x.fillStyle = '#3d5a24'; x.fillRect(0, 0, 256, 64);
    x.fillStyle = '#0f1a08'; x.font = 'bold 26px monospace'; x.fillText(txt.slice(0, 16), 8, 28);
    x.font = '20px monospace'; x.fillText(sub.slice(0, 20), 8, 55);
    this.texLcd.needsUpdate = true;
  }

  pulsar(k) {
    const pos = this.teclas.get(k).getWorldPosition(new THREE.Vector3());
    this.teclas.get(k).position.y = 0.1; setTimeout(() => this.teclas.get(k).position.y = 0.103, 120);
    this.sonido?.dtmf(k, pos);
    if (this.ocupado) return;
    if (k === '*') { this.marcado = this.marcado.slice(0, -1); this.pantalla('MARCAR', formato(this.marcado)); return; }
    if (k === '#') { this.llamar(); return; }
    if (this.marcado.length < 12) this.marcado += k;
    this.pantalla('MARCAR', formato(this.marcado));
  }

  meter(foto) {
    this.doc = foto;
    this.grupo.attach(foto);
    foto.position.copy(this.ranura.position).add(new THREE.Vector3(0, 0.02, -0.01));
    foto.rotation.set(-0.35 - Math.PI / 2 + Math.PI, 0, Math.PI); // boca abajo, apoyada en la rampa
    foto.userData.enFax = this;
    this.sonido?.sonar('pinza', this.ranura.getWorldPosition(new THREE.Vector3()), { vol: 0.25, tono: 0.6 });
    this.pantalla('DOCUMENTO', 'MARQUE Y PULSE #');
    this.informe.log(`Foto en la ranura del fax (${foto.userData.estado.mojada > 0.3 ? 'MOJADA' : 'seca'})`);
  }
  sacar(foto) {
    if (this.doc !== foto) return;
    this.doc = null; foto.userData.enFax = null;
    if (this.estado === 'ATASCO') { this.estado = 'LISTO'; this.ocupado = false; this.pantalla('LISTO'); }
    else if (this.estado === 'ENVIANDO') {
      this.estado = 'LISTO'; this.ocupado = false; this.pantalla('CANCELADO', 'PULSE # PARA REPETIR');
      this.sonido?.sonar('error', this.ranura.getWorldPosition(new THREE.Vector3()), { vol: 0.4, variante: false });
      this.informe.log('Fax: envío cortado (sacaste la foto)');
    }
  }

  llamar() {
    const num = this.marcado || this.ultimo;
    if (!num) { this.pantalla('MARQUE NÚMERO'); return; }
    this.ocupado = true; this.ultimo = num; this.marcado = '';
    this.pantalla('LLAMANDO', formato(num));
    const pos = this.grupo.getWorldPosition(new THREE.Vector3()).setY(0.2);
    this.informe.log(`Fax: llamando al ${formato(num)}`);
    let t = 0;
    const paso = (ms, fn) => { t += ms; this.luego(t / 1000, fn); };
    paso(300, () => this.sonido?.sonar('tono', pos, { vol: 0.4, variante: false }));
    paso(3000, () => this.sonido?.sonar('tono', pos, { vol: 0.4, variante: false }));
    paso(3000, () => {
      if (num !== this.numero) {
        this.sonido?.sonar('error', pos, { vol: 0.5, variante: false });
        this.pantalla('NÚMERO ERRÓNEO', formato(num)); this.ocupado = false;
        this.informe.log('Fax: número equivocado');
        return;
      }
      this.pantalla('CONECTADO', 'HARINERA');
      this.sonido?.sonar('fax', pos, { vol: 1.0, alcance: 2.2, variante: false });
      this.alEnviar?.(pos);   // el chillido se oye en toda la casa
      this.alConectar?.(!!this.doc);
      this.informe.log('Fax: conectado con la harinera. Chilla 15 s');
      if (!this.doc) { this.luego(4, () => { this.pantalla('SIN DOCUMENTO'); this.ocupado = false; }); return; }
      this.estado = 'ENVIANDO'; this.tEnvio = this.t;
    });
  }

  luego(seg, fn) { this.cola.push({ t: this.t + seg, fn }); }

  actualizar(t, dt) {
    this.t = t;
    for (const c of this.cola.filter(c => c.t <= t)) { this.cola.splice(this.cola.indexOf(c), 1); c.fn(); }
    // la foto entra en el fax, línea a línea
    if (this.estado === 'ENVIANDO' && this.doc) {
      const k = (this.t - this.tEnvio) / 15;
      const e = this.doc.userData.estado;
      if (e.mojada > 0.3 && k > 0.2) {
        this.estado = 'ATASCO';
        this.pantalla('ATASCO', 'RETIRE EL PAPEL');
        this.sonido?.sonar('atasco', this.ranura.getWorldPosition(new THREE.Vector3()), { vol: 0.8, variante: false });
        this.informe.log('Fax: ATASCO (la foto estaba mojada). Hay que sacarla');
        return;
      }
      this.doc.position.copy(this.ranura.position).add(new THREE.Vector3(0, 0.02 - k * 0.03, -0.01 + k * 0.1));
      this.pantalla('ENVIANDO', `${Math.round(k * 100)} %`);
      if (k >= 1) {
        const foto = this.doc;
        this.estado = 'LISTO'; this.ocupado = false;
        // sale por delante, a la bandeja
        foto.position.copy(this.salidaHoja.position).add(new THREE.Vector3(0, -0.05, 0.02)); foto.rotation.set(-Math.PI / 2 + 0.12, 0, 0);
        this.doc = null; foto.userData.enFax = null;
        this.manos.caer(foto); this.scene.attach(foto);
        this.pantalla('ENVIADO', 'OK');
        this.informe.log(`Fax enviado · ${foto.userData.conLargo ? 'con el Largo' : 'sin el Largo'} · sal ${Math.round(foto.userData.estado.sal * 100)} % · manchas ${Math.round(foto.userData.estado.manchas * 100)} %`);
        this.alEnviado?.(foto);
        const r = this.respuestaDe ? this.respuestaDe(foto) : respuesta(foto);
        if (r) this.luego(14, () => this.recibir(r));
      }
    }
    // hoja que se imprime
    for (const h of this.hojas) {
      if (h.k < 1) {
        h.k = Math.min(1, h.k + dt / 7);
        h.malla.scale.y = Math.max(0.01, h.k);
        if (h.k >= 1) { h.ruido?.vol(0); this.pantalla('RECIBIDO', 'ARRANQUE LA HOJA'); }
      }
    }
  }

  cargarRollo(rollo) {
    this.manos.quitar(rollo); rollo.removeFromParent();
    this.papel = 12;
    const p = this.grupo.getWorldPosition(new THREE.Vector3());
    this.sonido?.sonar('pinza', p, { vol: 0.5, tono: 0.5 });
    this.luego(0.4, () => this.sonido?.sonar('pinza', p, { vol: 0.5, tono: 0.8 }));
    this.informe.log('Rollo de papel nuevo en el fax');
    if (this.pendiente) { const t = this.pendiente; this.pendiente = null; this.pantalla('PAPEL OK', 'RECIBIENDO'); this.luego(1.5, () => this.recibir(t)); }
    else this.pantalla('PAPEL OK');
  }

  // Tomás contesta: hoja de papel térmico, tramada, con su letra. contenido: texto, o { texto, imagen (canvas), cabecera }
  recibir(contenido) {
    const texto = typeof contenido === 'string' ? contenido : contenido.texto || '';
    if (this.papel <= 0) {
      this.pendiente = contenido;
      this.pantalla('SIN PAPEL', 'MENSAJE EN MEMORIA');
      this.sonido?.sonar('error', this.grupo.getWorldPosition(new THREE.Vector3()).setY(0.2), { vol: 0.5, variante: false });
      this.informe.log('Fax: llega una respuesta pero no queda papel. Busca el rollo');
      this.alSinPapel?.();
      return;
    }
    this.papel--;
    const pos = this.grupo.getWorldPosition(new THREE.Vector3()).setY(0.2);
    this.sonido?.sonar('tono', pos, { vol: 0.5, tono: 1.3, variante: false });
    this.luego(1.8, () => this.sonido?.sonar('tono', pos, { vol: 0.5, tono: 1.3, variante: false }));
    this.luego(3.8, () => {
      this.pantalla('RECIBIENDO', 'LECHUZA');
      const hoja = crearHoja(contenido);
      const pivote = new THREE.Group(); pivote.position.copy(this.salidaHoja.position); pivote.rotation.x = -0.35;
      this.grupo.add(pivote);
      pivote.add(hoja.malla);
      hoja.malla.geometry.translate(0, -0.15, 0); // cuelga de la boca y crece hacia abajo
      hoja.malla.userData.nombre = 'hoja del fax';
      const h = { malla: hoja.malla, k: 0, pivote, texto, ruido: this.sonido?.bucle('imprime', pivote, { alcance: 0.7 }) };
      h.ruido?.vol(0.6);
      this.hojas.push(h);
      // arrancarla: se coge del borde y se tira
      hoja.malla.userData.hoja = true;
      this.manos.registrar(hoja.malla, {
        radio: 0.12, pos: [0, 0.2, -0.16], rot: [-0.45, 0, 0],
        alCoger: () => {
          if (h.k < 1) return;
          this.sonido?.sonar('rasga', hoja.malla.getWorldPosition(new THREE.Vector3()), { vol: 0.6 });
          h.ruido?.parar();
          this.informe.log('Arrancas la hoja del fax');
          this.alArrancar?.(h);
        },
        plano: true,
      });
      this.informe.log(`Fax recibido: «${texto || 'una imagen'}»`);
      this.alRecibir?.(texto, h);
    });
  }

  texto() { return `Fax: ${this.pendiente ? 'SIN PAPEL' : this.estado} · papel ${this.papel}${this.marcado ? ' · ' + formato(this.marcado) : ''}${this.doc ? ' · doc' : ''}`; }
}

function formato(n) { return n.replace(/^(\d{3})(\d{0,2})(\d{0,2})(\d{0,2})/, (m, a, b, c, d) => [a, b, c, d].filter(Boolean).join(' ')); }

// Lo que contesta Tomás según lo que ve en la foto (provisional: el guion completo llega en F4)
function respuesta(foto) {
  const e = foto.userData.estado;
  if (e.sal < 0.3) return 'Umbral: la foto está en blanco. ¿La has metido en agua con sal? Sin sal no sale. Repítela. T.';
  if (e.manchas > 0.5) return 'Umbral: llega manchada. La has mecido a lo bruto. No veo lo que importa. Despacio, como una cuna. T.';
  if (foto.userData.conLargo) return 'Umbral: ESTÁ AHÍ. En ese marco. No pases por esa puerta. Mira sus ojos en la foto y contéstame por radio. T.';
  return 'Umbral: recibida. Ese marco está limpio. Pero no te fíes: cambia de sitio. Sigue buscando la cámara en las otras habitaciones. T.';
}

// cabecera: false (sin cabecera), una cadena (F4: «PARTE · 23:40») o, por defecto, la de la harinera
export function crearHoja(contenido) {
  const texto = typeof contenido === 'string' ? contenido : contenido.texto || '';
  const imagen = typeof contenido === 'string' ? null : contenido.imagen, cabecera = typeof contenido === 'string' || contenido.cabecera !== false;
  const W = 512, H = 720, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.fillStyle = '#ece9e0'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#1a1a1a'; x.font = '18px monospace';
  if (cabecera && typeof contenido.cabecera === 'string') { x.fillText(contenido.cabecera, 16, 30); x.fillText('DE: LECHUZA', 370, 30); }
  else if (cabecera) { x.fillText('14-11-86 03:12  DE: HARINERA STA. ROSA', 16, 30); x.fillText('PAG. 01', 420, 30); }
  let y = 110;
  if (imagen) { const a = Math.min((W - 40) / imagen.width, 440 / imagen.height); x.drawImage(imagen, (W - imagen.width * a) / 2, cabecera ? 50 : 30, imagen.width * a, imagen.height * a); y = (cabecera ? 50 : 30) + imagen.height * a + 50; }
  x.font = 'italic 34px "Segoe Script", "Bradley Hand", cursive';
  for (const parrafo of texto.split('\n')) {
    const pal = parrafo.split(' '); let l = '';
    for (const p of pal) { if (x.measureText(l + p).width > W - 60) { x.fillText(l, 30, y); y += 44; l = ''; } l += p + ' '; }
    x.fillText(l, 30, y); y += 44;
  }
  // tramado de fax: umbral con ruido y rayas horizontales
  const img = x.getImageData(0, 0, W, H), d = img.data;
  for (let i = 0; i < W * H; i++) {
    const v = d[i * 4] / 255, row = Math.floor(i / W);
    const ruido = (Math.random() - 0.5) * 0.25 + (row % 7 === 0 ? 0.08 : 0);
    const o = v + ruido > 0.62 ? 236 : 26;
    d[i * 4] = o; d[i * 4 + 1] = o - 2; d[i * 4 + 2] = o - 6;
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const malla = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.3), new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, side: THREE.DoubleSide }));
  malla.castShadow = true;
  return { malla };
}
