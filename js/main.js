// F0 · Prueba de realidad. Cuatro preguntas: ¿la oscuridad parece oscuridad?, ¿la sombra del walkie
// se pega a la mesa?, ¿se puede cruzar a otra habitación sin que se corte?, ¿la foto reconstruida da el pego?
import * as THREE from 'three';
import { U, crearCookie, crearEsferaVelo, actualizarLuz } from './velo.js';
import { Casa, leerXR } from './planos.js';
import { crearWalkie, animarWalkie, crearLinterna } from './walkie.js';
import { Camara } from './foto.js';
import { Informe, Panel } from './hud.js';
import { casaFalsa, fondoSimulado, Controles } from './escritorio.js';

const $ = s => document.querySelector(s);
const informe = new Informe();
const NIVELES = [0.6, 0.8, 0.88, 0.95];
let nivel = 2;
U.uOscuridad.value = NIVELES[nivel];

// ---------- motor ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
renderer.xr.setFoveation(1);
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.02, 60);
scene.add(cam);
scene.add(new THREE.HemisphereLight(0x8a96b0, 0x0a0806, 0.04));

U.uCookie.value = crearCookie();
const casa = new Casa(scene);
const esfera = crearEsferaVelo();
esfera.userData.noEnFoto = true;
scene.add(esfera);

const linterna = crearLinterna(U.uCookie.value);
const walkie = crearWalkie();
walkie.visible = false;
scene.add(walkie);
const camara = new Camara(renderer, scene, casa);
const panel = new Panel();

