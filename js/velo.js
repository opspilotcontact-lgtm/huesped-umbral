// Velo de oscuridad: tapa la imagen de las cámaras y la linterna abre un cono en él.
// Sobre la geometría escaneada (planos y mallas) el cono se deforma como una linterna real;
// donde no hay geometría, una esfera alrededor de la cabeza hace una aproximación a 2,6 m.
import * as THREE from 'three';
import { UH, GLSL_HUECOS } from './puertas.js';

// Uniformes compartidos por todos los trozos del velo: se actualizan una vez por fotograma.
export const U = {
  uLuzPos: { value: new THREE.Vector3() },
  uLuzDir: { value: new THREE.Vector3(0, 0, -1) },
  uLuzDer: { value: new THREE.Vector3(1, 0, 0) },
  uLuzArr: { value: new THREE.Vector3(0, 1, 0) },
  uCosIn: { value: Math.cos(0.18) },
  uCosOut: { value: Math.cos(0.42) },
  uTanOut: { value: Math.tan(0.42) },
  uCarga: { value: 1 },        // 0..1, la linterna se apaga
  uOscuridad: { value: 0.88 }, // opacidad máxima del velo
  uFlash: { value: 0 },        // 1 en el instante del flash de la cámara
  uFlashPos: { value: new THREE.Vector3() },
  uCam: { value: new THREE.Vector3() },
  uTiempo: { value: 0 },
  uCookie: { value: null },
};

// Textura de proyección de una linterna barata de 1986: punto caliente descentrado, anillos y borde amarillento.
export function crearCookie() {
  const n = 256, c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d'), img = g.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = (x / (n - 1)) * 2 - 1, v = (y / (n - 1)) * 2 - 1;
    const r = Math.hypot(u, v), rh = Math.hypot(u - 0.07, v + 0.05);
    let k = Math.exp(-rh * rh * 9) * 0.7 + 0.42;          // punto caliente desplazado
    k *= 0.9 + 0.1 * Math.cos(r * 38);                       // anillos del reflector
    k *= 0.85 + 0.15 * Math.cos(r * 11 + 0.6);
    k *= 1 - smooth(0.78, 1.0, r);                           // borde del haz
    k += 0.12 * Math.exp(-((r - 0.86) ** 2) * 160);          // anillo exterior más claro
    const val = Math.max(0, Math.min(1, k)), i = (y * n + x) * 4;
    img.data[i] = val * 255; img.data[i + 1] = val * 240; img.data[i + 2] = val * 205; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function smooth(a, b, x) { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

const VERT = /* glsl */`
varying vec3 vMundo; varying vec3 vNormal;
void main(){
  vec4 w = modelMatrix * vec4(position,1.0);
  vMundo = w.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = /* glsl */`
${GLSL_HUECOS}
uniform vec3 uLuzPos, uLuzDir, uLuzDer, uLuzArr, uCam, uFlashPos;
uniform float uCosIn, uCosOut, uTanOut, uCarga, uOscuridad, uFlash, uTiempo;
uniform sampler2D uCookie;
uniform float uEsfera;
varying vec3 vMundo; varying vec3 vNormal;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
void main(){
  vec3 P = vMundo;
  // por el hueco de una puerta marcada se ve la oscuridad de la habitación de al lado
  if (uEsfera < 0.5 && enHueco(vMundo)) discard;
  if (uEsfera > 0.5) P = uCam + normalize(vMundo - uCam) * 2.6;
  vec3 L = P - uLuzPos; float d = length(L); vec3 l = L / max(d, 1e-4);
  float c = dot(l, uLuzDir);
  float cono = smoothstep(uCosOut, uCosIn, c);
  vec3 lp = l / max(c, 0.2);
  vec2 uv = vec2(dot(lp, uLuzDer), dot(lp, uLuzArr)) / uTanOut * 0.5 + 0.5;
  float ck = texture2D(uCookie, uv).r;
  float atten = 1.0 / (1.0 + 0.32 * d * d);
  float incid = uEsfera > 0.5 ? 1.0 : clamp(abs(dot(normalize(vNormal), -l)) * 1.2 + 0.15, 0.0, 1.0);
  float luz = clamp(cono * ck * atten * incid * uCarga * 2.4, 0.0, 1.0);
  // flash de la cámara: ilumina todo lo cercano durante un instante
  float df = distance(P, uFlashPos);
  luz = max(luz, uFlash * clamp(1.6 / (1.0 + df * df * 0.5), 0.0, 1.0));
  float a = uOscuridad * (1.0 - luz);
  // seguridad: cerca de la cabeza el velo se abre para no chocar con nada
  if (uEsfera < 0.5) a *= smoothstep(0.25, 0.6, distance(vMundo, uCam));
  // grano de cámara con poca luz
  a = clamp(a + (hash(gl_FragCoord.xy + fract(uTiempo) * 61.0) - 0.5) * 0.035, 0.0, 1.0);
  // tinte cálido de la bombilla dentro del haz
  float tinte = luz * 0.09 * uCarga;
  float al = clamp(a + tinte, 0.0, 1.0);
  vec3 col = vec3(1.0, 0.78, 0.5) * (tinte / max(al, 1e-4));
  gl_FragColor = vec4(col, al);
}`;

export function materialVelo(esfera = false) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, ...UH, uEsfera: { value: esfera ? 1 : 0 } },
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: !esfera,
    side: esfera ? THREE.BackSide : THREE.DoubleSide,
  });
}

export function crearEsferaVelo() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(40, 48, 24), materialVelo(true));
  m.renderOrder = 30;
  m.frustumCulled = false;
  return m;
}

// Copia la pose de la linterna a los uniformes.
const _q = new THREE.Quaternion();
export function actualizarLuz(obj, cam, t) {
  obj.getWorldPosition(U.uLuzPos.value);
  obj.getWorldQuaternion(_q);
  U.uLuzDir.value.set(0, 0, -1).applyQuaternion(_q);
  U.uLuzDer.value.set(1, 0, 0).applyQuaternion(_q);
  U.uLuzArr.value.set(0, 1, 0).applyQuaternion(_q);
  cam.getWorldPosition(U.uCam.value);
  U.uTiempo.value = t;
}
