// El walkie de banda ciudadana con su petaca de 4,5 V, y el rollo de papel térmico del fax.
// El walkie empieza con la pila medio gastada: con poca carga, la estática se come la voz de Tomás y el LED tiembla;
// sin carga, se calla. La petaca nueva se cambia soltándola junto al walkie: la vieja cae al lado.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { animarWalkie } from '../walkie.js';

const DURA = 300;     // segundos de pila llena con la noche en marcha

export class Radio {
  constructor({ scene, walkie, manos, sonido, informe }) {
    this.scene = scene; this.walkie = walkie; this.manos = manos; this.sonido = sonido; this.informe = informe;
    this.carga = 0.3; this.gasta = false; this.hablando = false;
    walkie.userData.nombre = 'walkie';
    manos.registrar(walkie, { radio: 0.08, pos: [0, -0.09, -0.03], rot: [0.3, -0.2, 0.05], balanceo: 0.3, usar: (m, on, t) => this.pulsar(on, t) });
    manos.zona(obj => {
      if (!obj.userData.petaca || obj.userData.gastada) return false;
      if (obj.getWorldPosition(new THREE.Vector3()).distanceTo(walkie.getWorldPosition(new THREE.Vector3())) > 0.25) return false;
      this.cambiarPila(obj); return true;
    });
  }

  pulsar(on, t) {
    this.alPulsar?.(on, t);
    this.hablando = on && this.carga > 0;
    const p = this.walkie.getWorldPosition(new THREE.Vector3());
    if (on) {
      if (this.carga <= 0) { this.informe.log('El walkie no enciende: sin pila'); return; }
      this.sonido?.sonar('estatica', p, { vol: 0.35, alcance: 0.5 });
      this.informe.log(`Pulsas para hablar (pila ${Math.round(this.carga * 100)} %)`);
    } else if (this.carga > 0) this.sonido?.sonar('pinza', p, { vol: 0.2, tono: 2 }); // el clic de soltar el PTT
  }

  cambiarPila(nueva) {
    this.carga = 1;
    const p = this.walkie.getWorldPosition(new THREE.Vector3());
    this.manos.quitar(nueva); nueva.removeFromParent();
    // la vieja cae al lado
    const vieja = crearPetaca(true);
    vieja.position.copy(p).add(new THREE.Vector3(0.12, 0.15, 0.05));
    this.scene.add(vieja);
    this.manos.registrar(vieja, { radio: 0.05, pos: [0, -0.02, -0.04] });
    this.manos.caer(vieja);
    this.sonido?.sonar('pinza', p, { vol: 0.5, tono: 0.7 });
    setTimeout(() => this.sonido?.sonar('estatica', p, { vol: 0.5 }), 300);
    this.informe.log('Pila nueva en el walkie');
  }

  actualizar(t, dt) {
    if (this.gasta && this.carga > 0) {
      const antes = this.carga;
      this.carga = Math.max(0, this.carga - dt / DURA * (this.hablando ? 3 : 1));
      if (antes >= 0.15 && this.carga < 0.15) this.informe.log('El walkie se queda sin pila: la estática se come la voz');
      if (antes > 0 && this.carga === 0) this.informe.log('Walkie muerto');
    }
    const led = this.walkie.userData.led.material;
    if (this.carga <= 0) led.emissiveIntensity = 0;
    else {
      animarWalkie(this.walkie, t);
      led.emissiveIntensity *= Math.min(1, this.carga * 2.5) * (this.carga < 0.15 && Math.random() < 0.3 ? 0.1 : 1);
      // con poca pila, chasquidos sueltos
      if (this.carga < 0.15 && Math.random() < dt * 0.4) this.sonido?.sonar('estatica', this.walkie.getWorldPosition(new THREE.Vector3()), { vol: 0.25, alcance: 0.5 });
    }
    // F3: la estática es el único aviso de peligro: sube cuando el Largo está cerca del umbral más próximo a ti
    if (this.peligro !== undefined && this.sonido) {
      if (!this.ruidoPeligro && this.sonido.ctx?.state === 'running') this.ruidoPeligro = this.sonido.bucle('estatica', this.walkie, { alcance: 0.6 });
      const p = this.carga > 0 ? Math.pow(Math.max(0, this.peligro - 0.15) / 0.85, 1.6) : 0;
      this.ruidoPeligro?.vol(p * 0.45 * (0.7 + 0.3 * Math.sin(t * 9) * Math.sin(t * 2.3)));
    }
  }

