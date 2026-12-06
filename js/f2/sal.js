// El bote de sal: uno solo para revelar y para cerrar umbrales. Se inclina para verter; los granos caen de verdad,
// se quedan en el suelo y, si tapan el ancho de una puerta, el umbral queda sellado. Si caen en la cubeta, la salan.
// Se ve cuánto queda por la ventanita del bote, y se rellena acercándolo al saco de sal gorda.
import * as THREE from 'three';

const GRANO = 0.0006;      // fracción del bote por grano
const MAX_SUELO = 5000;

export class Sal {
  constructor(scene, manos, sonido, informe) {
    this.scene = scene; this.manos = manos; this.sonido = sonido; this.informe = informe;
    this.cantidad = 0.75;
    this.umbrales = []; this.sellados = new Set(); this.franjas = new Map();
    this.cubeta = null; this.saco = null;
    this.bote = this.modelarBote();
    manos.registrar(this.bote, { radio: 0.05, pos: [0, -0.03, -0.035], rot: [0.12, -0.1, 0], balanceo: 0.4, libreRot: true, alturaApoyo: 0 });
    // granos en el aire
    this.aire = [];
    const geo = new THREE.BoxGeometry(0.0022, 0.0022, 0.0022);
    const mat = new THREE.MeshStandardMaterial({ color: 0xf1efe8, roughness: 0.6, emissive: 0xffffff, emissiveIntensity: 0.01 });
    this.volando = new THREE.InstancedMesh(geo, mat, 400); this.volando.count = 0; this.volando.frustumCulled = false;
    this.suelo = new THREE.InstancedMesh(geo, mat, MAX_SUELO); this.suelo.count = 0; this.suelo.frustumCulled = false;
    this.suelo.receiveShadow = true;
    scene.add(this.volando, this.suelo);
    this.acum = 0;
  }

