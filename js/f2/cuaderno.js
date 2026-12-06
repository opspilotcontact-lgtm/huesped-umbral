// El cuaderno de Pilar: tapas de cartón con lomo de tela. Empieza con dos hojas escritas y huecos arrancados.
// Las páginas sueltas que encuentras por la casa se meten dentro (soltándolas encima, o cogiéndolas con la otra mano
// mientras lo sostienes) y quedan en su sitio por número. Cogido, se abre; el gatillo pasa la hoja.
import * as THREE from 'three';

const W = 0.148, H = 0.207;            // A5
const LETRA = 'italic 38px Georgia, "Times New Roman", serif';
const RENGLON = 54;

export class Cuaderno {
  constructor({ manos, sonido, informe, paginas, alPapel }) {
    this.manos = manos; this.sonido = sonido; this.informe = informe;
    this.textos = paginas;               // los 6 textos de Pilar (por número)
    this.tiene = new Set();               // números guardados
    this.hoja = 0;                        // pliego abierto: 0 = portada + guarda
    this.giro = null;
    this.grupo = this.modelar();
    alPapel?.(this.izq); alPapel?.(this.der);
    manos.registrar(this.grupo, {
      radio: 0.11, pos: [0.02, 0.05, -0.16], rot: [0.95, -0.12, 0.06], balanceo: 0.8,
      usar: (m, on) => on && this.pasar(m),
      alCoger: () => this.abrir(true), alSoltar: () => this.abrir(false),
    });
    // una página suelta soltada encima, o cogida mientras sostienes el cuaderno, se guarda
    manos.zona(obj => {
      const n = obj.userData.paginaPilar;
      if (!n || !this.grupo.parent) return false;
      if (obj.getWorldPosition(new THREE.Vector3()).distanceTo(this.grupo.getWorldPosition(new THREE.Vector3())) > 0.22) return false;
      this.guardar(obj); return true;
    });
    this.pintar();
  }

