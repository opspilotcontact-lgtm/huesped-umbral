// La cubeta de revelar de Pilar, sobre tu lavabo, junto a la cruz de tiza.
// Abres el grifo (tocándolo), echas sal con el bote, metes la foto y meces la cubeta agarrándola del borde.
// Mecer con ritmo tranquilo revela en ~20 s; sin mecer, muy despacio; a lo bruto, se derrama y la foto se mancha.
// Sin sal, la foto se queda como estaba: tu habitación y nada más.
import * as THREE from 'three';
import { U } from '../velo.js';

const W = 0.30, D = 0.24, H = 0.055;
const LLENO = 0.032, MITAD = 0.022;

const VERT = /* glsl */`
varying vec3 vMundo; varying vec2 vUv;
uniform float uTiempo, uOla;
void main(){
  vUv = uv;
  vec3 p = position;
  p.z += sin(p.x * 40.0 + uTiempo * 3.0) * 0.0012 * uOla + sin(p.y * 55.0 - uTiempo * 2.3) * 0.0009 * uOla;
  vec4 w = modelMatrix * vec4(p, 1.0);
  vMundo = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FRAG = /* glsl */`
varying vec3 vMundo; varying vec2 vUv;
uniform vec3 uLuzPos, uLuzDir, uCam;
uniform float uCarga, uTiempo, uOla, uTurbia, uFlash;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
void main(){
  // normal con ondas (derivadas a mano)
  float t = uTiempo;
  vec2 q = vMundo.xz;
  vec3 n = normalize(vec3(cos(q.x * 40.0 + t * 3.0) * 0.05 * uOla, 1.0, cos(q.y * 55.0 - t * 2.3) * 0.045 * uOla));
  vec3 v = normalize(uCam - vMundo);
  vec3 l = normalize(uLuzPos - vMundo);
  float cono = smoothstep(0.82, 0.95, dot(-l, uLuzDir));
  vec3 h = normalize(l + v);
  float brillo = pow(max(dot(n, h), 0.0), 180.0) * cono * uCarga * 3.0 + uFlash * 0.4;
  float fres = pow(1.0 - max(dot(n, v), 0.0), 4.0);
  vec3 col = mix(vec3(0.05, 0.055, 0.05), vec3(0.16, 0.15, 0.12), uTurbia) * (0.3 + cono * uCarga * 0.9);
  col += vec3(1.0, 0.93, 0.8) * brillo + vec3(0.06, 0.07, 0.08) * fres;
  float a = clamp(0.35 + fres * 0.5 + uTurbia * 0.3 + brillo, 0.0, 0.92);
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}`;

export class Cubeta {
  constructor(scene, manos, sonido, informe) {
    this.scene = scene; this.manos = manos; this.sonido = sonido; this.informe = informe;
    this.grupo = new THREE.Group();      // sigue la pose de la cubeta sobre el lavabo
    this.bandeja = new THREE.Group();    // se inclina al mecer
    this.grupo.add(this.bandeja);
    this.nivel = 0; this.sal = 0; this.grifoAbierto = false; this.foto = null;
    this.angulo = 0; this.velAng = 0; this.histAng = [];
    this.calidadTxt = 'quieta'; this.avisoSinSal = false;
    this.u = { uTiempo: { value: 0 }, uOla: { value: 0.3 }, uTurbia: { value: 0 }, uLuzPos: U.uLuzPos, uLuzDir: U.uLuzDir, uCam: U.uCam, uCarga: U.uCarga, uFlash: U.uFlash };
    this.modelar();
    // agarrar el borde para mecerla: la mano se queda pegada al borde y su altura inclina la bandeja
    manos.registrar(this.borde, {
      radio: 0.17, fijo: true,
      alCoger: m => { this.mano = m; this.y0 = m.posicion().y; },
      alSoltar: () => { this.mano = null; },
    });
    manos.registrar(this.llave, { radio: 0.05, toque: true, alCoger: () => this.grifo(!this.grifoAbierto) });
    // soltar una foto encima: al agua
    manos.zona((obj) => {
      if (!obj.userData.esFoto || !this.contiene(obj.getWorldPosition(new THREE.Vector3()), 0.3)) return false;
      this.meter(obj); return true;
    });
  }

  modelar() {
    const naranja = new THREE.MeshStandardMaterial({ color: 0xc8571c, roughness: 0.42 });
    const e = 0.005;
    const fondo = new THREE.Mesh(new THREE.BoxGeometry(W, e, D), naranja); fondo.position.y = e / 2;
    this.bandeja.add(fondo);
    for (const [x, z, w, d] of [[0, D / 2, W, e], [0, -D / 2, W, e], [W / 2, 0, e, D], [-W / 2, 0, e, D]]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(w, H, d), naranja); p.position.set(x, H / 2, z); this.bandeja.add(p);
    }
    // labio del borde (lo que se agarra) y nervios del fondo
    const labio = new THREE.Mesh(new THREE.TorusGeometry(1, 0.004, 4, 4), naranja);
    labio.scale.set(W / 2 * 1.414, D / 2 * 1.414, 1); labio.rotation.set(Math.PI / 2, 0, Math.PI / 4); labio.position.y = H;
    this.bandeja.add(labio);
    for (let i = -2; i <= 2; i++) { const r = new THREE.Mesh(new THREE.BoxGeometry(W - 0.03, 0.002, 0.003), naranja); r.position.set(0, e + 0.001, i * 0.04); this.bandeja.add(r); }
    this.bandeja.traverse(o => { o.castShadow = true; o.receiveShadow = true; });
    this.borde = new THREE.Object3D(); this.borde.position.set(W / 2, H, 0); this.bandeja.add(this.borde);
    // agua
    this.agua = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.012, D - 0.012, 24, 20), new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false }));
    this.agua.rotation.x = -Math.PI / 2; this.agua.renderOrder = 27; this.agua.visible = false;
    this.bandeja.add(this.agua);
    // grifo: caño cromado y llave de cruz, contra la pared (lado -z)
    const cromo = new THREE.MeshStandardMaterial({ color: 0xd8d8d4, roughness: 0.15, metalness: 1 });
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.03, 16), cromo);
    const cano = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.009, 10, 18, Math.PI / 2), cromo);
    cano.rotation.set(0, Math.PI / 2, 0); cano.position.set(0, 0.015, 0.06);
    const boca = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.011, 0.02, 12), cromo); boca.position.set(0, -0.045, 0.12);
    this.llave = new THREE.Group();
    for (const r of [0, Math.PI / 2]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.06, 8), cromo); b.rotation.set(0, r, Math.PI / 2); this.llave.add(b); }
    this.llave.position.set(0, 0.05, 0);
    g.add(base, cano, boca, this.llave);
    g.position.set(0, 0.24, -D / 2 - 0.02);
    g.traverse(o => { o.castShadow = true; });
    this.grifoObj = g;
    this.chorro = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.005, 1, 8, 1, true), new THREE.MeshStandardMaterial({ color: 0xb8c4c8, roughness: 0.05, transparent: true, opacity: 0.5 }));
    this.chorro.visible = false;
    this.grupo.add(g, this.chorro);
    this.bocaLocal = new THREE.Vector3(0, 0.24 - 0.055, -D / 2 - 0.02 + 0.12);
  }

  colocar(pos, rotY) { this.grupo.position.copy(pos); this.grupo.rotation.set(0, rotY, 0); this.scene.add(this.grupo); }

  contiene(p, alto = 0.12) {
    const l = this.grupo.worldToLocal(p.clone());
    return Math.abs(l.x) < W / 2 + 0.04 && Math.abs(l.z) < D / 2 + 0.04 && l.y > -0.02 && l.y < alto;
  }
  echarSal(c) {
    this.sal += c;
    if (this.sal > 0.01 && this.nivel < 0.005) return; // sal sobre la bandeja seca: se queda ahí (sirve igual al llenar)
  }
  get salinidad() { return Math.min(1, this.sal / 0.05); }

  grifo(on) {
    this.grifoAbierto = on;
    this.llave.rotation.y = on ? Math.PI / 4 : 0;
    this.chorro.visible = on;
    if (on && !this.ruidoGrifo) this.ruidoGrifo = this.sonido?.bucle('grifo', this.grifoObj, { alcance: 0.7 });
    this.ruidoGrifo?.vol(on ? 0.6 : 0);
    this.informe.log(on ? 'Grifo abierto' : `Grifo cerrado (agua al ${Math.round(this.nivel / LLENO * 100)} %)`);
  }

  meter(foto) {
    this.foto = foto;
    this.bandeja.attach(foto);
    foto.position.set((Math.random() - 0.5) * 0.04, 0.007, (Math.random() - 0.5) * 0.03);
    foto.rotation.set(-Math.PI / 2, 0, Math.random() * 0.6 - 0.3);
    foto.userData.enCubeta = this;
    this.sonido?.sonar('chapoteo', foto.getWorldPosition(new THREE.Vector3()), { vol: this.nivel > 0.01 ? 0.35 : 0.1 });
    this.informe.log(`Foto a la cubeta (agua ${Math.round(this.nivel / LLENO * 100)} %, sal ${Math.round(this.salinidad * 100)} %)`);
  }
  sacar(foto) { if (this.foto === foto) { this.foto = null; foto.userData.enCubeta = null; } }

  actualizar(t, dt) {
    this.u.uTiempo.value = t;
    // grifo: llena, y si te pasas, rebosa
    if (this.grifoAbierto) {
      this.nivel = Math.min(LLENO + 0.004, this.nivel + dt * 0.0028);
      const boca = this.grupo.localToWorld(this.bocaLocal.clone()), fondo = this.bandeja.localToWorld(new THREE.Vector3(0, 0.005 + this.nivel, -D / 2 + 0.1));
      this.chorro.position.copy(this.grupo.worldToLocal(boca.clone().lerp(fondo, 0.5)));
      this.chorro.scale.y = boca.distanceTo(fondo);
      if (this.nivel > LLENO && !this.rebosa) { this.rebosa = true; this.informe.log('La cubeta rebosa'); }
    }
    this.agua.visible = this.nivel > 0.002;
    this.agua.position.y = 0.005 + this.nivel;
    this.u.uTurbia.value = Math.min(1, this.salinidad * 0.6);

    // mecer: la mano que agarra el borde inclina la bandeja
    let objetivo = 0;
    if (this.mano) objetivo = THREE.MathUtils.clamp((this.mano.posicion().y - this.y0) * 7, -0.42, 0.42);
    const ant = this.angulo;
    this.angulo += (objetivo - this.angulo) * Math.min(1, dt * 14);
    this.velAng = (this.angulo - ant) / Math.max(dt, 1e-3);
    this.bandeja.rotation.z = this.angulo;
    this.histAng.push({ t, a: this.angulo });
    while (this.histAng.length && t - this.histAng[0].t > 2.2) this.histAng.shift();
    let mn = Infinity, mx = -Infinity, cruces = 0;
    for (let i = 0; i < this.histAng.length; i++) { const a = this.histAng[i].a; mn = Math.min(mn, a); mx = Math.max(mx, a); if (i && Math.sign(a) !== Math.sign(this.histAng[i - 1].a)) cruces++; }
    const amp = (mx - mn) / 2, frec = cruces / 2 / 2.2;
    const brusco = Math.abs(this.velAng) > 1.6 || amp > 0.25 || (frec > 1.6 && amp > 0.06); // rápido o muy inclinado
    const bueno = !brusco && amp > 0.04 && frec > 0.3 && frec < 1.8;
    this.calidadTxt = brusco ? 'a lo bruto' : bueno ? 'con ritmo' : amp > 0.02 ? 'sin ritmo' : 'quieta';
    this.u.uOla.value += ((brusco ? 1.6 : bueno ? 0.9 : 0.25) - this.u.uOla.value) * Math.min(1, dt * 3);
    if (this.nivel > 0.006) {
      if (!this.ruidoMecer) this.ruidoMecer = this.sonido?.bucle('mecer', this.bandeja, { alcance: 0.6 });
      this.ruidoMecer?.vol(Math.min(0.5, Math.abs(this.velAng) * 0.35));
    }
    // derrame
    if (brusco && this.nivel > 0.01) {
      this.nivel = Math.max(0, this.nivel - dt * 0.004);
      this.tChap = (this.tChap || 0) - dt;
      if (this.tChap <= 0) { this.tChap = 0.35; this.sonido?.sonar('chapoteo', this.bandeja.localToWorld(new THREE.Vector3(Math.sign(this.angulo) * W / 2, H, 0)), { vol: 0.6 }); }
    }

    // revelado
    const f = this.foto;
    if (f && this.nivel > 0.01) {
      const e = f.userData.estado;
      e.mojada = 1.2;
      f.position.y = 0.006 + Math.sin(t * 2 + 1) * 0.0008;
      if (this.salinidad < 0.15) {
        if (!this.avisoSinSal) { this.avisoSinSal = true; this.informe.log('Revelando sin sal: no sube nada'); }
      } else {
        const calidad = brusco ? 1 : bueno ? 1 : amp > 0.02 ? 0.45 : 0.18;
        const antes = e.sal;
        e.sal = Math.min(1, e.sal + dt / 20 * calidad * Math.min(1, this.salinidad * 1.3));
        if (brusco) e.manchas = Math.min(1, e.manchas + dt * 0.22);
        if (antes < 0.5 && e.sal >= 0.5) this.informe.log(`Revelado a la mitad (${this.calidadTxt})`);
        if (antes < 1 && e.sal >= 1) this.informe.log(`Revelado completo · manchas ${Math.round(e.manchas * 100)} % · ${f.userData.conLargo ? 'EL LARGO ESTÁ EN LA FOTO' : 'no hay nada'}`);
      }
    }
  }

  texto() {
    return `Cubeta: agua ${Math.round(this.nivel / LLENO * 100)} % · sal ${Math.round(this.salinidad * 100)} % · ${this.calidadTxt}${this.foto ? ` · foto ${Math.round(this.foto.userData.estado.sal * 100)} %` : ''}`;
  }
}
export const CUBETA_MITAD = MITAD;
