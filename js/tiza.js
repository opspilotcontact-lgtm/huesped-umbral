// Tiza: se traza tocando la pared real con la punta (o, en el ordenador, apuntando con el ratón).
// El trazo se pega al plano escaneado más cercano, suelta polvo y suena. Los trazos de una misma zona forman
// una marca; cuando la mano se aparta, la marca se lee: el marco de una puerta, una ventana o una cruz.
// Así el juego sabe dónde están tus umbrales: la tiza es también la calibración.
import * as THREE from 'three';
import { Umbral } from './puertas.js';

const TOL = 0.06;          // distancia máxima de la punta a la pared para que pinte
const PASO = 0.012;        // un punto nuevo cada 12 mm
const ANCHO = 0.019;       // ancho del trazo
const CIERRE = 1.6;        // segundos sin pintar para leer la marca
const JUNTAS = 0.6;        // trazos a menos de esto van a la misma marca

export class Tiza {
  constructor(scene, casa) {
    this.scene = scene; this.casa = casa;
    this.raiz = new THREE.Group(); scene.add(this.raiz);
    this.marcas = [];             // { plano, n, trazos:[{pts, mesh}], umbral, tUltimo, cerrada }
    this.actual = null;           // trazo en curso
    this.cola = [];               // trazos automáticos (tecla M en el ordenador)
    this.planos = []; this.versionPlanos = -1;
    this.alUmbral = null;         // (umbral, viejo) cuando una marca se lee
    this.alRascar = null;         // (punto, velocidad) mientras pinta
    this.ultimoPunto = new THREE.Vector3(); this.velocidad = 0;
    this.mat = new THREE.MeshStandardMaterial({
      color: 0xeeebe3, roughness: 1, alphaMap: texturaTiza(), transparent: true, depthWrite: false,
      emissive: 0xffffff, emissiveIntensity: 0.012, side: THREE.DoubleSide,
    });
    this.polvo = new Polvo(scene);
  }

  // Planos verticales con su inversa, para pegar la punta a la pared.
  refrescarPlanos() {
    if (this.casa.version === this.versionPlanos) return;
    this.versionPlanos = this.casa.version;
    this.planos = [];
    for (const [clave, t] of this.casa.trozos) {
      const i = t.info;
      if (i.tipo !== 'plano' || i.orientacion !== 'vertical' || !i.poligono) continue;
      const n = new THREE.Vector3().setFromMatrixColumn(i.matriz, 1).normalize();
      this.planos.push({ clave, info: i, inv: i.matriz.clone().invert(), n, malla: t.grupo.userData.sombra });
    }
  }

  // Punto de la pared más cercano a p (o null si la punta no toca ninguna). El trazo se aparta 3 mm
  // hacia el lado desde el que miras, y su normal también mira hacia ti.
  pegar(p, ojo) {
    let mejor = null, dmin = Infinity;
    const l = new THREE.Vector3(), o = new THREE.Vector3();
    for (const pl of this.planos) {
      l.copy(p).applyMatrix4(pl.inv);
      if (l.y > TOL || l.y < -0.1) continue; // apretar contra la pared también vale
      if (Math.abs(l.y) >= dmin || !dentro(l, pl.info.poligono)) continue;
      const lado = ojo ? (o.copy(ojo).applyMatrix4(pl.inv).y >= 0 ? 1 : -1) : 1;
      const q = new THREE.Vector3(l.x, 0.003 * lado, l.z).applyMatrix4(pl.info.matriz);
      mejor = { punto: q, plano: pl, n: pl.n.clone().multiplyScalar(lado) }; dmin = Math.abs(l.y);
    }
    return mejor;
  }

  // Llamar cada fotograma. punta: Vector3 del mundo (o null); pinta: gatillo apretado. Devuelve true si está pintando.
  actualizar(punta, pinta, t, dt, ojo = null) {
    this.refrescarPlanos();
    // trazos automáticos: varios puntos por fotograma, como una mano rápida
    if (this.cola.length) {
      let r = false;
      for (let k = 0; k < 4 && this.cola.length; k++) {
        const sig = this.cola.shift();
        r = sig === 'soltar' ? this.paso(null, false, t, dt / 4, ojo) : this.paso(sig, true, t, dt / 4, ojo);
      }
      this.polvo.actualizar(dt);
      return r;
    }
    const r = this.paso(punta, pinta, t, dt, ojo);
    this.polvo.actualizar(dt);
    return r;
  }

