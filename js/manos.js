// Las manos: coger, soltar y usar objetos con el cuerpo. Sin botones de menú: cada objeto se coge con el grip
// (o Q/E en el ordenador), se usa con el gatillo, y al soltarlo cae donde esté (mesa, lavabo, suelo) o se queda
// en su sitio especial (la cubeta, la cuerda, la ranura del fax). Cada mano guarda su recorrido del último
// segundo para leer gestos: sacudir, mecer, girar la manivela.
import * as THREE from 'three';

const ALCANCE = 0.13;      // a esta distancia de la mano se coge algo (más su radio)
const ENTRADA = 0.12;      // s que tarda el objeto en llegar a la mano al cogerlo (sin teletransporte)
const K_POS = 25, K_ROT = 18; // muelle del objeto en la mano (1/s): sigue a su pose con un poco de retraso
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _qb = new THREE.Quaternion();

// Pose de agarre para una mano. Se define para la mano DERECHA (a.pos / a.rot) y la izquierda sale espejada
// (x -> -x; giros en y y z -> -y, -z). Con a.poses = { izq: {pos, rot}, der: {pos, rot} } se fija a mano.
function poseAgarre(a, lado) {
  const o = a.poses?.[lado];
  if (o) return { pos: new THREE.Vector3().fromArray(o.pos), q: new THREE.Quaternion().setFromEuler(_e.set(o.rot[0], o.rot[1], o.rot[2])) };
  const esp = lado === 'izq';
  return {
    pos: new THREE.Vector3(esp ? -a.pos[0] : a.pos[0], a.pos[1], a.pos[2]),
    q: new THREE.Quaternion().setFromEuler(_e.set(a.rot[0], esp ? -a.rot[1] : a.rot[1], esp ? -a.rot[2] : a.rot[2])),
  };
}

export class Mano {
  constructor(lado, ancla) {
    this.lado = lado; this.ancla = ancla;
    this.objeto = null;
    this.gatillo = false; this.grip = false;
    this.hist = [];              // [{t, p}] último segundo
    this.vel = new THREE.Vector3();
    this.puntaLocal = new THREE.Vector3(0, -0.01, -0.06);
  }
  punta(out = new THREE.Vector3()) { return this.ancla.localToWorld(out.copy(this.puntaLocal)); }
  posicion(out = new THREE.Vector3()) { return this.ancla.getWorldPosition(out); }

  registrar(t) {
    const p = this.posicion();
    const ult = this.hist.at(-1);
    if (ult) { const dt = Math.max(1e-3, t - ult.t); this.vel.lerp(p.clone().sub(ult.p).divideScalar(dt), 0.5); }
    this.hist.push({ t, p });
    while (this.hist.length && t - this.hist[0].t > 1.2) this.hist.shift();
  }

  // Sacudir: cambios de sentido rápidos en el último segundo (0 = quieta, 1 = sacudiendo de verdad)
  sacudida(t) {
    let cambios = 0, prev = null;
    for (let i = 1; i < this.hist.length; i++) {
      const a = this.hist[i - 1], b = this.hist[i];
      if (t - b.t > 1) continue;
      const v = b.p.clone().sub(a.p).divideScalar(Math.max(1e-3, b.t - a.t));
      if (v.length() < 0.7) continue;
      if (prev && v.dot(prev) < 0) cambios++;
      prev = v;
    }
    return Math.min(1, cambios / 4);
  }

  // Movimiento circular (manivela): cuánto gira el vector velocidad por segundo, en vueltas
  giro(t) {
    let ang = 0, prev = null;
    for (let i = 1; i < this.hist.length; i++) {
      const a = this.hist[i - 1], b = this.hist[i];
      if (t - b.t > 0.8) continue;
      const v = b.p.clone().sub(a.p);
      if (v.length() < 0.002) continue;
      if (prev) ang += Math.acos(Math.max(-1, Math.min(1, v.clone().normalize().dot(prev))));
      prev = v.normalize();
    }
    return ang / (Math.PI * 2) / 0.8;
  }
}

export class Manos {
  constructor(scene, casa) {
    this.scene = scene; this.casa = casa;
    this.manos = [];
    this.objetos = new Set();     // agarrables registrados
    this.zonas = [];              // (obj, mano) => true si se lo queda (la cubeta, la cuerda, el fax)
    this.cayendo = new Map();     // obj → velocidad
    this.alCoger = null; this.alSoltar = null;
    this.pinchar = false; // en las gafas: tocar con la punta pulsa teclas y llaves
    this.dentroDe = new Map();
  }
  nueva(lado, ancla) { const m = new Mano(lado, ancla); this.manos.push(m); return m; }
  mano(lado) { return this.manos.find(m => m.lado === lado); }

