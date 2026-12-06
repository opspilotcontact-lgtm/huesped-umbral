// El cuerpo del Largo (F3): el esculpido v3 del hub, horneado a unos 32.000 triángulos (herramientas/hornear_largo.mjs),
// con su esqueleto de 58 huesos. Aquí se carga, se viste y se posa.
//
// Las siete animaciones del plan son posturas que se mezclan cada fotograma, no clips grabados: así las manos
// pueden agarrarse al marco REAL de tu puerta, mida lo que mida, y la cabeza encorvarse bajo tu dintel.
//   1 asomar los dedos   2 asomar la cara   3 retirarse despacio   4 empujar el marco
//   5 quedarse quieto mirando   6 ladear la cabeza   7 caminar encorvado
// (y una octava de reposo: dormido de pie en el umbral, que solo ve la película).
//
// Marco de referencia del umbral (el «marco»): x a lo largo de la pared, y arriba, z hacia el jugador.
// La pared está en z = 0 y el Largo, detrás (z < 0); la jamba por la que se asoma está en x = lado · ancho/2.
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const PIE_H = 0.091, MUSLO = 0.55, ESPINILLA = 0.56; // del hub
const GROSOR_PARED = 0.12;

export async function cargarCuerpo(base = 'assets/largo') {
  const [man, bin] = await Promise.all([
    fetch(base + '.json').then(r => { if (!r.ok) throw new Error('No se pudo cargar ' + base + '.json'); return r.json(); }),
    fetch(base + '.bin').then(r => { if (!r.ok) throw new Error('No se pudo cargar ' + base + '.bin'); return r.arrayBuffer(); }),
  ]);
  return new Cuerpo(man, bin);
}

