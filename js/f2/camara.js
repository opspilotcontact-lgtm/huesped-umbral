// La cámara instantánea de Pilar, como objeto: se coge, se acerca a la cara para mirar por el visor
// (la película ve lo que el ojo no: el Largo dormido aparece en negativo), se espera el pitido de carga
// y se dispara con el gatillo. La foto sale por delante con el motor y cuelga hasta que tiras de ella.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const CARGA = 4;   // segundos del flash para cargar

const FRAG_VISOR = /* glsl */`
uniform sampler2D uImg; uniform float uT; varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
void main(){
  vec2 c = vUv - 0.5;
  float r = length(c * vec2(1.0, 1.25));
  if (r > 0.5) discard;
  vec3 img = texture2D(uImg, vUv).rgb;
  float l = dot(img, vec3(0.3, 0.59, 0.11));
  // negativo naranja, como el de la película: lo claro se ve oscuro
  vec3 neg = mix(vec3(0.9, 0.55, 0.3), vec3(0.05, 0.04, 0.06), smoothstep(0.02, 0.5, l));
  neg += (hash(vUv * 300.0 + uT) - 0.5) * 0.08;
  float vin = 1.0 - smoothstep(0.32, 0.5, r);
  // marcas del visor
  float marco = step(0.36, abs(c.x)) * step(abs(c.y), 0.012) + step(0.28, abs(c.y)) * step(abs(c.x), 0.012);
  gl_FragColor = vec4(mix(neg * vin, vec3(0.75, 0.7, 0.6), marco * 0.6), 1.0);
  #include <colorspace_fragment>
}`;

