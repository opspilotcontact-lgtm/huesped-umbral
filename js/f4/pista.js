// F4 · La pista: lo que toca usar ahora tiene encima un resplandor cálido muy tenue, como el de una lámpara de
// mesa que le diera de lado, y late despacio (un ciclo cada 4 s). No es un contorno ni un icono: es luz.
// La historia decide el objeto (Historia.objetivo); aquí solo se pinta. No toca los materiales del objeto
// (las fotos, los papeles y el LED del walkie ya juegan con su brillo): es un halo aparte que no sale en las fotos.
import * as THREE from 'three';

const PERIODO = 4, PICO = 0.2, BASE = 0.05;

export class Pista {
  constructor(scene) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,214,160,1)'); g.addColorStop(0.35, 'rgba(255,180,110,0.45)'); g.addColorStop(1, 'rgba(255,150,70,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0xffc080, transparent: true, opacity: 0, depthWrite: false, fog: false }));
    this.halo.visible = false; this.halo.renderOrder = 4;
    this.halo.userData.noEnFoto = true;
    scene.add(this.halo);
    this.obj = null; this.centro = new THREE.Vector3(); this.radio = 0.1; this.k = 0;
    this._p = new THREE.Vector3();
  }

  // el objeto que toca (o null): el halo se funde y vuelve a salir en el nuevo
  poner(obj) {
    if (obj === this.obj) return;
    this.obj = obj; this.k = 0;
    if (!obj) return;
    obj.updateWorldMatrix(true, true);
    const caja = new THREE.Box3().setFromObject(obj);
    if (caja.isEmpty()) { this.centro.set(0, 0, 0); this.radio = 0.08; return; }
    const c = caja.getCenter(new THREE.Vector3());
    this.radio = THREE.MathUtils.clamp(caja.getSize(new THREE.Vector3()).length() / 2, 0.05, 0.3);
    this.centro.copy(obj.worldToLocal(c));
  }

  actualizar(t, dt, cabeza) {
    const o = this.obj;
    const activo = !!o && enEscena(o) && !o.userData.agarre?.cogido;
    this.k = activo ? Math.min(1, this.k + dt / 2) : Math.max(0, this.k - dt / 0.6);
    if (activo) o.localToWorld(this._p.copy(this.centro));
    const pulso = 0.5 - 0.5 * Math.cos(t * 2 * Math.PI / PERIODO);
    // de muy cerca se apaga: ya lo tienes delante
    const cerca = cabeza ? THREE.MathUtils.smoothstep(this._p.distanceTo(cabeza), 0.3, 0.7) : 1;
    const op = this.k * cerca * (BASE + (PICO - BASE) * pulso);
    this.halo.visible = op > 0.004;
    if (!this.halo.visible) return;
    this.halo.position.copy(this._p);
    this.halo.material.opacity = op;
    this.halo.scale.setScalar(this.radio * (2.6 + 0.3 * pulso));
  }
}

// en la escena y visible de verdad (three solo oculta con false, y el padre cuenta)
function enEscena(o) {
  let p = o;
  for (; p; p = p.parent) { if (!p.visible) return false; if (p.isScene) return true; }
  return false;
}