// Negro mate que se traga la luz y un filo frío en el contorno. Con la linterna a menos de un metro, piel gris
// de sótano arrugada (uPalidez). La piel lleva microrrelieve en el sombreado: con 32.000 triángulos no cabe en la malla.
export function materialPiel(uPalidez) {
  const m = new THREE.MeshStandardMaterial({ color: 0x0c0b0a, roughness: 0.9, metalness: 0 });
  m.onBeforeCompile = sh => {
    sh.uniforms.uPalidez = uPalidez;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObjPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjPos = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uPalidez; varying vec3 vObjPos;
        float hashP(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }
        float ruidoP(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(mix(hashP(i), hashP(i+vec3(1,0,0)), f.x), mix(hashP(i+vec3(0,1,0)), hashP(i+vec3(1,1,0)), f.x), f.y),
                     mix(mix(hashP(i+vec3(0,0,1)), hashP(i+vec3(1,0,1)), f.x), mix(hashP(i+vec3(0,1,1)), hashP(i+vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float poro = ruidoP(vObjPos * 260.0), arruga = ruidoP(vObjPos * vec3(30.0, 120.0, 30.0));
        diffuseColor.rgb *= 0.85 + 0.3 * poro;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.31, 0.28) * (0.7 + 0.3 * arruga) * (0.85 + 0.2 * poro), uPalidez);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor - 0.35 * smoothstep(0.55, 0.9, ruidoP(vObjPos * 45.0)), 0.3, 1.0); // brillo irregular, sudor`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float fres = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 3.0);
        totalEmissiveRadiance += vec3(0.30, 0.38, 0.52) * fres * 0.05;`);
  };
  return m;
}

export class Cuerpo {
  constructor(man, bin) {
    this.man = man;
    this.uPalidez = { value: 0 };
    this.mat = {
      piel: materialPiel(this.uPalidez),
      diente: new THREE.MeshStandardMaterial({ color: 0x8f8670, roughness: 0.45 }),
      una: new THREE.MeshStandardMaterial({ color: 0x23201c, roughness: 0.4 }),
      ojo: new THREE.MeshStandardMaterial({ color: 0x15140f, emissive: 0x9a907a, emissiveIntensity: 0, roughness: 0.25 }),
      pupila: new THREE.MeshBasicMaterial({ color: 0x000000 }),
    };
    // el esqueleto, en la postura de reposo con la que se horneó
    this.huesos = man.huesos.map(h => { const b = new THREE.Bone(); b.name = h.n; b.position.fromArray(h.pos); b.rotation.fromArray(h.rot); return b; });
    man.huesos.forEach((h, i) => { if (h.p >= 0) this.huesos[h.p].add(this.huesos[i]); });
    this.h = Object.fromEntries(this.huesos.map(b => [b.name, b]));
    this.reposo = this.huesos.map(b => b.quaternion.clone());
    this.modelo = new THREE.Group();        // en unidades del hub (2,33 m)
    this.modelo.add(this.huesos[0]);
    this.modelo.updateMatrixWorld(true);
    const esq = new THREE.Skeleton(this.huesos);
    this.mallas = man.partes.map(p => {
      const g = new THREE.BufferGeometry();
      const f32 = ([o, n]) => new Float32Array(bin, o, n);
      g.setAttribute('position', new THREE.BufferAttribute(f32(p.pos), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(f32(p.nor), 3));
      g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(bin, p.si[0], p.si[1]), 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(f32(p.sw), 4));
      g.setIndex(new THREE.BufferAttribute(p.idx32 ? new Uint32Array(bin, p.idx[0], p.idx[1]) : new Uint16Array(bin, p.idx[0], p.idx[1]), 1));
      const m = new THREE.SkinnedMesh(g, this.mat[p.material]);
      m.castShadow = p.material === 'piel'; m.frustumCulled = false; m.name = p.nombre;
      this.modelo.add(m); m.bind(esq);
      return m;
    });
    // los ojos: esfera húmeda con pupila de cabra, pegados a la cabeza
    this.ojos = man.ojos.map(({ c, s, r }) => {
      const e = new THREE.Group();
      e.position.fromArray(c);
      const bola = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), this.mat.ojo);
      const pu = new THREE.Mesh(new THREE.SphereGeometry(r * 0.24, 10, 8), this.mat.pupila);
      pu.position.z = r * 0.92; pu.scale.set(1.7, 0.45, 0.45);
      e.add(bola, pu);
      e.lookAt(c[0] + s * 0.15, c[1], c[2] + 1);
      this.h.cabeza.attach(e);
      return e;
    });
    this.raiz = new THREE.Group();         // en metros: mide 2,4 m de pie
    this.escala = man.altura / man.alturaNatural;
    this.modelo.scale.setScalar(this.escala);
    this.raiz.add(this.modelo);
    this.triangulos = man.triangulos;
    this._q = new THREE.Quaternion(); this._q2 = new THREE.Quaternion(); this._v = V(); this._v2 = V();
  }

  // ---------- posturas al estilo del hub ----------
  // p: { sp, ch, nk, hd:[x,y,z], I:{sx,sy,sz,el,cu}, D:{…}, pierna:{hx,hz,kn}, pierna2? }
  posar(p) {
    const h = this.h;
    this.huesos.forEach((b, i) => b.quaternion.copy(this.reposo[i]));
    const lg = p.pierna, lg2 = p.pierna2 || lg;
    const alto = (l) => MUSLO * Math.cos(l.hx) + ESPINILLA * Math.cos(l.hx + l.kn) + PIE_H;
    h.cadera.position.y = Math.max(alto(lg), alto(lg2));
    h.cadera.rotation.set(p.cad?.[0] || 0, p.cad?.[1] || 0, p.cad?.[2] || 0);
    h.espalda.rotation.set(p.sp, p.spY || 0, p.spZ || 0);
    h.pecho.rotation.set(p.ch, p.chY || 0, p.chZ || 0);
    h.cuello.rotation.set(p.nk, 0, p.nkZ || 0);
    h.cabeza.rotation.set(p.hd[0], p.hd[1], p.hd[2]);
    for (const s of [1, -1]) {
      const L = s > 0 ? 'I' : 'D', A = s > 0 ? p.I : p.D;
      h['hombro' + L].rotation.set(A.sx, (A.sy || 0) * s, s * A.sz);
      h['codo' + L].rotation.set(A.el, 0, 0);
      h['muneca' + L].rotation.set(A.wx || 0, 0, s * (A.wz || 0));
      this.cerrarMano(s, A.cu);
      const l = s > 0 ? lg : lg2;
      h['muslo' + L].rotation.set(l.hx, 0, s * l.hz);
      h['rodilla' + L].rotation.set(l.kn, 0, 0);
      h['tobillo' + L].rotation.set(-(l.hx + l.kn), 0, -s * l.hz);
    }
    this.modelo.updateMatrixWorld(true);
  }

  // cu: cuánto se cierran los dedos (0 abiertos, 1.4 puño); por falange si es un array
  cerrarMano(s, cu) {
    const L = s > 0 ? 'I' : 'D', c = Array.isArray(cu) ? cu : [cu * 0.6, cu * 0.8, cu * 0.5];
    for (let i = 0; i < 4; i++) {
      const sp = -([0.026, 0.009, -0.008, -0.024][i] / 0.026) * 0.07;
      this.h[`dedo${i}a${L}`].rotation.set(sp, 0, -s * c[0]);
      this.h[`dedo${i}b${L}`].rotation.set(0, 0, -s * c[1]);
      this.h[`dedo${i}c${L}`].rotation.set(0, 0, -s * c[2]);
    }
    const k = (c[0] + c[1] + c[2]) / 1.9;
    this.h['pulgara' + L].rotation.set(-0.55, 0, -s * (0.3 + k * 0.3));
    this.h['pulgarb' + L].rotation.z = -s * k * 0.4;
    this.h['pulgarc' + L].rotation.z = -s * k * 0.3;
  }

  // ---------- cinemática inversa ----------
  // Gira el hueso para que el punto «local» de su hijo (en sus coordenadas) vaya hacia «objetivo» (mundo).
  apuntar(b, local, objetivo, k = 1) {
    b.updateWorldMatrix(true, false);
    const o = b.getWorldPosition(this._v), cur = b.localToWorld(this._v2.copy(local)).sub(o).normalize();
    const des = objetivo.clone().sub(o).normalize();
    const dq = this._q.setFromUnitVectors(cur, des);
    if (k < 1) dq.slerp(new THREE.Quaternion(), 1 - k);
    const qw = b.getWorldQuaternion(this._q2).premultiply(dq);
    const qp = b.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
    b.quaternion.copy(qp.multiply(qw));
    b.updateMatrixWorld(true);
  }

  // Lleva la muñeca de un lado a «objetivo» (mundo) con el codo hacia «polo», y deja la mano con la orientación «qMano» (mundo).
  brazoA(s, objetivo, polo, qMano) {
    const L = s > 0 ? 'I' : 'D', sh = this.h['hombro' + L], el = this.h['codo' + L], wr = this.h['muneca' + L];
    sh.updateWorldMatrix(true, true);
    const S = sh.getWorldPosition(V()), E0 = el.getWorldPosition(V()), W0 = wr.getWorldPosition(V());
    const a = S.distanceTo(E0), b = E0.distanceTo(W0);
    const d0 = objetivo.clone().sub(S), d = THREE.MathUtils.clamp(d0.length(), Math.abs(a - b) + 1e-3, a + b - 1e-3);
    const n = d0.normalize();
    const x = (a * a + d * d - b * b) / (2 * d), hh = Math.sqrt(Math.max(0, a * a - x * x));
    const pp = polo.clone().addScaledVector(n, -polo.dot(n)).normalize();
    const E = S.clone().addScaledVector(n, x).addScaledVector(pp, hh);
    this.apuntar(sh, el.position, E);
    this.apuntar(el, wr.position, S.clone().addScaledVector(n, d));
    if (qMano) {
      const qp = el.getWorldQuaternion(new THREE.Quaternion()).invert();
      wr.quaternion.copy(qp.multiply(qMano));
      wr.updateMatrixWorld(true);
    }
    return d0.length() <= a + b; // ¿llega?
  }

  // Gira la cabeza (y un poco el cuello) para mirar a un punto, con un ladeo extra en radianes.
  mirarA(objetivo, k, ladeo = 0) {
    const cab = this.h.cabeza, cue = this.h.cuello;
    if (k > 0) {
      this.apuntar(cue, V(0, 0, 1), objetivo, k * 0.35);
      this.apuntar(cab, V(0, 0, 1), objetivo, k * 0.85);
    }
    if (ladeo) { cab.rotateZ(ladeo); cab.updateMatrixWorld(true); }
  }

  punto(nombre, local = V()) { return this.h[nombre].localToWorld(local.clone()); }
}

// ---------- las posturas base ----------
// Del hub: «De pie», «Acecho», «Asomado en la puerta», «En la ventana», más las del juego.
export const POSTURAS = {
  pie: { sp: 0.06, ch: 0.04, nk: 0.08, hd: [-0.08, 0, 0.08], I: { sx: -0.06, sz: 0.13, el: -0.16, cu: 0.35 }, D: { sx: -0.04, sz: 0.15, el: -0.22, cu: 0.42 }, pierna: { hx: -0.02, hz: 0.045, kn: 0.05 } },
  // 8 · dormido de pie: la cabeza colgando bajo el dintel, los brazos hasta las rodillas
  dormido: { sp: 0.42, ch: 0.3, nk: 0.35, hd: [0.55, 0, 0.12], I: { sx: 0.12, sz: 0.06, el: -0.1, cu: 0.5 }, D: { sx: 0.1, sz: 0.07, el: -0.12, cu: 0.6 }, pierna: { hx: -0.25, hz: 0.06, kn: 0.5 } },
  // 7 · caminar encorvado (se le suma el ciclo de pasos)
  caminar: { sp: 0.55, ch: 0.32, nk: -0.35, hd: [-0.25, 0, 0], I: { sx: -0.35, sz: 0.2, el: -0.45, cu: 0.6 }, D: { sx: -0.35, sz: 0.2, el: -0.45, cu: 0.6 }, pierna: { hx: -0.45, hz: 0.1, kn: 0.8 } },
  // 1-2 · asomado en la puerta (del hub): de lado tras la jamba, el tronco doblado hacia el hueco
  asomo: { sp: 0.22, ch: 0.12, nk: 0.15, hd: [0.05, -0.35, 0.45], I: { sx: 0.05, sz: 0.05, el: -0.1, cu: 0.3 }, D: { sx: -2.2, sz: 0.15, el: -1.1, cu: 1.1 }, pierna: { hx: 0, hz: 0.06, kn: 0.04 } },
  // 4 · empujar el marco: las dos manos en las jambas, el pecho echado hacia delante
  empujar: { sp: 0.35, ch: 0.25, nk: -0.2, hd: [-0.3, 0, 0], I: { sx: -1.5, sz: 0.5, el: -0.7, cu: 0.5 }, D: { sx: -1.5, sz: 0.5, el: -0.7, cu: 0.5 }, pierna: { hx: -0.35, hz: 0.12, kn: 0.5 } },
  // ventana (del hub): agachado al otro lado, las manos en el alféizar
  ventana: { sp: 0.5, ch: 0.25, nk: 0.1, hd: [-0.3, 0, -0.35], I: { sx: -0.95, sz: 0.42, el: -1.25, cu: 0.9 }, D: { sx: -1, sz: 0.38, el: -1.2, cu: 0.95 }, pierna: { hx: -0.9, hz: 0.1, kn: 1.6 } },
};

// Mezcla dos posturas (numérico, campo a campo).
export function mezclar(a, b, t) {
  t = THREE.MathUtils.clamp(t, 0, 1); // siempre una copia: las posturas base no se tocan
  const l = (x, y) => (x ?? 0) + ((y ?? 0) - (x ?? 0)) * t;
  const brazo = (A, B) => ({ sx: l(A.sx, B.sx), sy: l(A.sy, B.sy), sz: l(A.sz, B.sz), el: l(A.el, B.el), wx: l(A.wx, B.wx), wz: l(A.wz, B.wz), cu: l(A.cu, B.cu) });
  const pierna = (A, B) => ({ hx: l(A.hx, B.hx), hz: l(A.hz, B.hz), kn: l(A.kn, B.kn) });
  return {
    sp: l(a.sp, b.sp), spY: l(a.spY, b.spY), spZ: l(a.spZ, b.spZ), ch: l(a.ch, b.ch), chY: l(a.chY, b.chY), chZ: l(a.chZ, b.chZ),
    nk: l(a.nk, b.nk), nkZ: l(a.nkZ, b.nkZ), hd: [0, 1, 2].map(i => l(a.hd[i], b.hd[i])),
    I: brazo(a.I, b.I), D: brazo(a.D, b.D), pierna: pierna(a.pierna, b.pierna), pierna2: pierna(a.pierna2 || a.pierna, b.pierna2 || b.pierna),
  };
}

// ---------- el que pone las siete animaciones sobre un umbral real ----------
// Recibe cada fotograma lo que quiere la IA (cuánto asoma, si le miran, si empuja…) y deja el cuerpo posado.
export class Titiritero {
  constructor(cuerpo, marco) {
    this.c = cuerpo; this.marco = marco;
    marco.add(cuerpo.raiz);
    this.tipo = 'puerta'; this.hw = 0.45; this.arriba = 2.03; this.abajo = 0; this.lado = 1;
    this.fase = 0; // ciclo de pasos
    this.respira = 0;
  }

  ajustar(tipo, hw, arriba, abajo, lado) { this.tipo = tipo; this.hw = hw; this.arriba = arriba; this.abajo = abajo; this.lado = lado; }

  // Puntos de referencia en el marco (para la IA: a dónde se mira, de dónde sale el sonido)
  puntoMano() { return this.tipo === 'puerta' ? V(this.lado * (this.hw - 0.02), this.yMano(), 0) : V(this.lado * 0.2, this.abajo + 0.02, 0); }
  yMano() { return Math.min(this.arriba - 0.42, 1.62); }
  puntoCabeza() { return this.marco.worldToLocal(this.c.punto('cabeza', V(0, 0.1, 0.05))); }

  // ---- 1·2·3·5·6: asomarse por una puerta, con todo lo que pasa mientras está ahí ----
  // v: { dedos, cara, cuerpo } entre 0 y 1 (3 · retirarse despacio = bajar estos valores poco a poco)
  // o: { t, mirado (s), ladeo (-1..1), ojo (mundo) }
  asomo(v, o) {
    const s = this.lado, hw = this.hw, c = this.c, raiz = c.raiz;
    this.respira += 0.016;
    const quieto = o.mirado > 0 ? 1 : 0; // 5 · quieto mirando: al sentirse mirado, ni respira
    const resp = Math.sin(o.t * 1.6) * (1 - quieto) * 0.02;
    if (this.tipo !== 'puerta') return this.asomoVentana(v, o, resp, quieto);

    // el cuerpo: de pie tras la jamba, de lado al hueco; cuanto más asoma, más se dobla hacia él
    // poco giro del cuerpo entero y mucha curva de espalda, cuello y cabeza: se asoma, no se cae
    const ca = Math.min(1, v.cara * 1.4), inclin = 0.04 + 0.15 * ca + 0.05 * v.cuerpo;
    const p = mezclar(POSTURAS.pie, POSTURAS.asomo, Math.min(1, 0.4 + v.cara * 0.6));
    p.sp += resp; p.ch += resp * 0.5;
    // la postura del hub es para la jamba derecha: en la izquierda, la cabeza se ladea al revés. Los brazos cuelgan
    // y el del hueco lo pone la cinemática inversa.
    p.hd = [p.hd[0], p.hd[1] * s, p.hd[2] * s];
    p.spZ = s * 0.14 * ca; p.chZ = s * (0.2 * ca + 0.08 * v.cuerpo); p.nkZ = s * 0.22 * ca;
    p.I = { ...POSTURAS.pie.I, cu: 0.6 }; p.D = { ...POSTURAS.pie.D, cu: 0.6 };
    // encorvarse bajo tu dintel: rodillas y espalda según la altura real de la puerta
    const sobra = THREE.MathUtils.clamp((2.25 - this.arriba) / 0.5, 0, 1);
    p.pierna = { ...p.pierna, hx: p.pierna.hx - 0.25 * sobra, kn: p.pierna.kn + 0.5 * sobra };
    p.pierna2 = p.pierna;
    p.sp += 0.2 * sobra;
    c.posar(p);
    raiz.position.set(s * (hw + 0.4 - 0.22 * v.cuerpo), 0, -GROSOR_PARED - 0.22 + 0.04 * v.cuerpo);
    raiz.rotation.set(0, -s * (0.25 + 0.15 * v.cuerpo), s * inclin);
    raiz.updateMatrixWorld(true);
    // que la cabeza no atraviese el dintel
    for (let k = 0; k < 2; k++) {
      const y = this.marco.worldToLocal(c.punto('cabeza', V(0, 0.27, 0))).y;
      if (y > this.arriba - 0.04) { raiz.position.y -= y - (this.arriba - 0.04); raiz.updateMatrixWorld(true); }
    }
    raiz.position.y = Math.max(raiz.position.y, -0.35); // de más se hundiría en el suelo: mejor que asome por encima
    raiz.updateMatrixWorld(true);

    // 1 · los dedos: la mano del lado del hueco sale de detrás de la jamba y se dobla sobre tu lado de la pared
    const e = v.dedos, mano = s > 0 ? -1 : 1; // la mano más cercana al hueco
    const yM = this.yMano() + Math.sin(o.t * 0.9) * 0.004 * (1 - quieto);
    const escondida = V(s * (hw + 0.22), yM - 0.1, -GROSOR_PARED - 0.18), agarre = V(s * (hw - 0.035), yM, -0.165);
    const obj = escondida.lerp(agarre, THREE.MathUtils.smoothstep(e, 0, 0.75));
    const W = m => this.marco.localToWorld(m);
    // mano: dedos hacia ti (+z), palma contra el canto de la jamba, pulgar hacia arriba
    const base = new THREE.Matrix4().makeBasis(V(1, 0, 0), V(0, 0, -1), V(0, 1, 0));
    const qMano = new THREE.Quaternion().setFromRotationMatrix(base).premultiply(this.marco.getWorldQuaternion(new THREE.Quaternion()));
    c.brazoA(mano, W(obj.clone()), W(V(s * 0.6, -1, -0.8)).sub(W(V())), qMano);
    // el agarre: al principio rectos; al final, doblados sobre el canto (y tamborilean si nadie mira)
    const tambor = o.mirado > 0 ? 0 : Math.max(0, Math.sin(o.t * 2.2)) * 0.25;
    const k1 = THREE.MathUtils.smoothstep(e, 0.45, 1);
    c.cerrarMano(mano, [0.05 + 0.15 * k1, 0.2 + 0.75 * k1 - tambor * 0.5, 0.15 + 0.6 * k1 - tambor]);

    // la otra mano, colgando o apoyada en la pared de su lado
    // 2 · la cara mira hacia ti; 6 · y ladea la cabeza si le aguantas la mirada menos de 2 s
    const mirar = THREE.MathUtils.smoothstep(v.cara, 0.25, 0.8);
    const ladeo = s * (0.22 + 0.25 * v.cara) * (o.ladeo ?? 0);
    if (o.ojo) c.mirarA(o.ojo, mirar, ladeo);
    return true;
  }

  asomoVentana(v, o, resp) {
    // sube desde debajo del alféizar: primero las manos en el alféizar, luego la coronilla, los ojos y la cara
    const c = this.c, raiz = c.raiz;
    const p = mezclar(POSTURAS.ventana, POSTURAS.pie, 0);
    p.sp += resp;
    c.posar(p);
    const cabeza0 = this.marco.worldToLocal(c.punto('cabeza', V(0, 0.1, 0))).y - raiz.position.y;
    const yObj = this.abajo - 0.32 + 0.55 * Math.min(1, v.cara + v.cuerpo * 0.3);
    raiz.position.set(0, yObj - cabeza0, -GROSOR_PARED - 0.4 + 0.1 * v.cuerpo);
    raiz.rotation.set(0, 0, 0);
    raiz.updateMatrixWorld(true);
    const qMano = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(1, 0, 0), V(0, 0, -1), V(0, 1, 0)))
      .premultiply(this.marco.getWorldQuaternion(new THREE.Quaternion()));
    const W = m => this.marco.localToWorld(m);
    for (const s of [1, -1]) {
      const sube = THREE.MathUtils.smoothstep(v.dedos, 0, 0.8);
      const obj = V(s * 0.24, this.abajo - 0.25 + 0.27 * sube, -0.17);
      c.brazoA(s, W(obj), W(V(s * 0.5, -1, -0.5)).sub(W(V())), qMano);
      c.cerrarMano(s, [0.1, 0.9 * sube, 0.6 * sube]);
    }
    if (o.ojo) c.mirarA(o.ojo, THREE.MathUtils.smoothstep(v.cara, 0.2, 0.7), (o.ladeo ?? 0) * 0.35);
    return true;
  }

  // ---- 4 · empujar el marco: un umbral sellado con sal, las dos manos en las jambas ----
  // f: fuerza 0..1 del empujón (la IA la pulsa); pegado: cuánto se ha acercado
  empujar(f, o) {
    const c = this.c, raiz = c.raiz, hw = this.hw;
    const p = mezclar(POSTURAS.pie, POSTURAS.empujar, 0.6 + 0.4 * f);
    const sobra = THREE.MathUtils.clamp((2.25 - this.arriba) / 0.5, 0, 1);
    p.pierna = { ...p.pierna, kn: p.pierna.kn + 0.4 * sobra }; p.pierna2 = p.pierna;
    c.posar(p);
    raiz.position.set(0, 0, -0.62 + 0.1 * f);
    raiz.rotation.set(0, 0, 0);
    raiz.updateMatrixWorld(true);
    const y = this.marco.worldToLocal(c.punto('cabeza', V(0, 0.27, 0))).y;
    if (y > this.arriba - 0.06) { raiz.position.y -= y - (this.arriba - 0.06); raiz.updateMatrixWorld(true); }
    const W = m => this.marco.localToWorld(m);
    for (const s of [1, -1]) {
      // las palmas contra las jambas, por dentro del hueco
      const obj = V(s * (hw - 0.07), Math.min(this.arriba - 0.45, 1.55) + s * 0.08, -0.12 + 0.03 * f);
      const qMano = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(-1, 0, 0), V(0, -1, 0), V(0, 0, 1)))
        .premultiply(this.marco.getWorldQuaternion(new THREE.Quaternion()));
      c.brazoA(s, W(obj), W(V(s, -0.6, -0.6)).sub(W(V())), qMano);
      c.cerrarMano(s, [0.1, 0.35 + 0.3 * f, 0.25 + 0.3 * f]);
    }
    if (o.ojo) c.mirarA(o.ojo, 0.8, 0);
  }

  // ---- 8 · dormido de pie al otro lado del umbral, encajado bajo el dintel ----
  dormido(o) {
    const c = this.c, raiz = c.raiz;
    const p = { ...POSTURAS.dormido };
    p.sp += Math.sin(o.t * 0.5) * 0.01;
    c.posar(p);
    raiz.position.set(0, 0, this.tipo === 'puerta' ? -0.5 : -0.65);
    raiz.rotation.set(0, 0, 0);
    raiz.updateMatrixWorld(true);
    const top = this.tipo === 'puerta' ? this.arriba : 2.2;
    const y = this.marco.worldToLocal(c.punto('cabeza', V(0, 0.27, 0))).y;
    if (y > top - 0.05) { raiz.position.y -= y - (top - 0.05); raiz.updateMatrixWorld(true); }
    if (o.ojo && o.ojosAbiertos) c.mirarA(o.ojo, 0.5, 0.2);
  }

  // ---- 7 · caminar encorvado: posición y rumbo en el mundo (fuera de cualquier marco) ----
  caminar(pos, rumbo, fase, velocidad) {
    const c = this.c, raiz = c.raiz;
    const p = mezclar(POSTURAS.pie, POSTURAS.caminar, 1);
    const a = Math.sin(fase), b = Math.sin(fase + Math.PI), amp = Math.min(1, velocidad / 0.7);
    p.pierna = { hx: -0.45 + 0.42 * a * amp, hz: 0.1, kn: 0.8 + Math.max(0, -Math.cos(fase)) * 0.7 * amp };
    p.pierna2 = { hx: -0.45 + 0.42 * b * amp, hz: 0.1, kn: 0.8 + Math.max(0, Math.cos(fase)) * 0.7 * amp };
    p.I = { ...p.I, sx: p.I.sx - 0.3 * b * amp }; p.D = { ...p.D, sx: p.D.sx - 0.3 * a * amp };
    p.spY = 0.08 * a * amp; p.hd = [p.hd[0], 0.05 * Math.sin(fase * 0.5), 0.06 * a];
    c.posar(p);
    // sin marco: la raíz va en coordenadas del mundo (el titiritero cuelga del marco, que se deja en la identidad)
    raiz.position.copy(pos); raiz.position.y = Math.abs(Math.cos(fase)) * 0.02;
    raiz.rotation.set(0, rumbo, 0);
    raiz.updateMatrixWorld(true);
  }
}
