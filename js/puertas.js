// Umbrales marcados con tiza (puertas, ventanas, la cruz del grifo).
// Las puertas y ventanas abren un hueco en las paredes escaneadas: el velo y los oclusores no se dibujan
// dentro del hueco, así que a través de una puerta real se ve la oscuridad de la habitación de al lado
// y lo que haya en ella (el Largo, por ejemplo).
import * as THREE from 'three';

export const MAX_HUECOS = 12;

// Uniformes compartidos: centro, eje horizontal, normal y medias medidas de cada hueco.
export const UH = {
  uHC: { value: Array.from({ length: MAX_HUECOS }, () => new THREE.Vector3()) },
  uHX: { value: Array.from({ length: MAX_HUECOS }, () => new THREE.Vector3(1, 0, 0)) },
  uHN: { value: Array.from({ length: MAX_HUECOS }, () => new THREE.Vector3(0, 0, 1)) },
  uHM: { value: Array.from({ length: MAX_HUECOS }, () => new THREE.Vector2()) },
  uNH: { value: 0 },
};

// Trozo de GLSL: devuelve true si el punto del mundo P cae dentro de un hueco (a menos de 25 cm de su pared).
export const GLSL_HUECOS = /* glsl */`
uniform vec3 uHC[${MAX_HUECOS}]; uniform vec3 uHX[${MAX_HUECOS}]; uniform vec3 uHN[${MAX_HUECOS}];
uniform vec2 uHM[${MAX_HUECOS}]; uniform int uNH;
bool enHueco(vec3 P){
  for (int i = 0; i < ${MAX_HUECOS}; i++) {
    if (i >= uNH) break;
    vec3 d = P - uHC[i];
    if (abs(dot(d, uHN[i])) < 0.25 && abs(dot(d, uHX[i])) < uHM[i].x && abs(d.y) < uHM[i].y) return true;
  }
  return false;
}`;

// Un umbral: tipo 'puerta' | 'ventana' | 'cruz', con su marco en el mundo.
// c = centro del hueco; x = eje horizontal de la pared; n = normal de la pared; ancho y alto del hueco; suelo = y de abajo.
export class Umbral {
  constructor(tipo, c, x, n, ancho, alto, abajo) {
    this.tipo = tipo; this.c = c; this.x = x; this.n = n;
    this.ancho = ancho; this.alto = alto; this.abajo = abajo;
    this.id = Umbral.siguiente++;
  }
  get arriba() { return this.abajo + this.alto; }
  // pie del umbral en el suelo (para rutas)
  pie() { return new THREE.Vector3(this.c.x, 0, this.c.z); }
  // lado del umbral en el que está un punto: +1 si está hacia la normal
  lado(p) { return Math.sign(new THREE.Vector3().subVectors(p, this.c).dot(this.n)) || 1; }
  texto() { return `${this.tipo} #${this.id} · ${this.ancho.toFixed(2)}×${this.alto.toFixed(2)} m · centro (${this.c.x.toFixed(1)}, ${this.c.y.toFixed(1)}, ${this.c.z.toFixed(1)})`; }
}
Umbral.siguiente = 1;

// Vuelca los huecos (puertas y ventanas) a los uniformes. Se encoge un poco: la tiza va sobre el marco, no dentro.
export function publicarHuecos(umbrales) {
  let i = 0;
  for (const u of umbrales) {
    if (u.tipo === 'cruz' || i >= MAX_HUECOS) continue;
    UH.uHC.value[i].copy(u.c);
    UH.uHX.value[i].copy(u.x);
    UH.uHN.value[i].copy(u.n);
    UH.uHM.value[i].set(Math.max(0.15, u.ancho / 2 - 0.04), Math.max(0.15, u.alto / 2 - 0.03));
    i++;
  }
  UH.uNH.value = i;
}
