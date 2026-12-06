// Cámara instantánea: dispara con flash, reconstruye la foto con la geometría escaneada
// (en el navegador no hay imagen de las cámaras) y la revela en la mano en unos 20 s.
import * as THREE from 'three';
import { U } from './velo.js';

const LADO = 512, REVELADO = 20;

const FRAG_PELICULA = /* glsl */`
uniform sampler2D uImg; uniform float uRev; uniform float uSemilla; uniform float uLuz;
varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + uSemilla) * 43758.5453); }
float ruido(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
void main(){
  vec2 uv = vUv;
  // desenfoque leve: el plástico de la lente no es bueno
  vec2 px = vec2(1.6/512.0);
  vec3 c = texture2D(uImg, uv).rgb * 0.4
         + (texture2D(uImg, uv+vec2(px.x,0.)).rgb + texture2D(uImg, uv-vec2(px.x,0.)).rgb
         +  texture2D(uImg, uv+vec2(0.,px.y)).rgb + texture2D(uImg, uv-vec2(0.,px.y)).rgb) * 0.15;
  // respuesta de película instantánea: negros lavados, altas quemadas, dominante cian-verde en sombras
  float l = dot(c, vec3(0.299,0.587,0.114));
  c = mix(vec3(l), c, 0.72);
  c = pow(c, vec3(0.85)) * 1.25;
  c = mix(c, c * vec3(0.86, 0.98, 1.02), 1.0 - smoothstep(0.0, 0.5, l));
  c = mix(c, c * vec3(1.08, 1.0, 0.86), smoothstep(0.5, 1.0, l));
  c = c * 0.92 + vec3(0.045, 0.05, 0.06);
  // viñeteado y grano grueso
  float r = distance(uv, vec2(0.5));
  c *= 1.0 - smoothstep(0.32, 0.75, r) * 0.65;
  c += (hash(floor(uv*340.0)) - 0.5) * 0.09;
  // borde químico irregular
  float borde = smoothstep(0.0, 0.035 + ruido(uv*18.0)*0.03, min(min(uv.x,1.0-uv.x), min(uv.y,1.0-uv.y)));
  c = mix(vec3(0.12,0.09,0.06), c, borde);
  // revelado: sube desde marrón oscuro, primero las formas y por último el color
  vec3 base = vec3(0.17, 0.12, 0.085);
  float forma = smoothstep(0.0, 0.7, uRev);
  float color = smoothstep(0.45, 1.0, uRev);
  vec3 gris = vec3(dot(c, vec3(0.333)));
  vec3 img = mix(gris * vec3(0.9,0.85,0.75), c, color);
  gl_FragColor = vec4(mix(base, img, forma) * uLuz, 1.0);
  #include <colorspace_fragment>
}`;

export class Camara {
  constructor(renderer, scene, casa) {
    this.renderer = renderer; this.scene = scene; this.casa = casa;
    this.cam = new THREE.PerspectiveCamera(52, 1, 0.05, 30);
    this.flash = new THREE.PointLight(0xfff6ea, 0, 12, 2);
    this.flash.castShadow = false;
    this.cam.add(this.flash);
    scene.add(this.cam);
    this.fotos = [];
    this.flashHasta = 0;
    this.quedan = 10;
    this.luzMin = 0; // luz mínima de la foto; en el ordenador se sube porque no hay mano que la ilumine
  }

  // origen: Object3D con la pose del mando (mira hacia -Z)
  disparar(origen, t) {
    if (this.quedan <= 0) return null;
    this.quedan--;
    origen.updateMatrixWorld();
    origen.getWorldPosition(this.cam.position);
    origen.getWorldQuaternion(this.cam.quaternion);
    this.cam.updateMatrixWorld();

    const rt = new THREE.WebGLRenderTarget(LADO, LADO, { colorSpace: THREE.SRGBColorSpace }); // sin MSAA: con isXRRenderTarget sale vacío
    rt.isXRRenderTarget = true; // evita compilar otra variante de cada shader (tirón en Quest)
    const r = this.renderer, xrOn = r.xr.enabled, fondo = this.scene.background;
    const ocultos = [];
    const solo = []; // lo que solo ve la película (el Largo dormido en su umbral)
    this.scene.traverse(o => {
      if (o.userData.noEnFoto && o.visible) { o.visible = false; ocultos.push(o); }
      else if (o.userData.soloEnFoto && !o.visible) { o.visible = true; solo.push(o); }
    });
    this.antes?.(this.cam.position);
    this.casa.modoFoto(true);
    this.flash.intensity = 3.2;
    this.scene.background = new THREE.Color(0x000000);
    r.xr.enabled = false;
    r.setRenderTarget(rt);
    r.render(this.scene, this.cam);
    r.setRenderTarget(null);
    r.xr.enabled = xrOn;
    this.scene.background = fondo;
    this.flash.intensity = 0;
    this.casa.modoFoto(false);
    this.despues?.();
    ocultos.forEach(o => (o.visible = true));
    solo.forEach(o => (o.visible = false));
    this.alDisparar?.(this.cam.position.clone(), solo.length > 0);

    // el flash también ilumina la casa real un instante
    U.uFlashPos.value.copy(this.cam.position);
    this.flashHasta = t + 0.09;

    const foto = crearPolaroid(rt.texture);
    foto.userData.rt = rt;
    foto.userData.t0 = t;
    this.fotos.push(foto);
    if (this.fotos.length > 4) { const vieja = this.fotos.shift(); vieja.removeFromParent(); vieja.userData.rt.dispose(); }
    return foto;
  }

  actualizar(t) {
    U.uFlash.value = t < this.flashHasta ? 1 : 0;
    for (const f of this.fotos) {
      const u = f.userData.img.material.uniforms;
      u.uRev.value = Math.min(1, (t - f.userData.t0) / REVELADO);
      u.uLuz.value = Math.max(this.luzMin, luzEn(f.getWorldPosition(_p)));
    }
  }
}

// La foto no brilla sola: se ve si le da la linterna (misma cuenta que el velo).
const _p = new THREE.Vector3(), _l = new THREE.Vector3();
function luzEn(p) {
  _l.subVectors(p, U.uLuzPos.value);
  const d = _l.length(); _l.divideScalar(Math.max(d, 1e-4));
  const c = _l.dot(U.uLuzDir.value);
  const x = Math.max(0, Math.min(1, (c - U.uCosOut.value) / (U.uCosIn.value - U.uCosOut.value)));
  const cono = x * x * (3 - 2 * x);
  return Math.min(1.3, 0.05 + 1.8 * cono * U.uCarga.value / (1 + 0.32 * d * d) + U.uFlash.value);
}

// Polaroid: marco blanco 88×107 mm, imagen 79×79 mm.
function crearPolaroid(tex) {
  const g = new THREE.Group();
  const marco = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.107, 0.0012), new THREE.MeshStandardMaterial({ color: 0xece8de, roughness: 0.75 }));
  marco.castShadow = true;
  const img = new THREE.Mesh(new THREE.PlaneGeometry(0.079, 0.079), new THREE.ShaderMaterial({
    uniforms: { uImg: { value: tex }, uRev: { value: 0 }, uLuz: { value: 1 }, uSemilla: { value: Math.random() * 100 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: FRAG_PELICULA,
  }));
  img.position.set(0, 0.0095, 0.0007);
  g.add(marco, img);
  g.userData.img = img;
  g.userData.noEnFoto = true;
  return g;
}