  modelarBote() {
    const g = new THREE.Group();
    const c = document.createElement('canvas'); c.width = 512; c.height = 256;
    const x = c.getContext('2d');
    x.fillStyle = '#1f4f8a'; x.fillRect(0, 0, 512, 256);
    x.fillStyle = '#f3efe4'; x.fillRect(0, 70, 512, 110);
    x.fillStyle = '#c4262e'; x.font = 'bold 64px Georgia, serif'; x.textAlign = 'center'; x.fillText('SAL', 150, 150);
    x.fillStyle = '#1f4f8a'; x.font = '22px Georgia, serif'; x.fillText('FINA DE MESA · 1 kg', 150, 176);
    x.fillStyle = '#f3efe4'; x.font = '18px Georgia, serif'; x.fillText('Salinas de Cádiz', 150, 230);
    x.fillStyle = 'rgba(0,0,0,0.55)'; x.fillRect(380, 30, 40, 200); // la ventanita
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const carton = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.13, 28, 1, true), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, side: THREE.DoubleSide }));
    carton.position.y = 0.065;
    const tapa = new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.037, 0.006, 28), new THREE.MeshStandardMaterial({ color: 0xd9d4c7, roughness: 0.6, metalness: 0.4 }));
    tapa.position.y = 0.131;
    const pico = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.008, 0.012), new THREE.MeshStandardMaterial({ color: 0xd9d4c7, metalness: 0.5, roughness: 0.4 }));
    pico.position.set(0.022, 0.137, 0);
    const fondo = new THREE.Mesh(new THREE.CircleGeometry(0.036, 28), new THREE.MeshStandardMaterial({ color: 0x8a7a5a }));
    fondo.rotation.x = -Math.PI / 2; fondo.position.y = 0.001;
    // relleno visible por la ventanita
    this.relleno = new THREE.Mesh(new THREE.CylinderGeometry(0.0345, 0.0345, 1, 20), new THREE.MeshStandardMaterial({ color: 0xf6f4ee, roughness: 0.9 }));
    g.add(carton, tapa, pico, fondo, this.relleno);
    g.traverse(o => { o.castShadow = true; o.receiveShadow = true; });
    this.boca = new THREE.Object3D(); this.boca.position.set(0.026, 0.14, 0); g.add(this.boca);
    g.userData.nombre = 'bote de sal';
    return g;
  }

  // Saco de sal gorda: acercar el bote lo rellena
  modelarSaco() {
    const g = new THREE.Group();
    const c = document.createElement('canvas'); c.width = 256; c.height = 320;
    const x = c.getContext('2d');
    x.fillStyle = '#d6cbb2'; x.fillRect(0, 0, 256, 320);
    for (let i = 0; i < 400; i++) { x.fillStyle = `rgba(120,100,70,${Math.random() * 0.15})`; x.fillRect(Math.random() * 256, Math.random() * 320, 2, 2); }
    x.fillStyle = '#7a2a1f'; x.font = 'bold 40px Georgia, serif'; x.textAlign = 'center'; x.fillText('SAL GORDA', 128, 140);
    x.font = '24px Georgia, serif'; x.fillText('3 kg', 128, 180);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const saco = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.32, 0.12, 4, 4, 2), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }));
    const p = saco.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) * (1 - Math.max(0, y) * 0.5)); p.setZ(i, p.getZ(i) * (1 + Math.sin(p.getX(i) * 20) * 0.05)); }
    saco.geometry.computeVertexNormals();
    saco.position.y = 0.16;
    g.add(saco); g.traverse(o => { o.castShadow = true; o.receiveShadow = true; });
    this.saco = g;
    return g;
  }

  ponerUmbrales(lista) {
    // F4: también ventanas y espejo (la sal se pone en el suelo, debajo, a lo ancho)
    this.umbrales = lista.filter(u => (this.tipos || ['puerta']).includes(u.tipo) && u.x && u.n && u.ancho > 0);
    for (const u of this.umbrales) if (!this.franjas.has(u)) this.franjas.set(u, new Array(10).fill(0));
  }

  actualizar(t, dt, apoyo) {
    // la ventanita del bote
    this.relleno.scale.y = Math.max(0.001, this.cantidad * 0.12);
    this.relleno.position.y = 0.004 + this.relleno.scale.y / 2;
    this.relleno.visible = this.cantidad > 0.005;

    // verter: el bote inclinado más de ~70°
    const arriba = new THREE.Vector3(0, 1, 0).applyQuaternion(this.bote.getWorldQuaternion(new THREE.Quaternion()));
    const cogido = this.bote.userData.agarre.cogido;
    const flujo = cogido && this.cantidad > 0 ? THREE.MathUtils.clamp((0.35 - arriba.y) / 1.0, 0, 1) : 0;
    if (flujo > 0) {
      this.acum += dt * 60 * flujo;
      const boca = this.boca.getWorldPosition(new THREE.Vector3());
      while (this.acum >= 1 && this.aire.length < 400) {
        this.acum -= 1;
        this.aire.push({ p: boca.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.008, 0, (Math.random() - 0.5) * 0.008)), v: new THREE.Vector3((Math.random() - 0.5) * 0.08, -0.1, (Math.random() - 0.5) * 0.08).addScaledVector(arriba, 0.15) });
        this.cantidad = Math.max(0, this.cantidad - GRANO);
      }
    }
    if (!this.ruido && flujo > 0) this.ruido = this.sonido?.bucle('sal', this.bote, { alcance: 0.5 });
    this.ruido?.vol(flujo * 0.7);
    if (this.cantidad <= 0 && flujo > 0 && !this.avisoVacio) { this.avisoVacio = true; this.informe.log('El bote de sal está vacío'); }

    // granos en el aire: caen y se quedan donde tocan
    const m = new THREE.Matrix4();
    for (let i = this.aire.length - 1; i >= 0; i--) {
      const g = this.aire[i];
      g.v.y -= 9.8 * dt; g.p.addScaledVector(g.v, dt);
      if (this.cubeta?.contiene(g.p, 0.06)) { this.cubeta.echarSal(GRANO); this.aire.splice(i, 1); continue; }
      const y = apoyo(g.p);
      if (g.p.y <= y) { this.posar(new THREE.Vector3(g.p.x, y + 0.001, g.p.z)); this.aire.splice(i, 1); }
    }
    this.volando.count = this.aire.length;
    this.aire.forEach((g, i) => { m.makeRotationY(i).setPosition(g.p); this.volando.setMatrixAt(i, m); });
    this.volando.instanceMatrix.needsUpdate = true;

    // rellenar en el saco
    if (this.saco && cogido && this.bote.getWorldPosition(new THREE.Vector3()).distanceTo(this.saco.getWorldPosition(new THREE.Vector3()).setY(this.saco.position.y + 0.3)) < 0.3 && this.cantidad < 1) {
      this.cantidad = Math.min(1, this.cantidad + dt * 0.35); this.avisoVacio = false;
      this.tRelleno = (this.tRelleno || 0) - dt;
      if (this.tRelleno <= 0) { this.tRelleno = 0.9; this.sonido?.sonar('sal', this.bote.getWorldPosition(new THREE.Vector3()), { vol: 0.5 }); }
    }
  }

  posar(p) {
    if (this.suelo.count >= MAX_SUELO) return;
    const m = new THREE.Matrix4().makeRotationY(Math.random() * 6).setPosition(p);
    this.suelo.setMatrixAt(this.suelo.count++, m);
    this.suelo.instanceMatrix.needsUpdate = true;
    // ¿tapa el ancho de una puerta?
    for (const u of this.umbrales) {
      const d = p.clone().sub(u.c); d.y = 0;
      const a = d.dot(u.x), b = d.dot(u.n);
      if (Math.abs(b) > 0.18 || Math.abs(a) > u.ancho / 2) continue;
      const f = this.franjas.get(u), k = Math.min(9, Math.floor((a / u.ancho + 0.5) * 10));
      f[k]++;
      if (!this.sellados.has(u) && f.filter(x => x >= 3).length >= 8) {
        this.sellados.add(u);
        this.informe.log(`Umbral sellado con sal: ${u.tipo} #${u.id} (quedan ${Math.round(this.cantidad * 100)} % en el bote)`);
        this.alSellar?.(u);
      }
    }
  }

  // El Largo empuja: la sal salta. Quedan franjas sin cubrir y hay que reponerla.
  romper(u) {
    const f = this.franjas.get(u);
    if (!f || !this.sellados.has(u)) return;
    for (let k = 0; k < f.length; k++) if (Math.random() < 0.5) f[k] = 0;
    f[Math.floor(Math.random() * 10)] = 0; f[Math.floor(Math.random() * 10)] = 0;
    this.sellados.delete(u);
    this.sonido?.sonar('sal', u.c.clone().setY(0.05), { vol: 1, alcance: 1.4 });
    this.informe.log(`La sal de ${u.tipo} #${u.id} ha saltado: hay que reponerla`);
    this.alRomper?.(u);
  }

  texto() { return `Sal: ${Math.round(this.cantidad * 100)} % · sellados ${this.sellados.size}`; }
}
