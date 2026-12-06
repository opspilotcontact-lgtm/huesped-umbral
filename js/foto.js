// Cámara instantánea: dispara con flash, reconstruye la foto con la geometría escaneada y la revela en la mano en
// unos 20 s. Si hay imagen real de las cámaras de las gafas (f2/pasarela.js), la foto es esa imagen con la oscuridad
// del juego, la luz de la linterna y el flash, y encima solo lo del juego (el Largo, la tiza, la sal…).
import * as THREE from 'three';
import { U } from './velo.js';

const LADO = 512, REVELADO = 20;

const FRAG_PELICULA = /* glsl */`
uniform sampler2D uImg; uniform sampler2D uImgSal; uniform float uRev; uniform float uSemilla; uniform float uLuz;
uniform float uSal; uniform float uManchas; uniform float uMojada; uniform float uDosCapas;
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
  // segunda capa: lo que solo saca el agua con sal. Sube despacio y las manchas de mecer a lo bruto se la comen
  if (uDosCapas > 0.5) {
    vec3 cs = texture2D(uImgSal, uv).rgb * 0.4
           + (texture2D(uImgSal, uv+vec2(px.x,0.)).rgb + texture2D(uImgSal, uv-vec2(px.x,0.)).rgb
           +  texture2D(uImgSal, uv+vec2(0.,px.y)).rgb + texture2D(uImgSal, uv-vec2(0.,px.y)).rgb) * 0.15;
    float nm = ruido(uv * 5.0 + uSemilla) * 0.7 + ruido(uv * 13.0) * 0.3;
    float mancha = 1.0 - clamp(uManchas * 1.6, 0.0, 1.0) * (1.0 - smoothstep(0.3, 0.55, nm));
    float sube = smoothstep(0.0, 1.0, uSal) * mancha;
    c = mix(c, cs, sube);
    // donde hay mancha, la emulsión se corre: más clara y con borde
    c = mix(c, vec3(0.62, 0.58, 0.5), (1.0 - mancha) * uManchas * 0.55);
  }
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
  vec3 fin = mix(base, img, forma);
  // mojada: más oscura y con un brillo que se mueve
  fin = mix(fin, fin * 0.82 + vec3(0.05) * smoothstep(0.6, 1.0, sin((uv.x + uv.y) * 9.0 + uSemilla)), uMojada);
  gl_FragColor = vec4(fin * uLuz, 1.0);
  #include <colorspace_fragment>
}`;