  paso(punta, pinta, t, dt, ojo) {
    let pintando = false;
    if (pinta && punta) {
      const g = this.pegar(punta, ojo);
      if (g) {
        pintando = true;
        if (!this.actual || this.actual.marca.n.dot(g.n) < 0.9 || g.punto.distanceTo(this.actual.pts.at(-1)) > 0.15) this.empezar(g, t);
        const ult = this.actual.pts.at(-1);
        if (g.punto.distanceTo(ult) >= PASO) {
          this.actual.pts.push(g.punto.clone());
          this.rehacerTrazo(this.actual);
          this.polvo.soltar(g.punto, g.n, t);
          this.actual.marca.tUltimo = t;
        }
        this.velocidad = this.ultimoPunto.distanceTo(g.punto) / Math.max(dt, 1e-3);
        this.ultimoPunto.copy(g.punto);
        this.alRascar?.(g.punto, this.velocidad);
      }
    }
    if (!pintando) { this.actual = null; this.velocidad = 0; }
    // leer las marcas que llevan un rato quietas
    for (const m of this.marcas) if (!m.cerrada && t - m.tUltimo > CIERRE && m !== this.actual?.marca) this.leer(m);
    return pintando;
  }

  empezar(g, t) {
    // misma marca: misma pared (normal parecida, misma profundidad) y cerca de algún trazo suyo.
    // No se exige el mismo plano: una ventana escaneada aparte o un dintel no deben partir el marco.
    const _d = new THREE.Vector3();
    let marca = this.marcas.find(m => m.n.dot(g.n) > 0.9
      && Math.abs(_d.subVectors(g.punto, m.trazos[0].pts[0]).dot(m.n)) < 0.08
      && m.trazos.some(tr => tr.pts.some(p => p.distanceTo(g.punto) < JUNTAS)));
    if (!marca) { marca = { plano: g.plano, n: g.n.clone(), trazos: [], umbral: null, tUltimo: t, cerrada: false }; this.marcas.push(marca); }
    marca.cerrada = false; marca.tUltimo = t;
    const tr = { pts: [g.punto.clone()], mesh: new THREE.Mesh(new THREE.BufferGeometry(), this.mat), marca, semilla: Math.random() * 10 };
    tr.mesh.renderOrder = 25; tr.mesh.frustumCulled = false;
    this.raiz.add(tr.mesh);
    marca.trazos.push(tr);
    this.actual = tr;
  }

  // Cinta pegada a la pared, con el ancho que tiembla como el de una tiza gastada.
  rehacerTrazo(tr) {
    const pts = tr.pts, n = tr.marca.n;
    if (pts.length < 2) return;
    const pos = [], uv = [], idx = [];
    let largo = 0;
    const dir = new THREE.Vector3(), lado = new THREE.Vector3();
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      dir.subVectors(b, a).normalize();
      lado.crossVectors(n, dir).normalize();
      if (i > 0) largo += pts[i].distanceTo(pts[i - 1]);
      const w = ANCHO * (0.75 + 0.25 * Math.sin(largo * 31 + tr.semilla) * Math.sin(largo * 7.3));
      const p = pts[i];
      pos.push(p.x + lado.x * w / 2, p.y + lado.y * w / 2, p.z + lado.z * w / 2, p.x - lado.x * w / 2, p.y - lado.y * w / 2, p.z - lado.z * w / 2);
      uv.push(largo / 0.16 + tr.semilla, 0, largo / 0.16 + tr.semilla, 1);
      if (i > 0) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    }
    const g = tr.mesh.geometry;
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const nor = []; for (let i = 0; i < pos.length / 3; i++) nor.push(n.x, n.y, n.z);
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
  }

  // Lee una marca: por su tamaño y su altura es una puerta, una ventana, una cruz o solo un garabato.
  leer(m) {
    m.cerrada = true;
    const n = m.n, x = new THREE.Vector3(n.z, 0, -n.x).normalize();
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity, prof = 0, k = 0;
    for (const tr of m.trazos) for (const p of tr.pts) {
      const u = p.dot(x); u0 = Math.min(u0, u); u1 = Math.max(u1, u);
      v0 = Math.min(v0, p.y); v1 = Math.max(v1, p.y);
      prof += p.dot(n); k++;
    }
    prof /= k;
    const du = u1 - u0, dv = v1 - v0;
    let tipo = null, abajo = v0, alto = dv;
    if (du < 0.45 && dv < 0.45 && k > 6) tipo = 'cruz';
    else if (v0 < 0.45 && dv > 1.3 && du > 0.5) { tipo = 'puerta'; abajo = 0; alto = v1; }
    else if (du > 0.3 && dv > 0.3) tipo = 'ventana';
    const viejo = m.umbral;
    if (!tipo) { m.umbral = null; if (viejo) this.alUmbral?.(null, viejo); return; }
    const c = new THREE.Vector3().addScaledVector(x, (u0 + u1) / 2).addScaledVector(n, prof);
    c.y = abajo + alto / 2;
    m.umbral = new Umbral(tipo, c, x, n.clone(), Math.max(du, 0.2), alto, abajo);
    m.umbral.etiqueta = m.plano.info.etiqueta;
    if (tipo === 'ventana' && m.umbral.etiqueta === 'mirror') m.umbral.espejo = true;
    this.alUmbral?.(m.umbral, viejo);
  }

  umbrales() { return this.marcas.filter(m => m.umbral).map(m => m.umbral); }

  // Encola trazos ya hechos (lista de marcas, cada una lista de trazos de puntos) para dibujarlos como la mano.
  trazarAuto(marcas) {
    for (const trazos of marcas) for (const pts of trazos) {
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[i + 1];
        this.cola.push(a.clone());
        if (b) { const n = Math.ceil(a.distanceTo(b) / PASO); for (let j = 1; j < n; j++) this.cola.push(a.clone().lerp(b, j / n)); }
      }
      this.cola.push('soltar');
    }
  }
}