  // obj.userData.agarre = { radio, pos:[x,y,z], rot:[x,y,z], usar(mano, on, t), alCoger(mano), alSoltar(mano), fijo }
  registrar(obj, agarre) { obj.userData.agarre = { radio: 0.06, pos: [0, 0, -0.04], rot: [0, 0, 0], ...agarre }; this.objetos.add(obj); return obj; }
  quitar(obj) { this.objetos.delete(obj); this.cayendo.delete(obj); }
  zona(fn) { this.zonas.push(fn); }

  // El objeto más cercano a la punta de la mano (o, en el ordenador, al rayo de la vista)
  cercano(mano, rayo = null) {
    const p = mano.punta(), q = new THREE.Vector3();
    let mejor = null, dmin = Infinity;
    for (const o of this.objetos) {
      if (o.userData.agarre.cogido || !o.parent || !visibleDeVerdad(o)) continue;
      o.getWorldPosition(q);
      let d;
      if (rayo) { // ordenador: lo que miras, hasta 1,7 m
        const v = q.clone().sub(rayo.origin), a = v.dot(rayo.direction);
        if (a < 0 || a > 1.7) continue;
        d = v.addScaledVector(rayo.direction, -a).length() - o.userData.agarre.radio - 0.05;
        if (d > 0.08) continue;
        d += a * 0.02;
      } else {
        d = q.distanceTo(p) - o.userData.agarre.radio;
        if (d > ALCANCE) continue;
      }
      if (d < dmin) { dmin = d; mejor = o; }
    }
    return mejor;
  }

  coger(mano, obj) {
    if (!obj) return false;
    const a = obj.userData.agarre;
    if (a.toque) { a.alCoger?.(mano); return false; } // un botón o una llave: se pulsa, no se coge
    if (mano.objeto) return false;
    if (a.cogidoPor) this.soltar(a.cogidoPor, { sinCaer: true });
    if (a.fijo) { // se agarra sin moverlo (el borde de la cubeta, la manivela)
      mano.objeto = obj; a.cogido = true; a.cogidoPor = mano;
      a.alCoger?.(mano);
      this.alCoger?.(mano, obj);
      return true;
    }
    this.cayendo.delete(obj);
    a.alCoger?.(mano); // antes de moverlo: el objeto puede despegarse de su sitio (ranura, cuerda, cubeta)
    // se engancha a la mano SIN moverse en el mundo y de ahi se acerca a su pose (a.pos/a.rot) en ENTRADA s
    mano.ancla.updateMatrixWorld(true); obj.updateMatrixWorld(true);
    mano.ancla.attach(obj);
    const pose = poseAgarre(a, mano.lado);
    a._pos = pose.pos; a._q = pose.q; a._t = 0;
    a._p0 = obj.position.clone(); a._q0 = obj.quaternion.clone();
    if (a._p0.distanceTo(a._pos) > 0.6) { a._t = ENTRADA; obj.position.copy(a._pos); obj.quaternion.copy(a._q); } // de muy lejos (o sin mundo aun): directo
    mano.objeto = obj; a.cogido = true; a.cogidoPor = mano;
    this.alCoger?.(mano, obj);
    return true;
  }

  soltar(mano, { sinCaer = false } = {}) {
    const obj = mano.objeto;
    if (!obj) return null;
    const a = obj.userData.agarre;
    mano.objeto = null; a.cogido = false; a.cogidoPor = null; a._pos = null;
    if (a.fijo) { a.alSoltar?.(mano); this.alSoltar?.(mano, obj); return obj; }
    obj.updateMatrixWorld();
    this.scene.attach(obj);
    a.alSoltar?.(mano);
    this.alSoltar?.(mano, obj);
    if (!sinCaer && !this.zonas.some(z => z(obj, mano))) this.caer(obj);
    return obj;
  }

  usar(mano, on, t) { mano.objeto?.userData.agarre.usar?.(mano, on, t); }

