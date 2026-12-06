// La linterna de dinamo: se coge, se suelta (y sigue alumbrando donde apunte), y se carga girando la manivela
// con la otra mano. La carga dura unos 40 s; cuando baja, la luz amarillea y parpadea. La carraca se oye en
// toda la casa: cargarla avisa al Largo.
import * as THREE from 'three';
import { U } from '../velo.js';

const DURA = 75;   // segundos de luz con la carga llena

export class Dinamo {
  constructor({ linterna, manos, sonido, informe }) {
    this.linterna = linterna; this.manos = manos; this.sonido = sonido; this.informe = informe;
    this.carga = 1; this.gasta = false; this.gastoExtra = 1; this.ultimaCarga = -99; this.girando = 0;
    this.luz = linterna.userData.luz;
    linterna.userData.nombre = 'linterna';
    this.colorLleno = new THREE.Color(0xffe6c4); this.colorBajo = new THREE.Color(0xd9a050);
    // manivela plegable en el costado
    const metal = new THREE.MeshStandardMaterial({ color: 0x9a9a92, metalness: 0.9, roughness: 0.35 });
    this.manivela = new THREE.Group();
    const brazo = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.032, 0.006), metal); brazo.position.y = -0.016;
    const pomo = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.018, 8), new THREE.MeshStandardMaterial({ color: 0x1b1b1b, roughness: 0.7 }));
    pomo.rotation.z = Math.PI / 2; pomo.position.set(0.01, -0.032, 0);
    this.manivela.add(brazo, pomo);
    this.manivela.position.set(0.022, 0, 0.02);
    this.manivela.traverse(o => { o.userData.noEnFoto = true; });
    linterna.add(this.manivela);
    this.asa = new THREE.Object3D(); this.asa.position.set(0.03, -0.03, 0.02); linterna.add(this.asa);
    manos.registrar(linterna, { radio: 0.07, pos: [0, -0.005, -0.02], rot: [0.05, 0, 0], balanceo: 0.4, alturaApoyo: 0.022 });
    manos.registrar(this.asa, {
      radio: 0.045, fijo: true,
      alCoger: m => { this.manoManivela = m; },
      alSoltar: () => { this.manoManivela = null; },
    });
    this.alOirse = null;
  }

  // forzarGiro: vueltas por segundo simuladas (ordenador)
  actualizar(t, dt, { forzarGiro = 0 } = {}) {
    let vueltas = forzarGiro;
    if (this.manoManivela) {
      if (!this.linterna.userData.agarre.cogido) { this.manos.soltar(this.manoManivela); }
      else if (this.manoManivela.posicion().distanceTo(this.asa.getWorldPosition(new THREE.Vector3())) > 0.25) this.manos.soltar(this.manoManivela);
      else vueltas = Math.max(vueltas, this.manoManivela.giro(t));
    }
    this.girando += ((vueltas > 0.5 ? Math.min(3, vueltas) : 0) - this.girando) * Math.min(1, dt * 6);
    if (this.girando > 0.3) {
      this.carga = Math.min(1, this.carga + dt * 0.11 * this.girando);
      this.manivela.rotation.x -= dt * this.girando * Math.PI * 2;
      if (t - this.ultimaCarga > 2.5) { this.ultimaCarga = t; this.alOirse?.(this.linterna.getWorldPosition(new THREE.Vector3())); }
    } else if (this.gasta) this.carga = Math.max(0, this.carga - dt / DURA * this.gastoExtra);
    if (!this.ruido && this.girando > 0.05) this.ruido = this.sonido?.bucle('manivela', this.linterna, { alcance: 1.2 });
    this.ruido?.vol(Math.min(0.8, this.girando * 0.4));
    this.ruido?.tono(0.7 + this.girando * 0.3);
    if (this.carga < 0.2 && !this.aviso) { this.aviso = true; this.informe.log('La linterna se apaga: dale a la manivela'); }
    if (this.carga > 0.4) this.aviso = false;

    // luz: con poca carga amarillea y parpadea
    const c = this.carga;
    const base = c > 0.25 ? 0.75 + 0.25 * c : c * 3.2;
    const parpadeo = c < 0.3 ? (Math.sin(t * 31) * Math.sin(t * 7.3) > 0.55 - c ? 0.25 : 1) : 0.95 + 0.05 * Math.sin(t * 37) * Math.sin(t * 13.3);
    U.uCarga.value = Math.max(0, base * parpadeo);
    this.luz.intensity = 22 * U.uCarga.value;
    this.luz.color.copy(this.colorBajo).lerp(this.colorLleno, Math.min(1, c * 2));
    this.linterna.userData.cristal.material.emissiveIntensity = 1.2 * U.uCarga.value;
  }

  texto() { return `Linterna: ${Math.round(this.carga * 100)} %${this.girando > 0.3 ? ' · cargando' : ''}`; }
}