function dentro(l, pol) {
  let d = false;
  for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) {
    const a = pol[i], b = pol[j];
    if ((a.z > l.z) !== (b.z > l.z) && l.x < ((b.x - a.x) * (l.z - a.z)) / (b.z - a.z) + a.x) d = !d;
  }
  if (d) return true;
  // margen de 4 cm: los planos escaneados se quedan algo cortos en las esquinas
  for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) {
    const a = pol[j], b = pol[i], dx = b.x - a.x, dz = b.z - a.z, L = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((l.x - a.x) * dx + (l.z - a.z) * dz) / L));
    if (Math.hypot(l.x - a.x - dx * t, l.z - a.z - dz * t) < 0.04) return true;
  }
  return false;
}

// Textura de tiza: granulada, con huecos y vetas a lo largo del trazo.
function texturaTiza() {
  const W = 256, Hh = 64, c = document.createElement('canvas');
  c.width = W; c.height = Hh;
  const g = c.getContext('2d'), img = g.createImageData(W, Hh);
  const veta = Array.from({ length: Hh }, () => Math.random());
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
    const borde = Math.min(y, Hh - 1 - y) / (Hh / 2);
    let a = Math.min(1, borde * 2.2) * (0.55 + 0.45 * veta[y]);
    a *= Math.random() < 0.18 + (1 - borde) * 0.5 ? 0.15 : 1;      // grano y bordes rotos
    a *= 0.75 + 0.25 * Math.sin(x * 0.21 + veta[y] * 6);
    const i = (y * W + x) * 4, v = Math.max(0, Math.min(255, a * 255));
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

// Polvo de tiza que cae al suelo.
class Polvo {
  constructor(scene) {
    this.n = 240; this.i = 0;
    this.pos = new Float32Array(this.n * 3).fill(-99);
    this.vel = new Float32Array(this.n * 3);
    this.vida = new Float32Array(this.n);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.puntos = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xdedbd2, size: 0.0035, transparent: true, opacity: 0.7, depthWrite: false }));
    this.puntos.frustumCulled = false; this.puntos.renderOrder = 26;
    scene.add(this.puntos);
  }
  soltar(p, n, t) {
    for (let k = 0; k < 2; k++) {
      const i = this.i = (this.i + 1) % this.n;
      this.pos.set([p.x + n.x * 0.006, p.y, p.z + n.z * 0.006], i * 3);
      this.vel.set([n.x * 0.05 + (Math.random() - 0.5) * 0.03, -0.02 - Math.random() * 0.05, n.z * 0.05 + (Math.random() - 0.5) * 0.03], i * 3);
      this.vida[i] = 1.2 + Math.random();
    }
  }
  actualizar(dt) {
    for (let i = 0; i < this.n; i++) {
      if (this.vida[i] <= 0) continue;
      this.vida[i] -= dt;
      this.vel[i * 3 + 1] -= 0.25 * dt;            // cae despacio: es polvo
      this.vel[i * 3] *= 0.97; this.vel[i * 3 + 2] *= 0.97;
      for (let k = 0; k < 3; k++) this.pos[i * 3 + k] += this.vel[i * 3 + k] * dt;
      if (this.pos[i * 3 + 1] < 0.002) { this.pos[i * 3 + 1] = 0.002; this.vel.fill(0, i * 3, i * 3 + 3); }
      if (this.vida[i] <= 0) this.pos[i * 3 + 1] = -99;
    }
    this.puntos.geometry.attributes.position.needsUpdate = true;
  }
}
