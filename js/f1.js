// F1 · La casa. Marcas los umbrales con tiza (la tiza es la calibración), el juego convierte tu casa en un mapa
// de habitaciones con su papel (puesto, fax, agua, pasillo), reparte los objetos y suelta un Largo provisional
// que se mueve entre umbrales, se oye al otro lado de las paredes y se asoma por tus puertas.
// Puerta de calidad: un asomo convincente en tu puerta y pasos creíbles al otro lado de una pared.
import * as THREE from 'three';
import { U, crearCookie, crearEsferaVelo, actualizarLuz } from './velo.js';
import { Casa, leerXR } from './planos.js';
import { crearWalkie, animarWalkie, crearLinterna } from './walkie.js';
import { Camara } from './foto.js';
import { Informe, Panel } from './hud.js';
import { casaFalsa, marcasFalsas, fondoSimulado, Controles } from './escritorio.js';
import { publicarHuecos } from './puertas.js';
import { Tiza } from './tiza.js';
import { Mapa } from './mapa.js';
import { Sonido } from './sonido.js';
import { Largo } from './largo.js';
import { Reparto } from './reparto.js';

const $ = s => document.querySelector(s);
const informe = new Informe('huesped-f1-informe', 'F1');
const NIVELES = [0.6, 0.8, 0.88, 0.95];
const TENUE = 0.42;        // luz de la casa mientras marcas con tiza
let nivel = 2;
U.uOscuridad.value = TENUE;
const semilla = +(new URLSearchParams(location.search).get('semilla') || Math.floor(Math.random() * 1e6));

// ---------- motor ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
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
const casa = new Casa(scene, { ocluir: true });
const esfera = crearEsferaVelo(); esfera.userData.noEnFoto = true; scene.add(esfera);
const linterna = crearLinterna(U.uCookie.value);
const walkie = crearWalkie(); walkie.visible = false; scene.add(walkie);
const camara = new Camara(renderer, scene, casa);
const panel = new Panel();
const tiza = new Tiza(scene, casa);
const mapa = new Mapa();
const reparto = new Reparto(scene, casa, mapa, informe, semilla);
let sonido = null, largo = null;

// barra de tiza en la mano izquierda
const barraTiza = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.006, 0.07, 10), new THREE.MeshStandardMaterial({ color: 0xf0ede4, roughness: 1 }));
barraTiza.rotation.x = Math.PI / 2 - 0.6; barraTiza.position.set(0, 0.0098, -0.0791); // inclinada ~35 grados como un lapiz
barraTiza.userData.noEnFoto = true;
const puntaTiza = new THREE.Object3D(); puntaTiza.position.set(0, -0.01, -0.108);

