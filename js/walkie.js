// Walkie provisional de banda ciudadana (años 80) y linterna de dinamo.
// Solo para F0: comprobar sombra de contacto sobre la mesa real y la luz de la linterna.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

function texRejilla() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#1c1c1b'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#050505';
  for (let y = 14; y < 256; y += 18) for (let x = 14 + ((y / 18) % 2) * 9; x < 256; x += 18) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function texEtiqueta() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#b9b2a2'; g.fillRect(0, 0, 256, 64);
  g.fillStyle = '#2a2622'; g.font = 'bold 30px Arial Narrow, Arial, sans-serif'; g.fillText('CB-40  ·  27 MHz', 14, 42);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function crearWalkie() {
  const g = new THREE.Group();
  const plastico = new THREE.MeshStandardMaterial({ color: 0x1d1d1c, roughness: 0.58, metalness: 0 });
  const cuerpo = new THREE.Mesh(new RoundedBoxGeometry(0.068, 0.19, 0.042, 4, 0.008), plastico);
  cuerpo.position.y = 0.095;
  const rejilla = new THREE.Mesh(new THREE.PlaneGeometry(0.054, 0.07), new THREE.MeshStandardMaterial({ map: texRejilla(), roughness: 0.8 }));
  rejilla.position.set(0, 0.07, 0.0215);
  const etiqueta = new THREE.Mesh(new THREE.PlaneGeometry(0.054, 0.0135), new THREE.MeshStandardMaterial({ map: texEtiqueta(), roughness: 0.7 }));
  etiqueta.position.set(0, 0.125, 0.0215);
  const metal = new THREE.MeshStandardMaterial({ color: 0xb8b8b4, roughness: 0.25, metalness: 1 });
  const antena = new THREE.Mesh(new THREE.CylinderGeometry(0.0028, 0.004, 0.16, 10), metal);
  antena.position.set(0.024, 0.27, -0.006);
  const punta = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 10, 8), metal);
  punta.position.set(0.024, 0.35, -0.006);
  const goma = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 });
  const rueda1 = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.012, 18), goma);
  rueda1.position.set(-0.018, 0.196, 0);
  const rueda2 = rueda1.clone(); rueda2.position.x = 0.002;
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.0025, 8, 6), new THREE.MeshStandardMaterial({ color: 0x400000, emissive: 0xff2010, emissiveIntensity: 2 }));
  led.position.set(-0.024, 0.155, 0.021);
  const boton = new THREE.Mesh(new RoundedBoxGeometry(0.006, 0.05, 0.02, 2, 0.002), goma);
  boton.position.set(-0.036, 0.1, 0);
  for (const m of [cuerpo, antena, punta, rueda1, rueda2, boton]) { m.castShadow = true; m.receiveShadow = true; }
  g.add(cuerpo, rejilla, etiqueta, antena, punta, rueda1, rueda2, led, boton);
  g.userData.led = led;
  return g;
}

// El LED rojo parpadea como si alguien llamara.
export function animarWalkie(w, t) {
  const on = Math.sin(t * 6.5) > 0.2 && Math.sin(t * 0.9) > -0.3;
  w.userData.led.material.emissiveIntensity = on ? 2.5 : 0.05;
}

export function crearLinterna(cookie) {
  const g = new THREE.Group();
  const cuerpo = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.016, 0.13, 20), new THREE.MeshStandardMaterial({ color: 0x3a3f2c, roughness: 0.65 }));
  cuerpo.rotation.x = Math.PI / 2;
  const cabeza = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.02, 0.035, 20), new THREE.MeshStandardMaterial({ color: 0x2c2f22, roughness: 0.6 }));
  cabeza.rotation.x = Math.PI / 2; cabeza.position.z = -0.075;
  const cristal = new THREE.Mesh(new THREE.CircleGeometry(0.024, 20), new THREE.MeshStandardMaterial({ color: 0xfff3d8, emissive: 0xffe2b0, emissiveIntensity: 1.2 }));
  cristal.position.z = -0.093; cristal.rotation.y = Math.PI;
  g.add(cuerpo, cabeza, cristal);
  for (const m of [cuerpo, cabeza, cristal]) m.userData.noEnFoto = true; // la cámara dispara desde la mano
  const luz = new THREE.SpotLight(0xffe6c4, 22, 14, 0.42, 0.55, 2);
  luz.map = cookie;
  luz.castShadow = true;
  luz.shadow.mapSize.set(1024, 1024);
  luz.shadow.bias = -0.0004;
  luz.shadow.normalBias = 0.01;
  luz.shadow.camera.near = 0.05;
  luz.position.z = -0.095;
  luz.target.position.set(0, 0, -1.1);
  g.add(luz, luz.target);
  g.userData = { luz, cristal };
  return g;
}