  texto() { return `Walkie: pila ${Math.round(this.carga * 100)} %`; }
}

// Petaca plana de 4,5 V con sus dos láminas de latón
export function crearPetaca(gastada = false) {
  const g = new THREE.Group();
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = gastada ? '#5d2a20' : '#9a2f22'; x.fillRect(0, 0, 256, 256);
  x.fillStyle = '#f2d34a'; x.fillRect(0, 90, 256, 70);
  x.fillStyle = '#1d1a16'; x.font = 'bold 44px Arial, sans-serif'; x.textAlign = 'center'; x.fillText('4,5 V', 128, 140);
  x.fillStyle = '#f2e9d8'; x.font = 'bold 30px Arial, sans-serif'; x.fillText('CEGASA', 128, 60);
  if (gastada) { x.fillStyle = 'rgba(40,30,20,0.45)'; x.fillRect(0, 0, 256, 256); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const lado = new THREE.MeshStandardMaterial({ color: gastada ? 0x5d2a20 : 0x9a2f22, roughness: 0.6 });
  const cuerpo = new THREE.Mesh(new RoundedBoxGeometry(0.062, 0.067, 0.022, 2, 0.003), [lado, lado, lado, lado, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 }), lado]);
  cuerpo.position.y = 0.0335;
  const laton = new THREE.MeshStandardMaterial({ color: 0xc9a54a, metalness: 1, roughness: 0.3 });
  const l1 = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.022, 0.0006), laton); l1.position.set(-0.014, 0.077, 0.004); l1.rotation.x = 0.2;
  const l2 = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.016, 0.0006), laton); l2.position.set(0.014, 0.074, 0.004);
  g.add(cuerpo, l1, l2);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.userData.petaca = true; g.userData.gastada = gastada; g.userData.nombre = gastada ? 'petaca gastada' : 'petaca 4,5 V';
  g.userData.fondo = 0.022;
  return g;
}

// Rollo de papel térmico de 216 mm, con su etiqueta
export function crearRollo() {
  const g = new THREE.Group();
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#f1ede3'; x.fillRect(0, 0, 512, 128);
  x.fillStyle = '#2a5a8a'; x.fillRect(150, 30, 210, 68);
  x.fillStyle = '#f1ede3'; x.font = 'bold 24px Arial'; x.textAlign = 'center'; x.fillText('PAPEL TÉRMICO', 255, 62); x.font = '18px Arial'; x.fillText('216 mm · 30 m', 255, 88);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const rollo = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.216, 28, 1, true), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }));
  rollo.rotation.z = Math.PI / 2; rollo.position.y = 0.03;
  const canto = new THREE.MeshStandardMaterial({ color: 0xe8e3d6, roughness: 0.9 });
  const tubo = new THREE.MeshStandardMaterial({ color: 0x8a6a44, roughness: 0.8 });
  for (const s of [-1, 1]) {
    const tapa = new THREE.Mesh(new THREE.RingGeometry(0.009, 0.03, 28), canto); tapa.position.set(s * 0.108, 0.03, 0); tapa.rotation.y = s * Math.PI / 2;
    const alma = new THREE.Mesh(new THREE.RingGeometry(0.0065, 0.009, 20), tubo); alma.position.set(s * 0.1081, 0.03, 0); alma.rotation.y = s * Math.PI / 2;
    g.add(tapa, alma);
  }
  g.add(rollo);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.userData.rollo = true; g.userData.nombre = 'rollo del fax'; g.userData.fondo = 0.06;
  return g;
}
