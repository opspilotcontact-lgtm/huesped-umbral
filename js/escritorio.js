// Casa falsa para probar en el ordenador sin gafas: tres habitaciones y un pasillo.
// Imita lo que dan las gafas (planos con su pose y su polígono) y dibuja debajo una «imagen de cámara» plana.
import * as THREE from 'three';
import { geoPlano } from './planos.js';

const H = 2.5, PUERTA = 2.03;

function rect(w, d) { return [{ x: -w / 2, z: -d / 2 }, { x: w / 2, z: -d / 2 }, { x: w / 2, z: d / 2 }, { x: -w / 2, z: d / 2 }]; }

function suelo(cx, cz, w, d, y = 0, etiqueta = 'floor') {
  return { tipo: 'plano', orientacion: 'horizontal', etiqueta, matriz: new THREE.Matrix4().makeTranslation(cx, y, cz), poligono: rect(w, d) };
}

// Pared vertical de (x1,z1) a (x2,z2) entre alturas y0 e y1; su normal mira hacia (nx,nz).
function pared(x1, z1, x2, z2, y0, y1, nx, nz, etiqueta = 'wall') {
  const u = new THREE.Vector3(x2 - x1, 0, z2 - z1), w = u.length(); u.normalize();
  const n = new THREE.Vector3(nx, 0, nz).normalize(), z = new THREE.Vector3().crossVectors(u, n);
  const m = new THREE.Matrix4().makeBasis(u, n, z).setPosition((x1 + x2) / 2, (y0 + y1) / 2, (z1 + z2) / 2);
  return { tipo: 'plano', orientacion: 'vertical', etiqueta, matriz: m, poligono: rect(w, y1 - y0) };
}

// Pared con hueco de puerta de 0,9 m en el centro. Como en las gafas, la pared escaneada es un solo plano
// que tapa también la puerta; el hueco solo existe en la «imagen de cámara» (fondo), hasta que se marca con tiza.
function paredConPuerta(x1, z1, x2, z2, nx, nz) {
  const horizontal = z1 === z2, a = horizontal ? x1 : z1, b = horizontal ? x2 : z2, m = (a + b) / 2;
  const P = (p, q) => (horizontal ? [p, z1, q, z2] : [x1, p, x2, q]);
  const entera = pared(x1, z1, x2, z2, 0, H, nx, nz);
  entera.fondo = [
    pared(...P(a, m - 0.45), 0, H, nx, nz),
    pared(...P(m + 0.45, b), 0, H, nx, nz),
    pared(...P(m - 0.45, m + 0.45), PUERTA, H, nx, nz),
  ];
  return [entera];
}

// Tres habitaciones y un pasillo, como pide el plan:
//   A, el puesto (x -2..2, z -3..1) con mesa y ventana
//   pasillo (x -0.5..0.5, z -6..-3), con puerta al baño en su pared este
//   C, el baño (x 0.5..2.6, z -5.7..-3.3) con lavabo
//   B, la del fax (x -2..2, z -9.5..-6)
export function casaFalsa() {
  const t = [];
  // A · el puesto
  t.push(suelo(0, -1, 4, 4), suelo(0, -1, 4, 4, H, 'ceiling'));
  t.push(pared(-2, 1, 2, 1, 0, H, 0, -1), pared(-2, -3, -2, 1, 0, H, 1, 0), pared(2, -3, 2, 1, 0, H, -1, 0));
  t.push(...paredConPuerta(-2, -3, 2, -3, 0, 1));
  t.push(pared(1.95, -1.2, 1.95, -0.2, 0.9, 1.9, -1, 0, 'window'));
  t.push(suelo(1.2, -1.9, 1.0, 0.6, 0.75, 'table'));
  // pasillo
  t.push(suelo(0, -4.5, 1, 3), suelo(0, -4.5, 1, 3, H, 'ceiling'));
  t.push(pared(-0.5, -6, -0.5, -3, 0, H, 1, 0));
  t.push(...paredConPuerta(0.5, -6, 0.5, -3, -1, 0));
  // C · el baño
  t.push(suelo(1.55, -4.5, 2.1, 2.4), suelo(1.55, -4.5, 2.1, 2.4, H, 'ceiling'));
  t.push(pared(0.5, -3.3, 2.6, -3.3, 0, H, 0, -1), pared(0.5, -5.7, 2.6, -5.7, 0, H, 0, 1), pared(2.6, -5.7, 2.6, -3.3, 0, H, -1, 0));
  t.push(suelo(2.35, -4.0, 0.45, 0.5, 0.85, 'table')); // el lavabo
  t.push(pared(2.58, -4.3, 2.58, -3.7, 1.15, 1.85, -1, 0, 'mirror'));
  // B · la del fax
  t.push(suelo(0, -7.75, 4, 3.5), suelo(0, -7.75, 4, 3.5, H, 'ceiling'));
  t.push(...paredConPuerta(-2, -6, 2, -6, 0, -1));
  t.push(pared(-2, -9.5, 2, -9.5, 0, H, 0, 1), pared(-2, -9.5, -2, -6, 0, H, 1, 0), pared(2, -9.5, 2, -6, 0, H, -1, 0));
  t.push(pared(-1.98, -8.6, -1.98, -7.4, 0, 2.0, 1, 0, 'door'));
  return t;
}