  modelar() {
    const g = new THREE.Group();
    const carton = new THREE.MeshStandardMaterial({ color: 0x3b4a3a, roughness: 0.85 });
    const tela = new THREE.MeshStandardMaterial({ color: 0x23201c, roughness: 0.95 });
    const canto = new THREE.MeshStandardMaterial({ color: 0xd9d0b8, roughness: 0.9 });
    // cerrado: tapa, taco de hojas y contratapa
    this.cerrado = new THREE.Group();
    const c = document.createElement('canvas'); c.width = 300; c.height = 420;
    const x = c.getContext('2d');
    x.fillStyle = '#3b4a3a'; x.fillRect(0, 0, 300, 420);
    for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`; x.fillRect(Math.random() * 300, Math.random() * 420, 2, 2); }
    x.fillStyle = '#e7dfc8'; x.fillRect(60, 70, 180, 70);
    x.fillStyle = '#2a2622'; x.font = 'italic 26px Georgia, serif'; x.textAlign = 'center'; x.fillText('Pilar M.', 150, 105); x.font = '16px Georgia, serif'; x.fillText('Canal 7 · 1986', 150, 128);
    const tt = new THREE.CanvasTexture(c); tt.colorSpace = THREE.SRGBColorSpace;
    const tapa = new THREE.Mesh(new THREE.BoxGeometry(W + 0.006, 0.003, H + 0.006), [carton, carton, new THREE.MeshStandardMaterial({ map: tt, roughness: 0.85 }), carton, carton, carton]);
    tapa.position.y = 0.0135;
    const taco = new THREE.Mesh(new THREE.BoxGeometry(W, 0.011, H), canto); taco.position.y = 0.0065;
    const contra = new THREE.Mesh(new THREE.BoxGeometry(W + 0.006, 0.002, H + 0.006), carton); contra.position.y = 0.001;
    const lomo = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.016, H + 0.006), tela); lomo.position.set(-W / 2 - 0.002, 0.007, 0);
    this.cerrado.add(tapa, taco, contra, lomo);
    // abierto: dos páginas planas a cada lado del lomo
    this.abierto = new THREE.Group();
    this.cv = document.createElement('canvas'); this.cv.width = 1024; this.cv.height = 720;
    this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace;
    const mitad = (u0) => { const geo = new THREE.PlaneGeometry(W, H); const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, u0 + uv.getX(i) * 0.5); return geo; };
    const papel = () => new THREE.MeshStandardMaterial({ map: this.tex, roughness: 0.92, side: THREE.DoubleSide });
    this.izq = new THREE.Mesh(mitad(0), papel()); this.izq.position.set(-W / 2, 0.004, 0); this.izq.rotation.set(-Math.PI / 2, 0, 0.06);
    this.der = new THREE.Mesh(mitad(0.5), papel()); this.der.position.set(W / 2, 0.004, 0); this.der.rotation.set(-Math.PI / 2, 0, -0.06);
    const tapas = new THREE.Mesh(new THREE.BoxGeometry(W * 2 + 0.012, 0.002, H + 0.006), carton); tapas.position.y = 0.001;
    // hoja que gira al pasar
    this.volante = new THREE.Group(); this.volante.position.y = 0.006;
    const hv = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ color: 0xe9e2cf, roughness: 0.95, side: THREE.DoubleSide }));
    hv.rotation.x = -Math.PI / 2; hv.position.x = W / 2;
    this.volante.add(hv); this.volante.visible = false;
    this.abierto.add(tapas, this.izq, this.der, this.volante);
    this.abierto.visible = false;
    g.add(this.cerrado, this.abierto);
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.userData.nombre = 'cuaderno de Pilar';
    return g;
  }

  abrir(on) { this.cerrado.visible = !on; this.abierto.visible = on; if (on) this.sonido?.sonar('papel', this.grupo.getWorldPosition(new THREE.Vector3()), { vol: 0.25 }); }

  // pliegos: [guarda | 1] [2 | 3] [4 | 5] [6 | contratapa]
  get pliegos() { return 4; }
  pasar(m) {
    if (this.giro) return;
    this.hoja = (this.hoja + 1) % this.pliegos;
    this.giro = { t: 0 };
    this.volante.visible = true;
    this.sonido?.sonar('rasga', this.grupo.getWorldPosition(new THREE.Vector3()), { vol: 0.25, tono: 1.8 });
  }

  guardar(pagina) {
    const n = pagina.userData.paginaPilar;
    this.tiene.add(n);
    this.manos.quitar(pagina);
    pagina.removeFromParent();
    this.hoja = Math.floor(n / 2);
    this.pintar();
    this.sonido?.sonar('papel', this.grupo.getWorldPosition(new THREE.Vector3()), { vol: 0.35 });
    this.informe.log(`Página ${n} al cuaderno (${this.tiene.size}/6)`);
  }

  pintar() {
    const x = this.cv.getContext('2d');
    for (const lado of [0, 1]) {
      const ox = lado * 512;
      x.fillStyle = '#ebe4d0'; x.fillRect(ox, 0, 512, 720);
      // sombra del lomo
      const gr = x.createLinearGradient(lado ? ox : ox + 512, 0, lado ? ox + 50 : ox + 462, 0);
      gr.addColorStop(0, 'rgba(60,45,30,0.35)'); gr.addColorStop(1, 'rgba(60,45,30,0)');
      x.fillStyle = gr; x.fillRect(ox, 0, 512, 720);
      x.strokeStyle = 'rgba(70,90,140,0.28)'; x.lineWidth = 2;
      for (let y = 120; y < 690; y += RENGLON) { x.beginPath(); x.moveTo(ox + 34, y); x.lineTo(ox + 478, y); x.stroke(); }
      const n = this.hoja * 2 + lado;      // 0 = guarda, 1..6, 7 = contratapa
      this.pintarPagina(x, ox, n);
    }
    this.tex.needsUpdate = true;
  }

  pintarPagina(x, ox, n) {
    x.fillStyle = '#23304f'; x.font = LETRA; x.textAlign = 'left';
    if (n === 0) {
      x.font = 'italic 44px Georgia, serif'; x.fillText('Si lees esto, la casa', ox + 46, 166); x.fillText('ya te ha elegido.', ox + 46, 220);
      x.font = LETRA; ['Lo que sé está aquí.', 'Lo que falta lo arranqué', 'yo y lo escondí donde', 'él no mira. — P.'].forEach((l, i) => x.fillText(l, ox + 46, 382 + i * RENGLON));
      return;
    }
    if (n === 7) { x.font = '20px Georgia, serif'; x.fillStyle = '#5a5044'; x.fillText(`Páginas: ${[...this.tiene].sort().join(' · ') || 'ninguna'}`, ox + 50, 650); return; }
    if (!this.tiene.has(n)) {
      // arrancada: restos de papel junto al lomo
      x.fillStyle = '#3b3328'; x.fillRect(ox, 0, 512, 720);
      x.fillStyle = '#ebe4d0';
      const borde = n % 2 ? 0 : 512 - 34;
      x.beginPath(); x.moveTo(ox + borde, 0);
      for (let y = 0; y <= 720; y += 24) x.lineTo(ox + borde + 34 * (n % 2 ? 1 : 0) + (Math.random() - 0.5) * 18 * (n % 2 ? 1 : -1) + (n % 2 ? 0 : 0), y);
      x.lineTo(ox + borde + (n % 2 ? 0 : 34), 720); x.closePath(); x.fill();
      x.fillStyle = '#8a8070'; x.font = 'italic 30px Georgia, serif'; x.textAlign = 'center'; x.fillText(`(falta la ${n})`, ox + 256, 380);
      return;
    }
    const palabras = this.textos[n - 1].split(' ');
    let linea = '', y = 166;
    for (const p of palabras) { if (x.measureText(linea + p).width > 420) { x.fillText(linea, ox + 46, y); y += RENGLON; linea = ''; } linea += p + ' '; }
    x.fillText(linea, ox + 46, y);
    x.font = '18px Georgia, serif'; x.fillText(String(n), n % 2 ? ox + 460 : ox + 40, 680);
  }

  actualizar(t, dt) {
    if (!this.giro) return;
    this.giro.t += dt / 0.45;
    const k = Math.min(1, this.giro.t);
    this.volante.rotation.z = Math.PI * (k * k * (3 - 2 * k));
    this.volante.position.y = 0.006 + Math.sin(Math.PI * k) * 0.03;
    if (k >= 0.5 && !this.giro.pintado) { this.giro.pintado = true; this.pintar(); }
    if (k >= 1) { this.giro = null; this.volante.visible = false; this.volante.rotation.z = 0; }
  }
}

// Página suelta de Pilar: arrancada del cuaderno, con el borde roto en el lado del lomo
export function crearPaginaSuelta(texto, n) {
  const c = document.createElement('canvas'); c.width = 300; c.height = 420;
  const x = c.getContext('2d');
  x.fillStyle = '#e8e0cc'; x.fillRect(0, 0, 300, 420);
  x.fillStyle = 'rgba(0,0,0,0)'; x.globalCompositeOperation = 'destination-out';
  x.beginPath(); x.moveTo(0, 0); for (let y = 0; y <= 420; y += 14) x.lineTo(4 + Math.random() * 8, y); x.lineTo(0, 420); x.closePath(); x.fill();
  x.globalCompositeOperation = 'source-over';
  x.strokeStyle = 'rgba(70,90,140,0.35)'; for (let y = 60; y < 420; y += 26) { x.beginPath(); x.moveTo(16, y); x.lineTo(286, y); x.stroke(); }
  x.fillStyle = '#23304f'; x.font = 'italic 22px Georgia, serif';
  const palabras = texto.split(' '); let linea = '', y = 82;
  for (const p of palabras) { if (x.measureText(linea + p).width > 255) { x.fillText(linea, 22, y); y += 26; linea = ''; } linea += p + ' '; }
  x.fillText(linea, 22, y);
  x.font = '16px Georgia, serif'; x.fillText(String(n), 270, 400);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, side: THREE.DoubleSide, transparent: true, alphaTest: 0.5 }));
  m.castShadow = true;
  const g = new THREE.Group(); g.add(m);
  g.rotation.order = 'YXZ'; g.rotation.x = -Math.PI / 2;
  g.userData.fondo = H; g.userData.paginaPilar = n; g.userData.nombre = `página ${n} de Pilar`;
  g.userData.papel = m;
  return g;
}
