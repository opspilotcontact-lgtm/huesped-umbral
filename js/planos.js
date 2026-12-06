// Geometría escaneada de la casa: planos (paredes, suelo, mesa) y mallas (muebles).
// Cada trozo se dibuja tres veces con la misma geometría: recibe sombras de lo virtual,
// lleva encima el velo de oscuridad y, para las fotos, un material gris iluminable.
import * as THREE from 'three';
import { materialVelo } from './velo.js';
import { UH, GLSL_HUECOS } from './puertas.js';

const matSombra = new THREE.ShadowMaterial({ opacity: 0.62, depthWrite: false, side: THREE.DoubleSide });
export const matFoto = new THREE.MeshStandardMaterial({ color: 0x9c958a, roughness: 0.92, side: THREE.DoubleSide });
const matVelo = materialVelo(false);

// Añade a un material estándar el hueco de las puertas marcadas (no se dibuja dentro del hueco).
function conHuecos(mat) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, UH);
    sh.vertexShader = sh.vertexShader
      .replace('void main() {', `varying vec3 vPMundo;
void main() {`)
      .replace('#include <project_vertex>', `#include <project_vertex>
vPMundo = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `varying vec3 vPMundo;
${GLSL_HUECOS}
void main() {
if (enHueco(vPMundo)) discard;`);
  };
  return mat;
}
conHuecos(matFoto);

// Oclusor: solo escribe profundidad. Lo virtual que queda detrás de una pared real no se ve;
// por el hueco de una puerta marcada, sí. Se empuja un poco hacia atrás para no comerse lo pegado a la pared.
const matOcluye = new THREE.ShaderMaterial({
  vertexShader: 'varying vec3 vPMundo; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vPMundo = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `${GLSL_HUECOS}
varying vec3 vPMundo; void main(){ if (enHueco(vPMundo)) discard; gl_FragColor = vec4(0.0); }`,
  uniforms: { ...UH },
  colorWrite: false, depthWrite: true, side: THREE.DoubleSide,
  polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2,
});

export class Casa {
  constructor(scene, { ocluir = false } = {}) {
    this.ocluir = ocluir;
    this.version = 0; // sube cada vez que cambia la geometría (el mapa se rehace)
    this.raiz = new THREE.Group();
    scene.add(this.raiz);
    this.trozos = new Map(); // clave (XRPlane, XRMesh o id falso) → { grupo, info, cambio }
  }

  // info: { tipo:'plano'|'malla', orientacion, etiqueta, matriz:Matrix4, poligono:[{x,z}] | vertices, indices }
  actualizar(clave, info, cambio) {
    let t = this.trozos.get(clave);
    if (t && t.cambio === cambio) { t.grupo.matrix.copy(info.matriz); t.info = info; return; }
    if (t) { this.raiz.remove(t.grupo); t.geo.dispose(); }
    this.version++;
    const geo = info.tipo === 'plano' ? geoPlano(info.poligono) : geoMalla(info.vertices, info.indices);
    if (!geo) return;
    const grupo = new THREE.Group();
    grupo.matrixAutoUpdate = false;
    grupo.matrix.copy(info.matriz);
    const sombra = new THREE.Mesh(geo, matSombra);
    sombra.receiveShadow = true; sombra.renderOrder = 10;
    const velo = new THREE.Mesh(geo, matVelo);
    velo.renderOrder = 20;
    const foto = new THREE.Mesh(geo, matFoto);
    foto.visible = false; foto.receiveShadow = true; foto.castShadow = info.tipo === 'malla';
    grupo.add(sombra, velo, foto);
    let ocluye = null;
    if (this.ocluir) { ocluye = new THREE.Mesh(geo, matOcluye); ocluye.renderOrder = -10; grupo.add(ocluye); }
    grupo.userData = { sombra, velo, foto, ocluye };
    this.raiz.add(grupo);
    this.trozos.set(clave, { grupo, geo, info, cambio });
  }

  quitarAusentes(vivas) {
    for (const [clave, t] of this.trozos) if (!vivas.has(clave)) { this.raiz.remove(t.grupo); t.geo.dispose(); this.trozos.delete(clave); this.version++; }
  }

  // Para la foto: los trozos se vuelven superficies grises que reciben el flash.
  modoFoto(on) {
    for (const t of this.trozos.values()) {
      const { sombra, velo, foto, ocluye } = t.grupo.userData;
      sombra.visible = !on; velo.visible = !on; foto.visible = on;
      if (ocluye) ocluye.visible = !on;
    }
  }

  // La mesa: plano horizontal entre 0,45 y 1,2 m, el más cercano al punto dado.
  buscarMesa(cerca) {
    let mejor = null, dmin = Infinity;
    const p = new THREE.Vector3();
    for (const t of this.trozos.values()) {
      const i = t.info;
      if (i.tipo !== 'plano' || i.orientacion !== 'horizontal') continue;
      p.setFromMatrixPosition(i.matriz);
      if (p.y < 0.45 || p.y > 1.2 || area(i.poligono) < 0.08) continue;
      const d = p.distanceTo(cerca);
      if (d < dmin) { dmin = d; mejor = { pos: p.clone(), info: i }; }
    }
    return mejor;
  }

  resumen() {
    const r = { planos: 0, mallas: 0, etiquetas: {}, lejos: 0 };
    const p = new THREE.Vector3();
    for (const t of this.trozos.values()) {
      t.info.tipo === 'plano' ? r.planos++ : r.mallas++;
      const e = t.info.etiqueta || 'sin etiqueta';
      r.etiquetas[e] = (r.etiquetas[e] || 0) + 1;
      p.setFromMatrixPosition(t.info.matriz);
      if (Math.hypot(p.x, p.z) > 4) r.lejos++;
    }
    return r;
  }
}

export function geoPlano(pol) {
  if (!pol || pol.length < 3) return null;
  const pts = pol.map(q => new THREE.Vector2(q.x, q.z));
  const tris = THREE.ShapeUtils.triangulateShape(pts, []);
  if (!tris.length) return null;
  const pos = new Float32Array(pol.length * 3), nor = new Float32Array(pol.length * 3);
  pol.forEach((q, i) => { pos[i * 3] = q.x; pos[i * 3 + 2] = q.z; nor[i * 3 + 1] = 1; });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  // que cada triángulo mire hacia +Y, como su normal (si no, la luz los deja negros)
  const idx = [];
  for (const [a, b, c] of tris) {
    const ny = (pol[c].x - pol[a].x) * (pol[b].z - pol[a].z) - (pol[b].x - pol[a].x) * (pol[c].z - pol[a].z);
    ny >= 0 ? idx.push(a, b, c) : idx.push(a, c, b);
  }
  g.setIndex(idx);
  return g;
}

function geoMalla(v, idx) {
  if (!v || !idx || !idx.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
  g.computeVertexNormals();
  return g;
}

function area(pol) {
  let a = 0;
  for (let i = 0; i < pol.length; i++) { const p = pol[i], q = pol[(i + 1) % pol.length]; a += p.x * q.z - q.x * p.z; }
  return Math.abs(a) / 2;
}

// Lee planos y mallas del fotograma XR y los vuelca en la casa.
const _m = new THREE.Matrix4();
export function leerXR(frame, ref, casa) {
  const vivas = new Set();
  if (frame.detectedPlanes) for (const pl of frame.detectedPlanes) {
    const pose = frame.getPose(pl.planeSpace, ref);
    if (!pose) continue;
    vivas.add(pl);
    casa.actualizar(pl, {
      tipo: 'plano', orientacion: pl.orientation, etiqueta: pl.semanticLabel,
      matriz: _m.fromArray(pose.transform.matrix).clone(), poligono: pl.polygon,
    }, pl.lastChangedTime);
  }
  if (frame.detectedMeshes) for (const ms of frame.detectedMeshes) {
    const pose = frame.getPose(ms.meshSpace, ref);
    if (!pose) continue;
    vivas.add(ms);
    casa.actualizar(ms, {
      tipo: 'malla', etiqueta: ms.semanticLabel,
      matriz: _m.fromArray(pose.transform.matrix).clone(), vertices: ms.vertices, indices: ms.indices,
    }, ms.lastChangedTime);
  }
  casa.quitarAusentes(vivas);
}