addEventListener('resize', () => { cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

// ---------- estado ----------
let modo = null, fase = 'tiza';   // tiza → noche
let manoIzq = null, manoDer = null, fotoEnMano = null, manoFoto = null;
let walkieColocado = false, tInicio = 0, tApagon = -1;
const cabeza = new THREE.Vector3(), dirOjo = new THREE.Vector3(), inicio = new THREE.Vector3();
let fps = 0, framesSeg = 0, tSeg = 0, tPanel = 0, fpsMin = 99;
let versionMapa = '', salaActual = null, umbralesVersion = 0;
const botonesPrevios = new Map();
let gatilloIzq = false, tizaRaton = false;

function nivelOscuridad(i) {
  nivel = (i + NIVELES.length) % NIVELES.length;
  if (fase === 'noche' && tApagon < 0) U.uOscuridad.value = NIVELES[nivel];
  informe.log(`Oscuridad al ${Math.round(NIVELES[nivel] * 100)} %`);
}

function colocarWalkie(t) {
  if (walkieColocado) return;
  const mesa = casa.buscarMesa(cabeza);
  if (mesa) {
    walkie.position.copy(mesa.pos).add(new THREE.Vector3(0.05, 0.002, 0.03));
    walkie.rotation.set(0, Math.random() * 0.8 - 0.4, 0);
    walkie.visible = walkieColocado = true;
    informe.log(`Walkie en la mesa (${mesa.pos.y.toFixed(2)} m): esta es la habitación del puesto`);
  } else if (t - tInicio > 8) {
    const f = dirOjo.clone(); f.y = 0; f.normalize();
    walkie.position.copy(cabeza).addScaledVector(f, 1); walkie.position.y = 0;
    walkie.visible = walkieColocado = true;
    informe.log('Sin mesa: walkie en el suelo, a 1 m');
  }
  if (walkieColocado) inicio.copy(walkie.position);
}

// ---------- umbrales y mapa ----------
tiza.alUmbral = (u, viejo) => {
  umbralesVersion++;
  if (u) informe.log(`Tiza: ${u.texto()}${viejo ? ' (corrige la anterior)' : ''}`);
  else if (viejo) informe.log(`Tiza: la marca de ${viejo.tipo} #${viejo.id} ya no se lee como umbral`);
  const lista = tiza.umbrales();
  publicarHuecos(lista);
  largo?.ponerUmbrales(lista);
};

function rehacerMapa() {
  const clave = casa.version + '/' + umbralesVersion + '/' + walkieColocado;
  if (clave === versionMapa) return;
  versionMapa = clave;
  mapa.rehacer(casa.trozos.values(), tiza.umbrales(), walkieColocado ? inicio : cabeza);
  if (sonido) sonido.mapa = mapa;
  if (largo) largo.mapa = mapa;
  informe.log(mapa.texto());
}

// ---------- la noche ----------
function empezarNoche(t) {
  if (fase === 'noche') return;
  fase = 'noche';
  rehacerMapa();
  reparto.repartir(tiza.umbrales());
  tApagon = t;
  sonido?.apagarZumbido(1.6);
  largo.auto = true;
  largo.tProximo = 10;
  informe.log(`Empieza la noche: apagón en 20 s. ${tiza.umbrales().length} umbrales marcados`);
}

function hacerFoto(origenObj, t) {
  const f = camara.disparar(origenObj, t);
  if (!f) { informe.log('Sin fotos en el cargador'); return; }
  if (fotoEnMano) { fotoEnMano.updateMatrixWorld(); scene.attach(fotoEnMano); }
  fotoEnMano = f;
  (manoFoto || cam).add(f);
  if (modo === 'xr' && manoFoto) { f.position.set(0, 0.02, -0.07); f.rotation.set(-1.1, 0, 0); }
  else { f.position.set(-0.13, -0.12, -0.32); f.rotation.set(-0.25, 0.25, 0); }
  informe.log(`Foto (quedan ${camara.quedan})`);
}
camara.antes = desde => largo?.antesFoto(desde);
camara.despues = () => largo?.despuesFoto();
camara.alDisparar = pos => { largo?.flash(pos); };

function pintarPanel() {
  const um = tiza.umbrales();
  const cuenta = t => um.filter(u => u.tipo === t).length;
  const salas = mapa.listo ? mapa.salas.map(s => `${s.rol}${s === salaActual ? '*' : ''}`).join(' ') : '—';
  panel.pintar([
    `F1 · ${fps} fps · ${fase === 'tiza' ? 'MARCA CON TIZA' : 'NOCHE'}`,
    `Puertas ${cuenta('puerta')} · ventanas ${cuenta('ventana')} · cruz ${cuenta('cruz') ? 'sí' : 'no'}`,
    `Salas: ${salas}`.slice(0, 44),
    `Estás en: ${salaActual ? salaActual.rol : '?'}`,
    largo ? largo.texto().slice(0, 44) : 'Largo: —',
    fase === 'tiza' ? 'Gatillo izq. tocando la pared: tiza' : `Oscuridad ${Math.round(U.uOscuridad.value * 100)} % (A)`,
    fase === 'tiza' ? 'X: empezar la noche' : 'X: asomo · Y: pasos · grip izq: seguir',
    `Fotos: ${camara.quedan} · semilla ${semilla}`,
  ]);
}

// ---------- bucle ----------
const reloj = new THREE.Clock();
let controles = null;
function bucle(_, frame, dtFijo) {
  const dt = dtFijo ?? Math.min(reloj.getDelta(), 0.05);
  if (dtFijo) reloj.elapsedTime += dtFijo;
  const t = reloj.elapsedTime;
  framesSeg++; if (t - tSeg >= 1) { fps = framesSeg; if (t > 5 && modo) fpsMin = Math.min(fpsMin, fps); framesSeg = 0; tSeg = t; }
  const ojo = modo === 'xr' ? renderer.xr.getCamera() : cam;
  if (modo === 'escritorio') controles.actualizar(dt);
  ojo.getWorldPosition(cabeza);
  ojo.getWorldDirection(dirOjo);

  if (frame) { leerXR(frame, renderer.xr.getReferenceSpace(), casa); leerBotones(frame, t); }

  if (modo) {
    colocarWalkie(t);
    // tiza: punta de la barra (gafas) o el punto de la pared al que miras (ordenador)
    let punta = null, pinta = false;
    if (modo === 'xr' && manoIzq) { punta = puntaTiza.getWorldPosition(new THREE.Vector3()); pinta = gatilloIzq; }
    if (modo === 'escritorio' && tizaRaton) { punta = puntoMirado(); pinta = !!punta; }
    const pintando = tiza.actualizar(punta, pinta, t, dt, cabeza);
    if (pintando) { sonido?.tiza(tiza.ultimoPunto, tiza.velocidad); vibrar('left', 0.12 + Math.min(0.3, tiza.velocidad * 0.4), 30); }
    else sonido?.tizaCalla();

    if (t - (rehacerMapa.t || 0) > 0.8) { rehacerMapa.t = t; rehacerMapa(); }
    const s = mapa.listo ? mapa.salaEn(cabeza) : null;
    if (s !== salaActual) { salaActual = s; if (s) { informe.log(`Entras en: ${s.rol} (${s.area.toFixed(1)} m²)`); sonido?.ponerEco(s.area); } }

    // apagón: la casa se oscurece en 20 s
    if (tApagon >= 0) {
      const k = Math.min(1, (t - tApagon) / 20);
      U.uOscuridad.value = TENUE + (NIVELES[nivel] - TENUE) * k * k;
      if (k >= 1) { tApagon = -1; informe.log('Apagón completo'); }
    }

    if (largo) {
      largo.actualizar(dt, { ojo: cabeza, dir: dirOjo, luzPos: U.uLuzPos.value, luzDir: U.uLuzDir.value, cosLuz: Math.cos(0.38), carga: U.uCarga.value, t });
      // latido en el mando si está a menos de 2 m del umbral que miras
      if (largo.estado === 'asomando' && largo.umbral && largo.umbral.c.distanceTo(cabeza) < 2.5 && Math.floor(t * 1.2) !== Math.floor((t - dt) * 1.2)) vibrar('right', 0.35, 60);
    }
    reparto.actualizar(cabeza, ojo, fase === 'noche' && t - tApagon > 0);
  }

  const tiembla = 0.93 + 0.07 * Math.sin(t * 37) * Math.sin(t * 13.3);
  U.uCarga.value = tiembla;
  linterna.userData.luz.intensity = 22 * tiembla;
  actualizarLuz(linterna, ojo, t);
  esfera.position.copy(cabeza);
  animarWalkie(walkie, t);
  camara.actualizar(t);
  if (t - tPanel > 0.5 && panel.mesh.visible && modo) { pintarPanel(); tPanel = t; }
  renderer.render(scene, cam);
}
renderer.setAnimationLoop(bucle);

function vibrar(lado, fuerza, ms) {
  const s = renderer.xr.getSession?.(); if (!s) return;
  for (const src of s.inputSources) if (src.handedness === lado) src.gamepad?.hapticActuators?.[0]?.pulse?.(fuerza, ms);
}

// En el ordenador, la tiza pinta donde miras (hasta 2,5 m).
const ray = new THREE.Raycaster();
function puntoMirado() {
  ray.set(cabeza, dirOjo); ray.far = 2.5;
  const mallas = [];
  for (const t of casa.trozos.values()) if (t.info.orientacion === 'vertical') mallas.push(t.grupo.userData.sombra);
  const hit = ray.intersectObjects(mallas, false)[0];
  return hit ? hit.point : null;
}

function leerBotones(frame, t) {
  for (const src of frame.session.inputSources) {
    const gp = src.gamepad; if (!gp) continue;
    const prev = botonesPrevios.get(src) || [];
    const pulsado = i => gp.buttons[i]?.pressed && !prev[i];
    if (src.handedness === 'left') {
      gatilloIzq = !!gp.buttons[0]?.pressed;
      if (pulsado(4)) fase === 'tiza' ? empezarNoche(t) : largo.forzarAsomo(cabeza, dirOjo); // X
      if (pulsado(5)) largo.forzarPasos(cabeza);                                               // Y
      if (pulsado(1)) largo.seguir();                                                          // grip
    }
    if (src.handedness === 'right') {
      if (pulsado(4)) nivelOscuridad(nivel + 1);                                // A
      if (pulsado(5)) panel.mesh.visible = !panel.mesh.visible;                // B
    }
    botonesPrevios.set(src, gp.buttons.map(b => b.pressed));
  }
}

function crearSonidoYLargo() {
  sonido = new Sonido(cam);
  sonido.escena = scene;
  sonido.despertar().then(() => sonido.encenderZumbido());
  largo = new Largo(scene, sonido, informe);
  largo.mapa = mapa; sonido.mapa = mapa;
  largo.ponerUmbrales(tiza.umbrales());
  window.__f1.sonido = sonido; window.__f1.largo = largo;
}

// ---------- realidad mixta ----------
async function entrarXR() {
  const opciones = {
    requiredFeatures: ['local-floor'],
    optionalFeatures: ['plane-detection', 'mesh-detection', 'hit-test', 'anchors', 'hand-tracking', 'bounded-floor', 'unbounded'],
  };
  let session;
  try { session = await navigator.xr.requestSession('immersive-ar', opciones); }
  catch (e) { $('#estado').textContent = 'No se pudo abrir la realidad mixta: ' + e.message; informe.log('ERROR al abrir sesión: ' + e.message); return; }
  modo = 'xr';
  crearSonidoYLargo();
  informe.log('Sesión abierta. Funciones: ' + (session.enabledFeatures ? [...session.enabledFeatures].join(', ') : '?'));
  session.addEventListener('end', () => { informe.log(`Sesión cerrada · fps mínimo ${fpsMin}`); mostrarInforme(); modo = null; $('#intro').style.display = ''; });
  await renderer.xr.setSession(session);
  $('#intro').style.display = 'none';
  for (let i = 0; i < 2; i++) {
    const grip = renderer.xr.getControllerGrip(i), ctrl = renderer.xr.getController(i);
    scene.add(grip, ctrl);
    ctrl.addEventListener('connected', e => {
      if (e.data.handedness === 'right') {
        manoDer = grip; grip.add(linterna);
        ctrl.addEventListener('selectstart', () => hacerFoto(ctrl, reloj.elapsedTime));
      } else {
        manoIzq = grip; manoFoto = grip;
        grip.add(barraTiza, puntaTiza);
        grip.add(panel.mesh); panel.mesh.position.set(0, 0.035, 0.06); panel.mesh.rotation.set(-1.2, 0, 0);
      }
    });
  }
  tInicio = reloj.elapsedTime;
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
  cam.add(linterna); linterna.position.set(0.16, -0.2, -0.25);
  manoFoto = cam; camara.luzMin = 0.7;
  cam.add(panel.mesh); panel.mesh.position.set(0.17, 0.1, -0.3); panel.mesh.visible = true;
  tInicio = reloj.elapsedTime;
  crearSonidoYLargo();
  informe.log('Modo ordenador: casa falsa (puesto, pasillo, baño y la del fax)');
  const dom = renderer.domElement;
  dom.addEventListener('contextmenu', e => e.preventDefault());
  dom.addEventListener('mousedown', e => {
    sonido.despertar();
    if (document.pointerLockElement !== dom) { dom.requestPointerLock(); return; }
    if (e.button === 0) hacerFoto(linterna, reloj.elapsedTime);
    if (e.button === 2) tizaRaton = true;
  });
  addEventListener('mouseup', e => { if (e.button === 2) tizaRaton = false; });
  addEventListener('keydown', e => {
    const t = reloj.elapsedTime;
    if (/^Digit[1-4]$/.test(e.code)) nivelOscuridad(+e.code.slice(5) - 1);
    if (e.code === 'KeyH') panel.mesh.visible = !panel.mesh.visible;
    if (e.code === 'KeyM') { tiza.trazarAuto(marcasFalsas()); informe.log('Marcas automáticas de la casa falsa'); }
    if (e.code === 'KeyN') empezarNoche(t);
    if (e.code === 'KeyP') largo.forzarAsomo(cabeza, dirOjo);
    if (e.code === 'KeyO') largo.forzarPasos(cabeza);
    if (e.code === 'KeyI') largo.seguir();
  });
}

// ---------- portada ----------
function mostrarInforme() {
  const txt = localStorage.getItem('huesped-f1-informe');
  if (!txt) return;
  $('#informe').textContent = txt; $('#informe-caja').hidden = false;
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
window.__f1 = { linterna, avanzar: (seg, paso = 1 / 30) => { for (let k = 0; k < seg / paso; k++) bucle(0, null, paso); }, scene, casa, camara, U, informe, renderer, tiza, mapa, reparto, get cabeza() { return cabeza; }, empezarNoche: () => empezarNoche(reloj.elapsedTime), foto: () => hacerFoto(linterna, reloj.elapsedTime) };
Object.defineProperty(window.__f1, 'controles', { get: () => controles });