export class CamaraFisica {
  constructor({ scene, manos, camara, sonido, informe, cabeza }) {
    this.scene = scene; this.manos = manos; this.camara = camara; this.sonido = sonido; this.informe = informe;
    this.cabeza = cabeza;  // el Object3D de la cabeza (al que se pega el visor)
    this.carga = 1; this.cargando = false; this.forzarVisor = false;
    this.grupo = this.modelar();
    manos.registrar(this.grupo, { radio: 0.08, pos: [0.01, -0.01, -0.05], rot: [0.1, -0.15, 0.03], balanceo: 0.3, usar: (m, on, t) => on && this.disparar(t) });
    this.rtVisor = new THREE.WebGLRenderTarget(256, 256, { colorSpace: THREE.SRGBColorSpace }); this.rtVisor.isXRRenderTarget = true;
    this.visor = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.048), new THREE.ShaderMaterial({
      uniforms: { uImg: { value: this.rtVisor.texture }, uT: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: FRAG_VISOR, depthTest: false, depthWrite: false,
    }));
    this.visor.renderOrder = 70; this.visor.position.set(0, 0, -0.07); this.visor.visible = false;
    this.visor.userData.noEnFoto = true;
    cabeza.add(this.visor);
    this.expulsando = null;
    this.alFoto = null;
  }

  modelar() {
    const g = new THREE.Group();
    const negro = new THREE.MeshStandardMaterial({ color: 0x1a1817, roughness: 0.55 });
    const crema = new THREE.MeshStandardMaterial({ color: 0xd9d0bd, roughness: 0.6 });
    const cuerpo = new THREE.Mesh(new RoundedBoxGeometry(0.15, 0.1, 0.12, 4, 0.012), negro);
    const frente = new THREE.Mesh(new RoundedBoxGeometry(0.15, 0.04, 0.125, 3, 0.01), crema); frente.position.set(0, -0.025, 0.002);
    const lente = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.027, 0.022, 28), negro); lente.rotation.x = Math.PI / 2; lente.position.set(-0.02, 0.008, -0.069);
    const cristal = new THREE.Mesh(new THREE.CircleGeometry(0.018, 24), new THREE.MeshStandardMaterial({ color: 0x0a0c10, roughness: 0.05, metalness: 0.6 })); cristal.position.set(-0.02, 0.008, -0.0805); cristal.rotation.y = Math.PI;
    const flash = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.018), new THREE.MeshStandardMaterial({ color: 0xe8e4d8, emissive: 0xfff6e0, emissiveIntensity: 0, roughness: 0.2 })); flash.position.set(0.04, 0.03, -0.0605); flash.rotation.y = Math.PI;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.016, 0.02), negro); visor.position.set(0.045, 0.035, 0.06);
    const boton = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.005, 14), new THREE.MeshStandardMaterial({ color: 0xb8312f, roughness: 0.4 })); boton.position.set(0.05, 0.052, -0.02);
    const ranura = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.003, 0.004), new THREE.MeshStandardMaterial({ color: 0x050505 })); ranura.position.set(0, -0.043, -0.062);
    const luzCarga = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 8, 6), new THREE.MeshStandardMaterial({ color: 0x103010, emissive: 0x30ff50, emissiveIntensity: 0 })); luzCarga.position.set(0.035, 0.035, 0.061);
    // correa con la letra de Pilar
    const c = document.createElement('canvas'); c.width = 256; c.height = 32;
    const x = c.getContext('2d'); x.fillStyle = '#6b4a2e'; x.fillRect(0, 0, 256, 32); x.fillStyle = '#f0e6d0'; x.font = 'italic 20px Georgia'; x.fillText('PILAR · agua y sal', 30, 22);
    const tc = new THREE.CanvasTexture(c); tc.colorSpace = THREE.SRGBColorSpace;
    const correa = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.014), new THREE.MeshStandardMaterial({ map: tc, roughness: 0.9, side: THREE.DoubleSide })); correa.position.set(0, 0.0, 0.0605);
    g.add(cuerpo, frente, lente, cristal, flash, visor, boton, ranura, luzCarga, correa);
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    this.objetivo = new THREE.Object3D(); this.objetivo.position.set(-0.02, 0.008, -0.09); g.add(this.objetivo);
    this.ojoVisor = new THREE.Object3D(); this.ojoVisor.position.set(0.045, 0.035, 0.075); g.add(this.ojoVisor);
    this.salida = new THREE.Object3D(); this.salida.position.set(0, -0.043, -0.065); g.add(this.salida);
    this.luzCarga = luzCarga; this.flashMesh = flash;
    g.userData.nombre = 'cámara';
    return g;
  }

  disparar(t) {
    if (this.expulsando) return;
    if (this.carga < 1) { this.sonido?.sonar('pinza', this.grupo.getWorldPosition(new THREE.Vector3()), { vol: 0.25, tono: 1.6 }); return; }
    const foto = this.camara.disparar(this.objetivo, t, { dosCapas: true });
    const pos = this.grupo.getWorldPosition(new THREE.Vector3());
    if (!foto) { this.informe.log('Cargador vacío'); this.sonido?.sonar('pinza', pos, { vol: 0.3, tono: 0.7 }); return; }
    this.sonido?.sonar('disparo', pos, { vol: 0.9, alcance: 1.5 });
    this.flashMesh.material.emissiveIntensity = 4;
    this.carga = 0; this.cargando = false;
    this.expulsar(foto, t);
    this.informe.log(`Disparo (quedan ${this.camara.quedan}) · ${foto.userData.conLargo ? 'el Largo está en el encuadre' : 'nada en el encuadre'}`);
    this.alFoto?.(foto);
  }

  // sale la foto por la ranura, con el motor
  expulsar(foto, t) {
    this.salida.add(foto);
    foto.position.set(0, 0, 0); foto.rotation.set(-Math.PI / 2, 0, Math.PI);
    foto.userData.esFoto = true;
    this.expulsando = { foto, t0: t };
    setTimeout(() => this.sonido?.sonar('motor', this.grupo.getWorldPosition(new THREE.Vector3()), { vol: 0.7, variante: false }), 150);
  }

  actualizar(t, dt) {
    this.flashMesh.material.emissiveIntensity *= 0.8;
    // el flash recarga con su pitido
    if (this.carga < 1) {
      if (!this.cargando && !this.expulsando) { this.cargando = true; this.sonido?.cargaFlash(this.grupo, CARGA); this.alPitar?.(this.grupo.getWorldPosition(new THREE.Vector3())); }
      if (this.cargando) this.carga = Math.min(1, this.carga + dt / CARGA);
    }
    this.luzCarga.material.emissiveIntensity = this.carga >= 1 ? 1.5 : 0.1;
    // la foto sale en 1,3 s y se queda colgando de la ranura
    if (this.expulsando) {
      const k = Math.min(1, (t - this.expulsando.t0 - 0.15) / 1.2);
      this.expulsando.foto.position.set(0, -0.002, -Math.max(0, k) * 0.085);
      if (this.expulsando.foto.parent !== this.salida) this.expulsando = null; // ya la has cogido
      else if (k >= 1) this.expulsando.listo = true;
    }
    // visor: la cámara pegada a la cara
    const cogida = !!this.grupo.userData.agarre.cogido; // !!: visible = undefined lo pintaría igual
    const ojo = this.cabeza.getWorldPosition(new THREE.Vector3());
    const cerca = cogida && this.ojoVisor.getWorldPosition(new THREE.Vector3()).distanceTo(ojo) < 0.11;
    const on = cogida && (cerca || this.forzarVisor);
    if (on !== this.visor.visible) { this.visor.visible = on; if (on) this.informe.log('Miras por el visor'); }
    if (on) {
      this.visor.material.uniforms.uT.value = t;
      this.camara.renderVista(this.rtVisor, this.objetivo, { conLargo: true, flash: 0.9 });
    }
  }

  texto() { return `Cámara: ${this.carga >= 1 ? 'lista' : 'cargando ' + Math.round(this.carga * 100) + ' %'} · quedan ${this.camara.quedan}`; }
}