  // Cae hasta la superficie que tenga debajo: un plano horizontal escaneado (mesa, lavabo) o el suelo.
  caer(obj) { this.cayendo.set(obj, 0); }
  apoyo(p) {
    let y = 0;
    for (const t of this.casa.trozos.values()) {
      const i = t.info;
      if (i.tipo !== 'plano' || i.orientacion !== 'horizontal' || i.etiqueta === 'ceiling') continue;
      const py = new THREE.Vector3().setFromMatrixPosition(i.matriz).y;
      if (py > p.y + 0.02 || py < y) continue;
      const l = p.clone().applyMatrix4(new THREE.Matrix4().copy(i.matriz).invert());
      if (dentro(l, i.poligono)) y = py;
    }
    return y;
  }

  // Objeto en la mano: va a su pose con un muelle suave y se retrasa un poco con la velocidad de la mano
  // (el papel se inclina mas, el walkie casi nada). Todo en el espacio local de la mano: la posicion en el
  // mundo no se retrasa mas que unos centimetros y solo mientras la mano se mueve rapido.
  sostener(m, dt) {
    const obj = m.objeto, a = obj?.userData.agarre;
    if (!obj || a.fijo || !a._pos) return;
    a._t += dt;
    const e = a._t < ENTRADA ? a._t / ENTRADA : 1, s = e * e * (3 - 2 * e);
    _p.copy(a._pos); _qb.copy(a._q);
    if (e < 1) { _p.lerpVectors(a._p0, a._pos, s); _qb.slerpQuaternions(a._q0, a._q, s); }
    // balanceo por la velocidad de la mano, en ejes de la mano
    const sw = a.balanceo ?? (a.plano ? 1.4 : 0.6);
    if (sw > 0) {
      m.ancla.getWorldQuaternion(_q).invert();
      _v.copy(m.vel); if (_v.length() > 3) _v.setLength(3);
      _v.applyQuaternion(_q);
      _p.addScaledVector(_v, -0.012 * sw);
      const r = 0.07 * sw, lim = x => Math.max(-0.3, Math.min(0.3, x));
      _qb.multiply(_q.setFromEuler(_e.set(lim(_v.z * r), 0, lim(-_v.x * r))));
    }
    const kp = 1 - Math.exp(-K_POS * dt), kr = 1 - Math.exp(-K_ROT * dt);
    obj.position.lerp(_p, kp);
    if (!(a.libreRot && e >= 1)) obj.quaternion.slerp(_qb, kr); // libreRot: otro codigo gira el objeto (el bote al verter)
  }

  actualizar(t, dt) {
    for (const m of this.manos) m.registrar(t);
    dt = Math.min(dt, 0.1);
    for (const m of this.manos) this.sostener(m, dt);
    if (this.pinchar) for (const o of this.objetos) {
      const a = o.userData.agarre;
      if (!a.toque || !visibleDeVerdad(o)) continue;
      const c = o.getWorldPosition(new THREE.Vector3());
      for (const m of this.manos) {
        const clave = o.uuid + m.lado, dentro = m.punta().distanceTo(c) < a.radio;
        if (dentro && !this.dentroDe.get(clave)) a.alCoger?.(m);
        this.dentroDe.set(clave, dentro);
      }
    }
    for (const [obj, v] of this.cayendo) {
      const suelo = this.apoyo(obj.position) + (obj.userData.agarre.alturaApoyo || 0);
      const nv = v - 9.8 * dt;
      obj.position.y += nv * dt;
      // se endereza: los objetos quedan como quedarían (la foto plana, el bote de pie)
      const plano = obj.userData.agarre.plano;
      // YXZ: primero el giro sobre el suelo, luego tumbarlo (si no, un papel girado cae inclinado)
      const giro = new THREE.Euler().setFromQuaternion(obj.quaternion, 'YXZ').y;
      const objetivo = new THREE.Euler(plano ? -Math.PI / 2 : 0, giro, 0, 'YXZ');
      obj.quaternion.slerp(new THREE.Quaternion().setFromEuler(objetivo), Math.min(1, dt * 8));
      if (obj.position.y <= suelo) {
        obj.position.y = suelo;
        obj.quaternion.setFromEuler(objetivo);
        this.cayendo.delete(obj);
        obj.userData.agarre.alCaer?.(-nv);
      } else this.cayendo.set(obj, nv);
    }
  }
}

function visibleDeVerdad(o) { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; }

function dentro(l, pol) {
  let d = false;
  for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) {
    const a = pol[i], b = pol[j];
    if ((a.z > l.z) !== (b.z > l.z) && l.x < ((b.x - a.x) * (l.z - a.z)) / (b.z - a.z) + a.x) d = !d;
  }
  return d;
}