addEventListener('resize', () => {
  cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ---------- estado común ----------
let modo = null;            // 'xr' | 'escritorio'
let manoFoto = null;        // a qué se pega la foto revelándose
let fotoEnMano = null;
let walkieColocado = false, tInicio = 0;
const origen = new THREE.Vector3(), cabeza = new THREE.Vector3();
let distMax = 0, ultimoResumen = '', fps = 0, framesSeg = 0, tSeg = 0, tPanel = 0;

function nivelOscuridad(i) {
  nivel = (i + NIVELES.length) % NIVELES.length;
  U.uOscuridad.value = NIVELES[nivel];
  informe.log(`Oscuridad al ${Math.round(NIVELES[nivel] * 100)} %`);
}

function colocarWalkie(t) {
  if (walkieColocado) return;
  const mesa = casa.buscarMesa(cabeza);
  if (mesa) {
    walkie.position.copy(mesa.pos).add(new THREE.Vector3(0.05, 0.002, 0.03));
    walkie.rotation.set(0, Math.random() * 0.8 - 0.4, 0);
    walkie.visible = walkieColocado = true;
    informe.log(`Walkie en la mesa (altura ${mesa.pos.y.toFixed(2)} m, etiqueta ${mesa.info.etiqueta || 'ninguna'})`);
  } else if (t - tInicio > 8) {
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion); f.y = 0; f.normalize();
    walkie.position.copy(cabeza).addScaledVector(f, 1); walkie.position.y = 0;
    walkie.visible = walkieColocado = true;
    informe.log('No hay mesa detectada: walkie en el suelo, a 1 m');
  }
}

function hacerFoto(origenObj, t) {
  const f = camara.disparar(origenObj, t);
  if (!f) { informe.log('Sin fotos en el cargador'); return; }
  if (fotoEnMano) { // la anterior se queda en el aire donde estaba
    fotoEnMano.updateMatrixWorld();
    scene.attach(fotoEnMano);
  }
  fotoEnMano = f;
  if (!manoFoto) { // sin mando izquierdo: la foto queda delante de la cara
    scene.add(f); f.position.copy(cabeza).add(new THREE.Vector3(0, -0.15, -0.35).applyQuaternion(renderer.xr.getCamera().quaternion));
    f.lookAt(cabeza); informe.log(`Foto disparada (quedan ${camara.quedan})`); return;
  }
  manoFoto.add(f);
  if (modo === 'xr') { f.position.set(0, 0.02, -0.07); f.rotation.set(-1.1, 0, 0); }
  else { f.position.set(-0.13, -0.12, -0.32); f.rotation.set(-0.25, 0.25, 0); }
  informe.log(`Foto disparada (quedan ${camara.quedan})`);
}

function pintarPanel() {
  const r = casa.resumen();
  const etq = Object.entries(r.etiquetas).map(([k, v]) => `${k} ${v}`).join(', ');
  const res = `planos ${r.planos} mallas ${r.mallas} lejos ${r.lejos} | ${etq}`;
  if (res !== ultimoResumen) { informe.log('Casa: ' + res); ultimoResumen = res; }
  panel.pintar([
    `F0 · ${fps} fps`,
    `Oscuridad ${Math.round(U.uOscuridad.value * 100)} %  (A cambia)`,
    `Planos ${r.planos} · Mallas ${r.mallas}`,
    `A más de 4 m: ${r.lejos}`,
    ...wrap(etq, 36).slice(0, 3),
    `Te has alejado ${distMax.toFixed(1)} m`,
    `Walkie: ${walkieColocado ? 'colocado' : 'buscando mesa…'}`,
    `Fotos: quedan ${camara.quedan}`,
  ]);
}
function wrap(s, n) { const out = []; for (let i = 0; i < s.length; i += n) out.push(s.slice(i, i + n)); return out.length ? out : ['(sin etiquetas)']; }

// ---------- bucle ----------
const reloj = new THREE.Clock();
let controles = null;
const _p = new THREE.Vector3();
const botonesPrevios = new Map();

renderer.setAnimationLoop((_, frame) => {
  const dt = Math.min(reloj.getDelta(), 0.05), t = reloj.elapsedTime;
  framesSeg++; if (t - tSeg >= 1) { fps = framesSeg; framesSeg = 0; tSeg = t; }

  const ojo = modo === 'xr' ? renderer.xr.getCamera() : cam;
  if (modo === 'escritorio') controles.actualizar(dt);
  ojo.getWorldPosition(cabeza);

  if (frame) {
    leerXR(frame, renderer.xr.getReferenceSpace(), casa);
    leerBotones(frame, t);
  }
  if (modo) {
    colocarWalkie(t);
    const d = Math.hypot(cabeza.x - origen.x, cabeza.z - origen.z);
    if (Math.floor(d) > Math.floor(distMax)) informe.log(`Te has alejado ${Math.floor(d)} m del inicio`);
    distMax = Math.max(distMax, d);
  }

  // linterna barata: tiembla un poco
  const tiembla = 0.93 + 0.07 * Math.sin(t * 37) * Math.sin(t * 13.3);
  U.uCarga.value = tiembla;
  linterna.userData.luz.intensity = 22 * tiembla;
  actualizarLuz(linterna, ojo, t);
  esfera.position.copy(cabeza);
  animarWalkie(walkie, t);
  camara.actualizar(t);
  if (t - tPanel > 0.5 && panel.mesh.visible && modo) { pintarPanel(); tPanel = t; }

  renderer.render(scene, cam);
});

function leerBotones(frame, t) {
  for (const src of frame.session.inputSources) {
    const gp = src.gamepad; if (!gp) continue;
    const prev = botonesPrevios.get(src) || [];
    const pulsado = i => gp.buttons[i]?.pressed && !prev[i];
    if (src.handedness === 'right' && pulsado(4)) nivelOscuridad(nivel + 1);         // A
    if (src.handedness === 'right' && pulsado(5)) panel.mesh.visible = !panel.mesh.visible; // B
    if (src.handedness === 'left' && pulsado(5)) panel.mesh.visible = !panel.mesh.visible;  // Y
    botonesPrevios.set(src, gp.buttons.map(b => b.pressed));
  }
}

// ---------- realidad mixta ----------
async function entrarXR() {
  const opciones = {
    requiredFeatures: ['local-floor'],
    optionalFeatures: ['plane-detection', 'mesh-detection', 'hit-test', 'anchors', 'hand-tracking', 'bounded-floor', 'unbounded', 'depth-sensing'],
    depthSensing: { usagePreference: ['gpu-optimized', 'cpu-optimized'], dataFormatPreference: ['luminance-alpha', 'float32'] },
  };
  let session;
  try { session = await navigator.xr.requestSession('immersive-ar', opciones); }
  catch (e) { $('#estado').textContent = 'No se pudo abrir la realidad mixta: ' + e.message; informe.log('ERROR al abrir sesión: ' + e.message); return; }

  modo = 'xr';
  informe.log('Sesión abierta. Modo de mezcla: ' + (session.environmentBlendMode || 'desconocido'));
  informe.log('Funciones activas: ' + (session.enabledFeatures ? [...session.enabledFeatures].join(', ') : 'el navegador no lo dice'));
  for (const tipo of ['unbounded', 'bounded-floor']) {
    try { await session.requestReferenceSpace(tipo); informe.log(`Espacio «${tipo}»: disponible`); }
    catch (e) { informe.log(`Espacio «${tipo}»: no disponible`); }
  }
  session.addEventListener('visibilitychange', () => informe.log('Visibilidad: ' + session.visibilityState));
  session.addEventListener('end', () => { informe.log('Sesión cerrada'); mostrarInforme(); modo = null; $('#intro').style.display = ''; });
  await renderer.xr.setSession(session);
  $('#intro').style.display = 'none';

  // mandos: linterna a la derecha, foto y panel a la izquierda
  for (let i = 0; i < 2; i++) {
    const grip = renderer.xr.getControllerGrip(i), ctrl = renderer.xr.getController(i);
    scene.add(grip, ctrl);
    ctrl.addEventListener('connected', e => {
      const lado = e.data.handedness;
      if (lado === 'right') {
        grip.add(linterna); linterna.rotation.set(0, 0, 0);
        ctrl.addEventListener('selectstart', () => hacerFoto(ctrl, reloj.elapsedTime));
      } else {
        manoFoto = grip;
        grip.add(panel.mesh); panel.mesh.position.set(0, 0.035, 0.06); panel.mesh.rotation.set(-1.2, 0, 0);
      }
      informe.log('Mando conectado: ' + lado);
    });
  }
  tInicio = reloj.elapsedTime;
  setTimeout(() => { const p = renderer.xr.getCamera().getWorldPosition(new THREE.Vector3()); origen.copy(p); }, 500);
}

// ---------- ordenador ----------
function entrarEscritorio() {
  modo = 'escritorio';
  $('#intro').style.display = 'none';
  $('#ayuda-escritorio').style.display = 'block';
  scene.background = new THREE.Color(0x000000);
  const trozos = casaFalsa();
  trozos.forEach((t, i) => casa.actualizar('falso' + i, t, 0));
  scene.add(fondoSimulado(trozos));
  controles = new Controles(cam, renderer.domElement);
  window.__f0.controles = controles; window.__f0.foto = () => hacerFoto(linterna, reloj.elapsedTime);
  cam.add(linterna); linterna.position.set(0.16, -0.2, -0.25);
  manoFoto = cam; camara.luzMin = 0.7;
  cam.add(panel.mesh); panel.mesh.position.set(0.17, 0.11, -0.3); panel.mesh.visible = false;
  tInicio = reloj.elapsedTime; origen.set(0, 0, 0);
  informe.log('Modo ordenador con casa falsa (2 habitaciones + pasillo)');
  renderer.domElement.addEventListener('click', () => {
    if (document.pointerLockElement !== renderer.domElement) renderer.domElement.requestPointerLock();
    else hacerFoto(linterna, reloj.elapsedTime);
  });
  addEventListener('keydown', e => {
    if (/^Digit[1-4]$/.test(e.code)) nivelOscuridad(+e.code.slice(5) - 1);
    if (e.code === 'KeyH') panel.mesh.visible = !panel.mesh.visible;
  });
}

// ---------- portada ----------
function mostrarInforme() {
  const txt = localStorage.getItem('huesped-f0-informe');
  if (!txt) return;
  $('#informe').textContent = txt;
  $('#informe-caja').hidden = false;
}
$('#copiar').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('#informe').textContent); $('#copiar').textContent = 'Copiado'; }
  catch (e) { const r = document.createRange(); r.selectNodeContents($('#informe')); getSelection().removeAllRanges(); getSelection().addRange(r); }
});
$('#escritorio').addEventListener('click', entrarEscritorio);
$('#entrar').addEventListener('click', entrarXR);
mostrarInforme();

(async () => {
  const ok = navigator.xr && await navigator.xr.isSessionSupported('immersive-ar').catch(() => false);
  $('#entrar').disabled = !ok;
  $('#estado').textContent = ok ? 'Listo. Ponte las gafas y entra.' : 'Este navegador no abre realidad mixta. Usa el de las Quest, o prueba en el ordenador.';
})();
window.__f0 = { scene, casa, camara, U, informe, renderer };