// Las marcas de tiza que haría el jugador en la casa falsa (tecla M): trazos sobre los marcos.
// Cada trazo es una lista de puntos del mundo; se dibujan como si los hiciera la mano.
export function marcasFalsas() {
  const marco = (cx, cz, ux, uz, ancho, alto, abajo = 0, nx = 0, nz = 0) => {
    const p = (a, y) => new THREE.Vector3(cx + ux * a + nx * 0.004, abajo + y, cz + uz * a + nz * 0.004);
    const pts = [];
    for (let y = 0.05; y <= alto; y += 0.08) pts.push(p(-ancho / 2, y));
    for (let a = -ancho / 2; a <= ancho / 2; a += 0.08) pts.push(p(a, alto));
    for (let y = alto; y >= 0.05; y -= 0.08) pts.push(p(ancho / 2, y));
    return pts;
  };
  const cruz = (cx, cy, cz, ux, uz, nx, nz) => {
    const q = (a, b) => new THREE.Vector3(cx + ux * a + nx * 0.004, cy + b, cz + uz * a + nz * 0.004);
    const a1 = [], a2 = [];
    for (let k = -0.09; k <= 0.09; k += 0.03) { a1.push(q(k, k)); a2.push(q(k, -k)); }
    return [a1, a2];
  };
  return [
    [marco(0, -3, 1, 0, 0.98, 2.08, 0, 0, 1)],                 // puerta del puesto al pasillo
    [marco(0, -6, 1, 0, 0.98, 2.08, 0, 0, 1)],                 // puerta del pasillo a la del fax
    [marco(0.5, -4.5, 0, 1, 0.98, 2.08, 0, -1, 0)],            // puerta del pasillo al baño
    [marco(1.95, -0.7, 0, 1, 1.08, 1.06, 0.87, -1, 0)],        // ventana del puesto
    cruz(2.6, 1.05, -4.0, 0, 1, -1, 0),                         // cruz junto al grifo
  ];
}

// «Imagen de cámara» simulada: la casa con la luz encendida, debajo del velo.
export function fondoSimulado(trozos) {
  const g = new THREE.Group();
  const col = { floor: 0x4e4032, ceiling: 0x8d8a84, wall: 0x7d776c, table: 0x5b3f2a, window: 0x2b3440, door: 0x6a4b33, mirror: 0x9aa4ab };
  for (const t of trozos.flatMap(t => t.fondo || [t])) {
    const geo = geoPlano(t.poligono);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col[t.etiqueta] ?? 0x777777, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
    m.matrixAutoUpdate = false; m.matrix.copy(t.matriz);
    g.add(m);
  }
  g.userData.noEnFoto = true;
  return g;
}

// Mirar con el ratón y andar con WASD.
export class Controles {
  constructor(cam, dom) {
    this.cam = cam; this.yaw = 0; this.pitch = 0; this.teclas = new Set();
    cam.position.set(0, 1.6, 0);
    dom.addEventListener('mousemove', e => {
      if (document.pointerLockElement !== dom) return;
      this.yaw -= e.movementX * 0.0022; this.pitch = Math.max(-1.4, Math.min(1.4, this.pitch - e.movementY * 0.0022));
    });
    addEventListener('keydown', e => this.teclas.add(e.code));
    addEventListener('keyup', e => this.teclas.delete(e.code));
  }
  actualizar(dt) {
    this.cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    const v = 1.4 * dt, f = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), r = new THREE.Vector3(-f.z, 0, f.x);
    if (this.teclas.has('KeyW')) this.cam.position.addScaledVector(f, v);
    if (this.teclas.has('KeyS')) this.cam.position.addScaledVector(f, -v);
    if (this.teclas.has('KeyD')) this.cam.position.addScaledVector(r, v);
    if (this.teclas.has('KeyA')) this.cam.position.addScaledVector(r, -v);
  }
}