// Foto real: imagen de las gafas oscurecida como la ve el jugador a través del velo, más la capa del juego.
// uLuz = render de la casa gris con la linterna y el flash (alfa 0 donde no hay geometría escaneada: ahí la luz
// se calcula como el velo de la esfera, a 2,6 m). uObj = solo lo del juego, fondo transparente, tapado por las paredes.
// Todo en el mismo espacio que guardan los render targets (sRGB sin descodificar), como el resto de la película.
const FRAG_REAL = /* glsl */`
uniform sampler2D uReal, uLuz, uObj, uCookie;
uniform float uOscuridad, uAlbedo, uFlash, uTan, uCosIn, uCosOut, uTanOut, uCarga;
uniform vec3 uCamPos, uLuzPos, uLuzDir, uLuzDer, uLuzArr;
uniform mat3 uCamRot;
varying vec2 vUv;
void main(){
  vec3 real = texture2D(uReal, vUv).rgb;
  vec4 lz = texture2D(uLuz, vUv);
  float luz;
  if (lz.a > 0.5) luz = dot(lz.rgb, vec3(0.299, 0.587, 0.114)) / uAlbedo;
  else {
    vec3 P = uCamPos + normalize(uCamRot * vec3((vUv * 2.0 - 1.0) * uTan, -1.0)) * 2.6;
    vec3 L = P - uLuzPos; float d = length(L); vec3 l = L / max(d, 1e-4);
    float c = dot(l, uLuzDir);
    vec3 lp = l / max(c, 0.2);
    float ck = texture2D(uCookie, vec2(dot(lp, uLuzDer), dot(lp, uLuzArr)) / uTanOut * 0.5 + 0.5).r;
    luz = smoothstep(uCosOut, uCosIn, c) * ck * uCarga * 2.4 / (1.0 + 0.32 * d * d);
    luz = max(luz, uFlash * 0.35);
  }
  float l1 = clamp(luz, 0.0, 1.0);
  vec3 col = real * (1.0 - uOscuridad * (1.0 - l1));
  col *= mix(vec3(1.0), vec3(1.07, 0.96, 0.82), l1 * 0.45);               // bombilla cálida
  col = mix(col, vec3(1.0, 0.97, 0.9), clamp(luz - 1.0, 0.0, 1.0) * 0.5); // flash muy cerca: se quema
  vec4 o = texture2D(uObj, vUv);                                           // color ya multiplicado por su alfa
  gl_FragColor = vec4(o.rgb + col * (1.0 - o.a), 1.0);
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
    this.maxFotos = 4;
    this.luzMin = 0; // luz mínima de la foto; en el ordenador se sube porque no hay mano que la ilumine
    this.pasarela = null; // f2/pasarela.js: imagen real de las gafas (solo en disparar; las fotos de lienzos no la usan)
  }

  // Dibuja lo que ve el objetivo en rt. conLargo: lo que solo ve la película (el Largo dormido) sale o no.
  // transparente: fondo con alfa 0 · soloProfundidad: la casa gris tapa pero no se pinta (capa del juego).
  renderVista(rt, origen, { conLargo = true, flash = 3.2, transparente = false, soloProfundidad = false } = {}) {
    origen.updateMatrixWorld();
    origen.getWorldPosition(this.cam.position);
    origen.getWorldQuaternion(this.cam.quaternion);
    this.cam.updateMatrixWorld();
    const r = this.renderer, xrOn = r.xr.enabled, fondo = this.scene.background;
    const ocultos = [], solo = [];
    this.scene.traverse(o => {
      if (o.userData.noEnFoto && o.visible) { o.visible = false; ocultos.push(o); }
      else if (conLargo && o.userData.soloEnFoto && !o.visible) { o.visible = true; solo.push(o); }
    });
    if (conLargo) this.antes?.(this.cam.position);
    this.casa.modoFoto(true);
    this.flash.intensity = flash;
    this.scene.background = transparente ? null : new THREE.Color(0x000000);
    const mats = soloProfundidad ? this.materialesCasa() : [];
    mats.forEach(m => (m.colorWrite = false));
    const clearC = transparente ? r.getClearColor(new THREE.Color()) : null, clearA = r.getClearAlpha();
    if (transparente) r.setClearColor(0x000000, 0);
    r.xr.enabled = false;
    const previo = r.getRenderTarget(), sombras = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false; // la sombra de la linterna ya está hecha en este fotograma: no se repite
    r.setRenderTarget(rt);
    r.render(this.scene, this.cam);
    r.setRenderTarget(previo);
    r.shadowMap.autoUpdate = sombras;
    r.xr.enabled = xrOn;
    if (transparente) r.setClearColor(clearC, clearA);
    mats.forEach(m => (m.colorWrite = true));
    this.scene.background = fondo;
    this.flash.intensity = 0;
    this.casa.modoFoto(false);
    if (conLargo) this.despues?.();
    ocultos.forEach(o => (o.visible = true));
    solo.forEach(o => (o.visible = false));
    return solo.length > 0;
  }

  // origen: Object3D con la pose del mando o del objetivo (mira hacia -Z).
  // dosCapas: la foto sale con tu habitación normal y el Largo solo aparece al revelarla en agua con sal (F2).
  disparar(origen, t, { dosCapas = false } = {}) {
    if (this.quedan <= 0) return null;
    this.quedan--;
    const nuevoRT = () => { const rt = new THREE.WebGLRenderTarget(LADO, LADO, { colorSpace: THREE.SRGBColorSpace }); rt.isXRRenderTarget = true; return rt; }; // sin MSAA: con isXRRenderTarget sale vacío
    const rt = nuevoRT();
    let rtSal = null, conLargo;
    const real = this.pasarela?.fotograma(origen) || null;
    if (real) {
      // foto real: una pasada de luz (casa gris) y la capa del juego por cada capa de la foto
      this.prepararReal(real);
      this.renderVista(this.rtLuz, origen, { conLargo: false, transparente: true });
      const capa = (destino, cl) => {
        const hay = this.renderVista(this.rtObj, origen, { conLargo: cl, transparente: true, soloProfundidad: true });
        this.componer(destino);
        return hay;
      };
      if (dosCapas) { capa(rt, false); rtSal = nuevoRT(); conLargo = capa(rtSal, true); }
      else conLargo = capa(rt, true);
    } else if (dosCapas) {
      this.renderVista(rt, origen, { conLargo: false });
      rtSal = nuevoRT();
      conLargo = this.renderVista(rtSal, origen, { conLargo: true });
    } else conLargo = this.renderVista(rt, origen, { conLargo: true });
    this.alDisparar?.(this.cam.position.clone(), conLargo);

    // el flash también ilumina la casa real un instante
    U.uFlashPos.value.copy(this.cam.position);
    this.flashHasta = t + 0.09;

    const foto = crearPolaroid(rt.texture, rtSal?.texture);
    foto.userData.rt = rt; foto.userData.rtSal = rtSal;
    foto.userData.t0 = t;
    foto.userData.conLargo = conLargo;
    foto.userData.dosCapas = dosCapas;
    foto.userData.real = !!real;
    foto.userData.estado = { sal: 0, manchas: 0, mojada: 0 };
    this.fotos.push(foto);
    if (this.fotos.length > this.maxFotos) { const vieja = this.fotos.shift(); vieja.removeFromParent(); vieja.userData.rt.dispose(); vieja.userData.rtSal?.dispose(); vieja.userData.alBorrar?.(); }
    return foto;
  }

  // Materiales de la casa gris de las fotos (para pintarla solo en profundidad).
  materialesCasa() {
    const s = new Set();
    for (const t of this.casa.trozos?.values?.() || []) { const m = t.grupo?.userData?.foto?.material; if (m) s.add(m); }
    return [...s];
  }

  // Lo que necesita la foto real (una vez): render targets de luz y de juego, textura del fotograma y el cuadro de componer.
  prepararReal(lienzo) {
    if (!this.rtLuz) {
      const nuevo = () => { const rt = new THREE.WebGLRenderTarget(LADO, LADO, { colorSpace: THREE.SRGBColorSpace }); rt.isXRRenderTarget = true; return rt; };
      this.rtLuz = nuevo(); this.rtObj = nuevo();
      this.texReal = new THREE.CanvasTexture(lienzo); this.texReal.colorSpace = THREE.NoColorSpace; // sin descodificar, como los render targets
      this.matReal = new THREE.ShaderMaterial({
        uniforms: {
          uReal: { value: this.texReal }, uLuz: { value: this.rtLuz.texture }, uObj: { value: this.rtObj.texture },
          uAlbedo: { value: 0.62 }, uFlash: { value: 1 }, uTan: { value: Math.tan(THREE.MathUtils.degToRad(this.cam.fov / 2)) },
          uCamPos: { value: new THREE.Vector3() }, uCamRot: { value: new THREE.Matrix3() },
          uOscuridad: U.uOscuridad, uCookie: U.uCookie, uCosIn: U.uCosIn, uCosOut: U.uCosOut, uTanOut: U.uTanOut, uCarga: U.uCarga,
          uLuzPos: U.uLuzPos, uLuzDir: U.uLuzDir, uLuzDer: U.uLuzDer, uLuzArr: U.uLuzArr,
        },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: FRAG_REAL, depthTest: false, depthWrite: false,
      });
      this.escenaReal = new THREE.Scene();
      const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.matReal); q.frustumCulled = false;
      this.escenaReal.add(q);
      this.camReal = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    }
    if (this.texReal.image !== lienzo) this.texReal.image = lienzo;
    this.texReal.needsUpdate = true;
  }

  // Junta fotograma real, luz y capa del juego en destino, tras las pasadas de renderVista (disparar siempre lleva flash).
  componer(destino) {
    const u = this.matReal.uniforms;
    u.uCamPos.value.copy(this.cam.position);
    u.uCamRot.value.setFromMatrix4(this.cam.matrixWorld);
    const r = this.renderer, xrOn = r.xr.enabled, previo = r.getRenderTarget();
    r.xr.enabled = false;
    r.setRenderTarget(destino);
    r.render(this.escenaReal, this.camReal);
    r.setRenderTarget(previo);
    r.xr.enabled = xrOn;
  }

  // Una foto que no sale del objetivo (la de Pilar, la del cabo suelto): dos lienzos, lo normal y lo que sube con sal
  fotoDeLienzos(normal, conSal, t, { conLargo = true } = {}) {
    const tx = c => { const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; return x; };
    const foto = crearPolaroid(tx(normal), conSal ? tx(conSal) : null);
    foto.userData.rt = { dispose() {} }; foto.userData.t0 = t; foto.userData.conLargo = conLargo; foto.userData.dosCapas = !!conSal;
    foto.userData.estado = { sal: 0, manchas: 0, mojada: 0 };
    this.fotos.push(foto);
    return foto;
  }

  actualizar(t) {
    U.uFlash.value = t < this.flashHasta ? 1 : 0;
    for (const f of this.fotos) {
      const u = f.userData.img.material.uniforms;
      u.uRev.value = Math.min(1, (t - f.userData.t0) / REVELADO);
      u.uLuz.value = Math.max(this.luzMin, luzEn(f.getWorldPosition(_p)));
      const e = f.userData.estado;
      if (e) { u.uSal.value = e.sal; u.uManchas.value = e.manchas; u.uMojada.value = Math.min(1, e.mojada); }
    }
  }
}

// La foto no brilla sola: se ve si le da la linterna (misma cuenta que el velo).
const _p = new THREE.Vector3(), _l = new THREE.Vector3();
export function luzEn(p) {
  _l.subVectors(p, U.uLuzPos.value);
  const d = _l.length(); _l.divideScalar(Math.max(d, 1e-4));
  const c = _l.dot(U.uLuzDir.value);
  const x = Math.max(0, Math.min(1, (c - U.uCosOut.value) / (U.uCosIn.value - U.uCosOut.value)));
  const cono = x * x * (3 - 2 * x);
  return Math.min(1.3, 0.05 + 1.8 * cono * U.uCarga.value / (1 + 0.32 * d * d) + U.uFlash.value);
}

// Polaroid: marco blanco 88×107 mm, imagen 79×79 mm.
export function crearPolaroid(tex, texSal = null) {
  const g = new THREE.Group();
  const marco = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.107, 0.0012), new THREE.MeshStandardMaterial({ color: 0xece8de, roughness: 0.75 }));
  marco.castShadow = true;
  const img = new THREE.Mesh(new THREE.PlaneGeometry(0.079, 0.079), new THREE.ShaderMaterial({
    uniforms: {
      uImg: { value: tex }, uImgSal: { value: texSal || tex }, uDosCapas: { value: texSal ? 1 : 0 },
      uRev: { value: 0 }, uLuz: { value: 1 }, uSemilla: { value: Math.random() * 100 },
      uSal: { value: 0 }, uManchas: { value: 0 }, uMojada: { value: 0 },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: FRAG_PELICULA,
  }));
  img.position.set(0, 0.0095, 0.0007);
  g.add(marco, img);
  g.userData.img = img;
  g.userData.noEnFoto = true;
  return g;
}
