// La cuerda de tender de Pilar, cruzando el pasillo a 1,9 m con cinco pinzas de madera.
// Una foto mojada colgada se seca sola en 60 s y sin ruido; sacudirla en la mano tarda 10 s pero suena a papel.
import * as THREE from 'three';

export class Cuerda {
  constructor(manos, sonido, informe) {
    this.manos = manos; this.sonido = sonido; this.informe = informe;
    this.grupo = new THREE.Group();
    this.pinzas = [];
    manos.zona(obj => {
      if (!obj.userData.esFoto || !this.grupo.parent || !this.grupo.visible) return false;
      const p = obj.getWorldPosition(new THREE.Vector3());
      let mejor = null, dm = 0.16;
      for (const z of this.pinzas) { if (z.foto) continue; const d = z.obj.getWorldPosition(new THREE.Vector3()).distanceTo(p); if (d < dm) { dm = d; mejor = z; } }
      if (!mejor) return false;
      this.colgar(obj, mejor); return true;
    });
  }

  // a, b: extremos (mundo) a la altura de la cuerda
  construir(a, b) {
    this.grupo.clear(); this.pinzas = [];
    const pts = [];
    for (let i = 0; i <= 24; i++) { const t = i / 24; const q = a.clone().lerp(b, t); q.y -= Math.sin(Math.PI * t) * 0.07; pts.push(q); }
    const tubo = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.0028, 5), new THREE.MeshStandardMaterial({ color: 0xbdb5a3, roughness: 0.9 }));
    this.grupo.add(tubo);
    // los clavos en la pared
    for (const q of [a, b]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.03, 6), new THREE.MeshStandardMaterial({ color: 0x55504a, metalness: 0.8, roughness: 0.5 })); c.position.copy(q); this.grupo.add(c); }
    const dir = b.clone().sub(a).setY(0).normalize(), ang = Math.atan2(dir.x, dir.z);
    const madera = new THREE.MeshStandardMaterial({ color: 0x9a7650, roughness: 0.8 });
    const muelle = new THREE.MeshStandardMaterial({ color: 0x8a8a86, metalness: 0.9, roughness: 0.35 });
    for (const t of [0.22, 0.36, 0.5, 0.64, 0.78]) {
      const q = pts[Math.round(t * 24)];
      const pinza = new THREE.Group();
      for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.0045, 0.072, 0.01), madera); m.position.x = s * 0.0026; pinza.add(m); }
      const anillo = new THREE.Mesh(new THREE.TorusGeometry(0.004, 0.0012, 5, 10), muelle); anillo.rotation.y = Math.PI / 2; anillo.position.y = 0.006; pinza.add(anillo);
      pinza.position.copy(q).add(new THREE.Vector3(0, -0.022, 0));
      pinza.rotation.y = ang + Math.PI / 2; pinza.rotation.z = (Math.random() - 0.5) * 0.25;
      this.grupo.add(pinza);
      this.pinzas.push({ obj: pinza, foto: null });
    }
    this.grupo.traverse(o => { if (o.isMesh) o.castShadow = true; });
    this.grupo.userData.nombre = 'cuerda';
    return this.grupo;
  }

  colgar(foto, z) {
    z.obj.attach(foto);
    foto.position.set(0, -0.085, 0); foto.rotation.set(0, Math.PI / 2, Math.PI); // cuelga de un pico, boca hacia el pasillo
    z.foto = foto; foto.userData.enCuerda = { cuerda: this, pinza: z };
    this.sonido?.sonar('pinza', z.obj.getWorldPosition(new THREE.Vector3()), { vol: 0.5 });
    this.informe.log(`Foto colgada en la cuerda (mojada ${Math.round(Math.min(1, foto.userData.estado.mojada) * 100)} %)`);
  }
  descolgar(foto) {
    const e = foto.userData.enCuerda; if (!e) return;
    e.pinza.foto = null; foto.userData.enCuerda = null;
    this.sonido?.sonar('pinza', e.pinza.obj.getWorldPosition(new THREE.Vector3()), { vol: 0.4, tono: 1.2 });
  }

  actualizar(t, dt) {
    for (const z of this.pinzas) {
      if (!z.foto) continue;
      const e = z.foto.userData.estado;
      const antes = e.mojada;
      e.mojada = Math.max(0, e.mojada - dt / 60 * 1.2);
      z.foto.rotation.z = Math.PI + Math.sin(t * 0.7 + z.obj.id) * 0.04; // se mece con el aire
      if (antes > 0 && e.mojada === 0) this.informe.log('Una foto se ha secado en la cuerda');
    }
  }
}
