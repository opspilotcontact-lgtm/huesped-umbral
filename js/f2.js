// F2 · Objetos definitivos. Todo se coge con la mano y se usa con el cuerpo:
// la cámara se lleva a la cara para mirar por el visor, la foto se revela en la cubeta (agua del grifo + sal,
// meciendo con ritmo), se seca sacudiéndola o en la cuerda del pasillo, y se envía por el fax marcando el
// número de Tomás (la tarjeta QSL junto al walkie; la cifra que falta está en el cuaderno de Pilar).
// La linterna se carga con la manivela; la sal sirve para revelar y para sellar umbrales.
// Puerta de calidad: revelar en la cubeta se siente físico y da miedo, y la foto y el fax se leen bien en la mano.
import * as THREE from 'three';
import { U, crearCookie, crearEsferaVelo, actualizarLuz } from './velo.js';
import { Casa, leerXR } from './planos.js';
import { crearWalkie, animarWalkie, crearLinterna } from './walkie.js';
import { Camara, luzEn } from './foto.js';
import { Informe, Panel } from './hud.js';
import { casaFalsa, marcasFalsas, fondoSimulado, Controles } from './escritorio.js';
import { publicarHuecos } from './puertas.js';
import { Tiza } from './tiza.js';
import { Mapa } from './mapa.js';
import { Sonido } from './sonido.js';
import { Largo } from './largo.js';
import { Reparto } from './reparto.js';
import { Manos } from './manos.js';
import { CamaraFisica } from './f2/camara.js';
import { Pasarela } from './f2/pasarela.js';
import { Cubeta } from './f2/cubeta.js';
import { Sal } from './f2/sal.js';
import { Fax, crearHoja } from './f2/fax.js';
import { Cuerda } from './f2/cuerda.js';
import { Dinamo } from './f2/dinamo.js';
import { Cuaderno, crearPaginaSuelta } from './f2/cuaderno.js';
import { Radio, crearPetaca, crearRollo } from './f2/radio.js';
import { PAGINAS, PAGINAS_F4 } from './reparto.js';
import { LargoF3 } from './f3/largo3.js';
import { cargarCuerpo } from './f3/cuerpo.js';
import { Emisora } from './f4/emisora.js';
import { Historia } from './f4/historia.js';
import { cargarVoz } from './f4/voces.js';

// f3.html usa esta misma página con el Largo de verdad (modelo del hub, siete animaciones e IA con oído);
// f4.html, además, con la historia: la voz de Tomás por la emisora, los canales, el guion entero y los dos finales.
const NFASE = +(document.documentElement.dataset.fase || 2);
const FASE3 = NFASE >= 3, FASE4 = NFASE >= 4;
const cuerpoLargo = FASE3 ? cargarCuerpo('assets/largo').catch(e => { console.error(e); return null; }) : null;

const $ = s => document.querySelector(s);
const FASE = `F${NFASE}`, CLAVE_INFORME = `huesped-${FASE.toLowerCase()}-informe`;
const informe = new Informe(CLAVE_INFORME, FASE);
const NIVELES = [0.6, 0.8, 0.88, 0.95];
const TENUE = 0.42;
// F2/F3: en la QSL sale «957 41 2· 68» y la página 4 dice que es un 3.
// F4: «957 5· ·3 41»; el camionero del canal 19 dice que empieza por 56 y la página 4 que el 0 se lo come la tarjeta.
const NUMERO_FAX = FASE4 ? '957560341' : '957412368';
const QSL_FAX = FASE4 ? '957 5· ·3 41' : '957 41 2· 68';
const PAGS = FASE4 ? PAGINAS_F4 : PAGINAS;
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
const camara = new Camara(renderer, scene, casa); camara.maxFotos = 6;
const panel = new Panel();
const tiza = new Tiza(scene, casa);
const mapa = new Mapa();
const reparto = new Reparto(scene, casa, mapa, informe, semilla);
const manos = new Manos(scene, casa);
const papeles = new Set(); // papeles que se leen con la luz de la linterna (ver hacerPapel)
let sonido = null, largo = null, emisora = null, historia = null;

// la cabeza (para el visor de la cámara): sigue a la cámara de la escena
const cabezaObj = new THREE.Object3D(); cam.add(cabezaObj);

// objetos de F2 (el sonido llega al entrar: se enchufa después)
const sonidoProxy = new Proxy({}, { get: (_, k) => (sonido ? (typeof sonido[k] === 'function' ? sonido[k].bind(sonido) : sonido[k]) : (() => null)) });
const pasarela = new Pasarela({ cabeza: cabezaObj, informe }); camara.pasarela = pasarela; // fotos con la imagen real de las gafas
const camaraF = new CamaraFisica({ scene, manos, camara, sonido: sonidoProxy, informe, cabeza: cabezaObj });
camaraF.grupo.userData.agarre.alturaApoyo = 0.05;
const cubeta = new Cubeta(scene, manos, sonidoProxy, informe);
const sal = new Sal(scene, manos, sonidoProxy, informe);
sal.cubeta = cubeta;
const fax = new Fax({ scene, manos, sonido: sonidoProxy, informe, numero: NUMERO_FAX });
const cuerda = new Cuerda(manos, sonidoProxy, informe);
const dinamo = new Dinamo({ linterna, manos, sonido: sonidoProxy, informe });
reparto.fabricas = {
  fax: () => fax.grupo,
  cubeta: () => cubeta.grupo,
  'cámara': () => camaraF.grupo,
  'saco de sal': () => sal.modelarSaco(),
  cuerda: (a, b) => cuerda.construir(a, b),
};
const qsl = crearQSL();
const radio = new Radio({ scene, walkie, manos, sonido: sonidoProxy, informe });
const cuaderno = new Cuaderno({ manos, sonido: sonidoProxy, informe, paginas: PAGS, alPapel: hacerPapel });
reparto.paginas = PAGS;
reparto.fabricas.pagina = (texto, n) => {
  const g = crearPaginaSuelta(texto, n);
  hacerPapel(g.userData.papel);
  manos.registrar(g, { radio: 0.09, plano: true, pos: [0.02, 0.04, -0.11], rot: [-0.95, -0.15, 0.08] });
  return g;
};
reparto.fabricas.pilas = () => manos.registrar(crearPetaca(), { radio: 0.05, pos: [0, -0.02, -0.04] });
reparto.fabricas['rollo del fax'] = () => manos.registrar(crearRollo(), { radio: 0.11, pos: [0, -0.03, -0.05] });
// coger una página mientras la otra mano sostiene el cuaderno: va dentro
manos.alCoger = (m, obj) => {
  historia?.alCoger(obj);
  if (!obj.userData.paginaPilar) return;
  if (manos.manos.some(x => x !== m && x.objeto === cuaderno.grupo)) { manos.soltar(m, { sinCaer: true }); cuaderno.guardar(obj); }
  else informe.log(`Coges la ${obj.userData.nombre}`);
}; manos.registrar(qsl, { radio: 0.07, plano: true, pos: [0.015, 0.035, -0.09], rot: [-1.05, -0.12, 0.08] });

// barra de tiza: en la mano izquierda cuando está vacía
const barraTiza = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.006, 0.07, 10), new THREE.MeshStandardMaterial({ color: 0xf0ede4, roughness: 1 }));
barraTiza.rotation.x = Math.PI / 2 - 0.6; barraTiza.position.set(0, 0.0098, -0.0791); // inclinada ~35 grados como un lapiz, la punta sigue en puntaTiza
barraTiza.userData.noEnFoto = true;
const puntaTiza = new THREE.Object3D(); puntaTiza.position.set(0, -0.01, -0.108);

addEventListener('resize', () => { cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

// ---------- estado ----------
let modo = null, fase = 'tiza';
let manoI = null, manoD = null;           // Mano (manos.js)
let walkieColocado = false, tInicio = 0, tApagon = -1;
const cabeza = new THREE.Vector3(), dirOjo = new THREE.Vector3(), inicio = new THREE.Vector3();
let fps = 0, framesSeg = 0, tSeg = 0, tPanel = 0, fpsMin = 99;
let versionMapa = '', salaActual = null, umbralesVersion = 0;
const botonesPrevios = new Map(), canalStick = new Map();
let gatilloIzq = false;
const teclas = new Set();

function nivelOscuridad(i) {
  nivel = (i + NIVELES.length) % NIVELES.length;
  if (fase === 'noche' && tApagon < 0) U.uOscuridad.value = NIVELES[nivel];
  informe.log(`Oscuridad al ${Math.round(NIVELES[nivel] * 100)} %`);
}

function colocarWalkie(t) {
  if (walkieColocado) return;
  if (FASE4) return colocarPuestoF4(t);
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
  if (walkieColocado) {
    inicio.copy(walkie.position);
    // junto al walkie: el bote de sal y la tarjeta QSL de Tomás con su fax
    const lado = new THREE.Vector3(Math.cos(walkie.rotation.y), 0, -Math.sin(walkie.rotation.y));
    sal.bote.position.copy(walkie.position).addScaledVector(lado, -0.16); scene.add(sal.bote);
    qsl.position.copy(walkie.position).addScaledVector(lado, 0.14).add(new THREE.Vector3(0, 0.001, 0.04));
    qsl.rotation.set(-Math.PI / 2, 0, walkie.rotation.y + 0.2); scene.add(qsl);
    cuaderno.grupo.position.copy(walkie.position).addScaledVector(lado, 0.05).add(new THREE.Vector3(0, 0, 0.2));
    cuaderno.grupo.rotation.set(0, walkie.rotation.y - 0.15, 0); scene.add(cuaderno.grupo);
    hacerPapel(qsl.children[0]);
  }
}

// F4 · El puesto de radioaficionado, ordenado: el walkie de pie en su cargador, la tarjeta QSL apoyada en el
// cargador, el cuaderno de Pilar cerrado y a escuadra con el canto de la mesa, la sal detrás y, a la derecha, el
// sitio del parte. Todo mira hacia ti desde el canto de la mesa más cercano. La tarjeta, el cuaderno y la sal
// empiezan ocultos: salen cuando la historia los nombra (Historia.puestoPorFases), y solo cuando no miras.
let puestoF4 = null;
const cargador = FASE4 ? crearCargador() : null;
const SITIOS = { walkie: [-0.07, 0.012, 0], qsl: [0.045, 0.0738, -0.012], cuaderno: [-0.28, 0, 0.04], sal: [0.06, 0, -0.12], parte: [0.27, 0.0015, 0.05] };
function sitioPuesto(nombre) {
  const [x, y, z] = SITIOS[nombre];
  return new THREE.Vector3(x, y, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), puestoF4.yaw).add(puestoF4.origen);
}
function colocarPuestoF4(t) {
  const mesa = casa.buscarMesa(cabeza);
  let origen = null, yaw = 0;
  if (mesa) {
    const b = cantoCercano(mesa.info, cabeza);
    if (b) { origen = b.origen; yaw = Math.atan2(b.n.x, b.n.z); }
    else { origen = mesa.pos.clone(); const f = cabeza.clone().sub(mesa.pos).setY(0); yaw = Math.atan2(f.x, f.z); }
    origen.y = mesa.pos.y + 0.002;
    informe.log(`Puesto en la mesa (${mesa.pos.y.toFixed(2)} m): esta es la habitación del puesto`);
  } else if (t - tInicio > 8) {
    const f = dirOjo.clone(); f.y = 0; f.normalize();
    origen = cabeza.clone().addScaledVector(f, 1); origen.y = 0;
    yaw = Math.atan2(-f.x, -f.z);
    informe.log('Sin mesa: el puesto en el suelo, a 1 m');
  }
  if (!origen) return;
  puestoF4 = { origen, yaw };
  cargador.position.copy(origen); cargador.rotation.set(0, yaw, 0); scene.add(cargador);
  walkie.position.copy(sitioPuesto('walkie')); walkie.rotation.set(0, yaw, 0);
  walkie.visible = walkieColocado = true;
  inicio.copy(walkie.position);
  // la tarjeta, de pie en la ranura del cargador e inclinada hacia atrás
  qsl.position.copy(sitioPuesto('qsl')); qsl.rotation.set(-0.28, yaw, 0, 'YXZ');
  cuaderno.grupo.position.copy(sitioPuesto('cuaderno')); cuaderno.grupo.rotation.set(0, yaw, 0);
  sal.bote.position.copy(sitioPuesto('sal')); sal.bote.rotation.set(0, yaw, 0);
  for (const o of [qsl, cuaderno.grupo, sal.bote]) { o.visible = false; scene.add(o); }
  hacerPapel(qsl.children[0]);
}
// El canto de la mesa más cercano a ti (con sitio para el puesto): el punto de partida, metido 24 cm hacia dentro,
// y la normal del canto hacia fuera (hacia ti)
function cantoCercano(info, desde) {
  const pol = info.poligono;
  if (!pol || pol.length < 3) return null;
  const pts = pol.map(q => new THREE.Vector3(q.x, 0, q.z).applyMatrix4(info.matriz).setY(0));
  const centro = pts.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(pts.length);
  const yo = desde.clone().setY(0);
  let mejor = null;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], ab = b.clone().sub(a), largo = ab.length();
    if (largo < 0.05) continue;
    const u = ab.divideScalar(largo);
    const s = THREE.MathUtils.clamp(yo.clone().sub(a).dot(u), 0, largo);
    const d = a.clone().addScaledVector(u, s).distanceTo(yo) + (largo < 0.75 ? 1 : 0); // un canto corto no cabe
    if (mejor && d >= mejor.d) continue;
    const n = new THREE.Vector3(u.z, 0, -u.x);
    const medio = a.clone().addScaledVector(u, largo / 2);
    if (n.dot(medio.clone().sub(centro)) < 0) n.negate();
    const margen = Math.min(0.38, largo / 2);
    const p = a.clone().addScaledVector(u, THREE.MathUtils.clamp(s, margen, largo - margen));
    const fondo = medio.clone().sub(centro).dot(n); // del canto al centro de la mesa
    mejor = { d, n, origen: p.addScaledVector(n, -Math.min(0.24, fondo * 0.9)) };
  }
  return mejor;
}
// El cargador del walkie: una peana de plástico con su hueco, el piloto y la ranura de la tarjeta
function crearCargador() {
  const g = new THREE.Group();
  const plastico = new THREE.MeshStandardMaterial({ color: 0x252322, roughness: 0.7 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.03, 0.085), plastico); base.position.set(-0.005, 0.015, 0);
  const delante = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.024, 0.008), plastico); delante.position.set(-0.07, 0.042, 0.034);
  const detras = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.05, 0.008), plastico); detras.position.set(-0.07, 0.055, -0.034);
  const ranura = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.002, 0.006), new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 1 })); ranura.position.set(0.045, 0.0305, 0);
  const piloto = new THREE.Mesh(new THREE.SphereGeometry(0.0028, 8, 6), new THREE.MeshStandardMaterial({ color: 0x1a2a10, emissive: 0x7fbf3a, emissiveIntensity: 0.6 })); piloto.position.set(-0.02, 0.031, 0.036);
  const etiqueta = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.012), new THREE.MeshStandardMaterial({ color: 0x8a8273, roughness: 0.8 })); etiqueta.position.set(0.06, 0.016, 0.0426);
  g.add(base, delante, detras, ranura, piloto, etiqueta);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.userData.nombre = 'cargador del walkie';
  return g;
}
// soltar el walkie cerca del cargador: vuelve a su hueco
if (FASE4) manos.zona(obj => {
  if (obj !== walkie || !puestoF4) return false;
  const s = sitioPuesto('walkie');
  if (obj.position.distanceTo(s) > 0.14) return false;
  obj.position.copy(s); obj.rotation.set(0, puestoF4.yaw, 0);
  return true;
});

// ---------- umbrales y mapa ----------
tiza.alUmbral = (u, viejo) => {
  umbralesVersion++;
  if (u) informe.log(`Tiza: ${u.texto()}${viejo ? ' (corrige la anterior)' : ''}`);
  else if (viejo) informe.log(`Tiza: la marca de ${viejo.tipo} #${viejo.id} ya no se lee como umbral`);
  const lista = tiza.umbrales();
  publicarHuecos(lista);
  largo?.ponerUmbrales(lista);
  sal.ponerUmbrales(lista);
  historia?.alUmbral(u);
};
sal.alSellar = u => { largo?.sellados.add(u); historia?.alSellar(u); };
sal.alRomper = u => largo?.sellados.delete(u);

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
  for (const o of reparto.objetos) prepararSuelto(o);
  tApagon = t;
  dinamo.gasta = true; radio.gasta = true;
  sonido?.apagarZumbido(1.6);
  if (largo) { largo.auto = true; largo.tProximo = 10; }
  informe.log(`Empieza la noche: apagón en 20 s. ${tiza.umbrales().length} umbrales marcados`);
  historia?.alNoche();
}

// Lo pequeño del reparto se coge: las páginas del cuaderno se leen en la mano, los cargadores se meten en la cámara.
function prepararSuelto(o) {
  if (o.nombre.startsWith('página') && !o.obj.userData.agarre) {
    const hoja = o.obj.children[0];
    hoja.rotation.set(0, 0, 0); hoja.position.set(0, 0, 0);
    o.obj.rotation.x = -Math.PI / 2; o.obj.position.y += 0.002;
    hacerPapel(hoja);
    manos.registrar(o.obj, { radio: 0.09, plano: true, pos: [0.02, 0.04, -0.11], rot: [-0.95, -0.15, 0.08], alCoger: () => informe.log(`Coges la ${o.nombre}`) });
  } else if (o.nombre === 'cargador') {
    manos.registrar(o.obj, {
      radio: 0.07, toque: true,
      alCoger: () => {
        camara.quedan += 10; o.obj.visible = false; manos.quitar(o.obj);
        sonido?.sonar('pinza', o.obj.getWorldPosition(new THREE.Vector3()), { vol: 0.5, tono: 0.8 });
        informe.log(`Cargador nuevo: ${camara.quedan} fotos`);
      },
    });
  }
}

// Cada foto nueva se puede coger, meter en la cubeta, colgar o enviar.
camaraF.alFoto = foto => {
  manos.registrar(foto, {
    radio: 0.07, plano: true, pos: [0.012, 0.04, -0.09], rot: [-1.1, -0.12, 0.08],
    alCoger: () => { cubeta.sacar(foto); fax.sacar(foto); cuerda.descolgar(foto); },
  });
  foto.userData.alBorrar = () => manos.quitar(foto);
  if (largo && !foto.userData.dePilar && !foto.userData.lienzo) { foto.userData.estadoLargo = largo.estado; foto.userData.umbralLargo = largo.umbral; }
  historia?.alFoto(foto);
};
camara.antes = desde => largo?.antesFoto(desde);
camara.despues = () => largo?.despuesFoto();
camara.alDisparar = (pos, conLargo) => { largo?.flash(pos); historia?.alDisparo(conLargo); };
camaraF.alPitar = pos => { if (FASE3) largo?.oir(pos, 0.25, 'el pitido del flash', cabeza); };
fax.alEnviar = pos => largo?.oir(pos, 1, 'el fax', cabeza);
fax.alRecibir = texto => { vibrar('left', 0.3, 80); hacerPapel(fax.hojas.at(-1).malla); historia?.alFax(texto); };
dinamo.alOirse = pos => largo?.oir(pos, 0.3, 'la manivela', cabeza);

// Papeles (hoja del fax, páginas, tarjeta): se leen con la misma luz que las fotos, la de la linterna.
function hacerPapel(malla) {
  const m = malla.material;
  m.emissive = new THREE.Color(0xffffff); m.emissiveMap = m.map; m.emissiveIntensity = 0; m.needsUpdate = true;
  papeles.add(malla);
}
const _pp = new THREE.Vector3();
function alumbrarPapeles() {
  for (const p of papeles) {
    if (!p.parent) { papeles.delete(p); continue; }
    p.material.emissiveIntensity = Math.max(camara.luzMin * 0.6, Math.min(0.9, luzEn(p.getWorldPosition(_pp)) * 0.7));
  }
}

// Secar sacudiendo: cambios de sentido rápidos con la foto en la mano
const ruidoPapel = new Map();
function secarEnMano(t, dt) {
  for (const m of manos.manos) {
    const f = m.objeto;
    if (!f?.userData.esFoto) { ruidoPapel.get(m)?.vol(0); continue; }
    const e = f.userData.estado, s = m.sacudida(t);
    if (!ruidoPapel.has(m) && sonido) ruidoPapel.set(m, sonido.bucle('papel', m.ancla, { alcance: 0.5 }));
    ruidoPapel.get(m)?.vol(s * 0.7);
    if (s > 0.25 && e.mojada > 0) {
      const antes = e.mojada;
      e.mojada = Math.max(0, e.mojada - dt / 10 * 1.2 * s);
      if (antes > 0 && e.mojada === 0) informe.log('Foto seca a fuerza de sacudirla');
    } else if (e.mojada > 0 && !f.userData.enCubeta) e.mojada = Math.max(0, e.mojada - dt / 240);
  }
}

function pintarPanel() {
  const um = tiza.umbrales();
  const cuenta = t => um.filter(u => u.tipo === t).length;
  const enMano = m => m?.objeto ? (m.objeto.userData.nombre || (m.objeto.userData.esFoto ? 'foto' : 'algo')) : '—';
  panel.pintar([
    `${FASE} · ${fps} fps · ${fase === 'tiza' ? 'MARCA CON TIZA' : 'NOCHE'} · ${salaActual ? salaActual.rol : '?'}`,
    `Puertas ${cuenta('puerta')} · ventanas ${cuenta('ventana')} · cruz ${cuenta('cruz') ? 'sí' : 'no'}`,
    `Manos: izq ${enMano(manoI)} · der ${enMano(manoD)}`.slice(0, 44),
    camaraF.texto(),
    cubeta.texto().slice(0, 44),
    `${sal.texto()} · ${dinamo.texto()}`.slice(0, 44),
    fax.texto().slice(0, 44),
    `${radio.texto()} · cuaderno ${cuaderno.tiene.size}/6`,
    largo ? largo.texto().slice(0, 44) : 'Largo: —',
    ...(historia ? [`${emisora.texto()}`.slice(0, 44), historia.texto().slice(0, 44)] : []),
    fase === 'tiza' ? 'X: empezar la noche' : `Oscuridad ${Math.round(U.uOscuridad.value * 100)} % (A)`,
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
  if (modo === 'escritorio') { controles.actualizar(dt); gestosEscritorio(t, dt); }
  ojo.getWorldPosition(cabeza);
  ojo.getWorldDirection(dirOjo);
  if (modo === 'xr') { cabezaObj.position.copy(cabeza); cabezaObj.quaternion.copy(ojo.quaternion); if (cabezaObj.parent !== scene) scene.add(cabezaObj); }

  if (frame) { leerXR(frame, renderer.xr.getReferenceSpace(), casa); leerBotones(frame, t); }

  if (modo) {
    colocarWalkie(t);
    // tiza: solo con la mano izquierda vacía (gafas) o con Z (ordenador)
    let punta = null, pinta = false;
    const tizaEnMano = !!(modo === 'xr' && manoI && !manoI.objeto);
    barraTiza.visible = tizaEnMano;
    if (tizaEnMano) { punta = puntaTiza.getWorldPosition(new THREE.Vector3()); pinta = gatilloIzq; }
    if (modo === 'escritorio' && teclas.has('KeyZ')) { punta = puntoMirado(); pinta = !!punta; }
    const pintando = tiza.actualizar(punta, pinta, t, dt, cabeza);
    if (pintando) { sonido?.tiza(tiza.ultimoPunto, tiza.velocidad); vibrar('left', 0.12 + Math.min(0.3, tiza.velocidad * 0.4), 30); }
    else sonido?.tizaCalla();

    if (t - (rehacerMapa.t || 0) > 0.8) { rehacerMapa.t = t; rehacerMapa(); }
    const s = mapa.listo ? mapa.salaEn(cabeza) : null;
    if (s !== salaActual) { salaActual = s; if (s) { informe.log(`Entras en: ${s.rol} (${s.area.toFixed(1)} m²)`); sonido?.ponerEco(s.area); } }

    if (tApagon >= 0) {
      const k = Math.min(1, (t - tApagon) / 20);
      U.uOscuridad.value = TENUE + (NIVELES[nivel] - TENUE) * k * k;
      if (k >= 1) { tApagon = -1; informe.log('Apagón completo'); }
    }

    if (largo) {
      largo.actualizar(dt, { ojo: cabeza, dir: dirOjo, luzPos: U.uLuzPos.value, luzDir: U.uLuzDir.value, cosLuz: Math.cos(0.38), carga: U.uCarga.value, t });
      if (largo.estado === 'asomando' && largo.umbral && largo.umbral.c.distanceTo(cabeza) < 2.5 && Math.floor(t * 1.2) !== Math.floor((t - dt) * 1.2)) vibrar('right', 0.35, 60);
      if (FASE3) {
        radio.peligro = largo.peligro;                     // la estática avisa
        dinamo.gastoExtra = largo.enLuz ? 2 : 1;          // la linterna gasta el doble mientras le da
        if (largo.latido && Math.floor(t * 1.1) !== Math.floor((t - dt) * 1.1)) { vibrar('left', 0.18, 50); vibrar('right', 0.18, 50); }
      }
    }
    reparto.actualizar(cabeza, ojo, fase === 'noche' && t - tApagon > 0);
    if (emisora) { emisora.actualizar(t, dt, { forzarVoz: teclas.has('KeyU') }); historia.actualizar(t, dt); colocarSubtitulo(); }

    manos.actualizar(t, dt);
    camaraF.actualizar(t, dt);
    cubeta.actualizar(t, dt);
    sal.actualizar(t, dt, p => manos.apoyo(p));
    fax.actualizar(t, dt);
    cuerda.actualizar(t, dt);
    cuaderno.actualizar(t, dt);
    radio.actualizar(t, dt);
    secarEnMano(t, dt);
    alumbrarPapeles();
  }

  dinamo.actualizar(t, dt, { forzarGiro: teclas.has('KeyC') ? 1.6 : 0 });
  // cuando el Largo se esfuma bajo la luz, la linterna titubea (largo.parpadeo: segundos que quedan)
  if (largo?.parpadeo > 0) {
    largo.parpadeo = Math.max(0, largo.parpadeo - dt);
    const k = Math.sin(t * 61) * Math.sin(t * 23) > 0.1 ? 0.15 : 1;
    U.uCarga.value *= k; dinamo.luz.intensity *= k;
  }
  actualizarLuz(linterna, ojo, t);
  esfera.position.copy(cabeza);
  camara.actualizar(t);
  if (t - tPanel > 0.5 && panel.mesh.visible && modo) { pintarPanel(); tPanel = t; }
  renderer.render(scene, cam);
}
renderer.setAnimationLoop(bucle);

function vibrar(lado, fuerza, ms) {
  const s = renderer.xr.getSession?.(); if (!s) return;
  for (const src of s.inputSources) if (src.handedness === lado) src.gamepad?.hapticActuators?.[0]?.pulse?.(fuerza, ms);
}

const ray = new THREE.Raycaster();
function puntoMirado() {
  ray.set(cabeza, dirOjo); ray.far = 2.5;
  const mallas = [];
  for (const t of casa.trozos.values()) if (t.info.orientacion === 'vertical') mallas.push(t.grupo.userData.sombra);
  const hit = ray.intersectObjects(mallas, false)[0];
  return hit ? hit.point : null;
}

// ---------- gafas ----------
// Grip: coger / soltar (pulsar otra vez suelta). Lo que se agarra sin moverlo (el borde de la cubeta,
// la manivela) se suelta al dejar de apretar. Gatillo: usar lo que tienes; con la izquierda vacía, tiza.
function leerBotones(frame, t) {
  for (const src of frame.session.inputSources) {
    const gp = src.gamepad; if (!gp) continue;
    const prev = botonesPrevios.get(src) || [];
    const pulsado = i => gp.buttons[i]?.pressed && !prev[i];
    const soltado = i => !gp.buttons[i]?.pressed && prev[i];
    const m = src.handedness === 'left' ? manoI : src.handedness === 'right' ? manoD : null;
    if (m && emisora && m.objeto === walkie) {
      const x = gp.axes[2] || 0, antes = canalStick.get(src) || 0;
      const ahora = x > 0.7 ? 1 : x < -0.7 ? -1 : 0;
      if (ahora && ahora !== antes) emisora.cambiarCanal(ahora);
      canalStick.set(src, ahora);
      if (pulsado(3)) emisora.encendido ? emisora.apagar() : emisora.encender();
    }
    if (m) {
      if (pulsado(1)) agarrar(m);
      if (soltado(1) && m.objeto?.userData.agarre.fijo) manos.soltar(m);
      if (pulsado(0)) manos.usar(m, true, t);
      if (soltado(0)) manos.usar(m, false, t);
    }
    if (src.handedness === 'left') {
      gatilloIzq = !!gp.buttons[0]?.pressed;
      if (pulsado(4)) fase === 'tiza' ? empezarNoche(t) : largo.forzarAsomo(cabeza, dirOjo); // X
      if (pulsado(5)) largo.forzarPasos(cabeza);                                               // Y
    }
    if (src.handedness === 'right') {
      if (pulsado(4)) nivelOscuridad(nivel + 1);                 // A
      if (pulsado(5)) panel.mesh.visible = !panel.mesh.visible; // B
    }
    botonesPrevios.set(src, gp.buttons.map(b => b.pressed));
  }
}

function agarrar(m, rayo = null) {
  if (m.objeto) { const o = manos.soltar(m); if (o) informe.log(`Sueltas: ${o.userData.nombre || (o.userData.esFoto ? 'la foto' : 'algo')}`); return; }
  const o = manos.cercano(m, rayo);
  if (!o) return;
  if (manos.coger(m, o)) {
    informe.log(`Coges: ${o.userData.nombre || (o.userData.esFoto ? 'la foto' : o.userData.agarre.fijo ? 'el borde' : 'algo')}`);
    vibrar(m.lado === 'izq' ? 'left' : 'right', 0.25, 40);
  }
}

function crearSonidoYLargo() {
  sonido = new Sonido(cam);
  sonido.escena = scene;
  sonido.despertar().then(() => sonido.encenderZumbido());
  largo = FASE3 ? new LargoF3(scene, sonido, informe, cuerpoLargo) : new Largo(scene, sonido, informe);
  if (FASE3) {
    largo.alEmpujar = u => sal.romper?.(u);
    largo.alGolpe = () => { vibrar('left', 0.6, 120); vibrar('right', 0.6, 120); };
    cuerpoLargo.then(c => { if (!c) informe.log('ERROR: no se pudo cargar el modelo del Largo (assets/largo.bin)'); });
  }
  largo.sellados = new Set(sal.sellados);
  largo.mapa = mapa; sonido.mapa = mapa;
  largo.ponerUmbrales(tiza.umbrales());
  window.__f2.sonido = sonido; window.__f2.largo = largo;
  if (FASE4) crearHistoria();
}

// ---------- F4: la emisora y la historia ----------
function crearHistoria() {
  emisora = new Emisora({ sonido, radio, walkie, informe, cargarVoz });
  radio.alPulsar = on => emisora.pulsar(on);
  emisora.alSubtitulo = (texto, quien, canal) => subtitular(texto, canal);
  const j = {
    get cabeza() { return cabeza; }, get dirOjo() { return dirOjo; }, get sala() { return salaActual; },
    get puesto() { return walkieColocado && mapa.listo ? mapa.salaEn(inicio) : null; }, get inicio() { return inicio; },
    get walkieColocado() { return walkieColocado; }, get largo() { return largo; }, U, scene,
    empezarNoche: () => empezarNoche(reloj.elapsedTime), vibrar,
    // la guía (pista de luz, partes, el puesto): los objetos que la historia puede señalar
    objetos: { walkie, tiza: barraTiza, qsl, cuaderno: cuaderno.grupo, sal: sal.bote, fax: fax.grupo, camara: camaraF.grupo, cubeta: cubeta.grupo },
    reparto: nombre => reparto.objetos.find(o => o.nombre === nombre && o.aparecido)?.obj || null,
    // el parte de la tiza: una hoja del fax que ya está en la mesa del puesto, a la derecha del cargador
    ponerParte: contenido => {
      if (!puestoF4) return null;
      const hoja = crearHoja(contenido).malla;
      const g = new THREE.Group(); g.add(hoja);
      g.userData.nombre = 'parte de Tomás';
      hacerPapel(hoja);
      manos.registrar(g, { radio: 0.12, plano: true, pos: [0, 0.03, -0.12], rot: [-0.9, 0, 0] });
      g.position.copy(sitioPuesto('parte')); g.rotation.set(-Math.PI / 2, puestoF4.yaw, 0, 'YXZ');
      scene.add(g);
      return g;
    },
    crearPapel: texto => {
      const g = crearPaginaSuelta(texto, 0);
      hacerPapel(g.userData.papel);
      manos.registrar(g, { radio: 0.09, plano: true, pos: [0.02, 0.04, -0.11], rot: [-0.95, -0.15, 0.08] });
      g.position.copy(walkie.position).add(new THREE.Vector3(-0.1, 0.004, 0.12)); g.rotation.set(-Math.PI / 2, 0, 0.3);
      scene.add(g);
      informe.log('Aparece una hoja húmeda junto al walkie');
      return g;
    },
  };
  historia = new Historia({ emisora, fax, camaraF, camara, sal, tiza, radio, cubeta, dinamo, manos, informe, renderer, j });
  reparto.permitir = nombre => historia.permitido(nombre);
  window.__f2.emisora = emisora; window.__f2.historia = historia;
}

// Subtítulos: lo que se dice por la radio, en una tira delante de los ojos (canal y texto)
const subt = (() => {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 160;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.078), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false }));
  m.renderOrder = 99; m.visible = false; m.userData.noEnFoto = true;
  scene.add(m);
  return { c, tex, m };
})();
function subtitular(texto, canal) {
  subt.m.visible = !!texto;
  if (!texto) return;
  const x = subt.c.getContext('2d');
  x.clearRect(0, 0, 1024, 160);
  x.fillStyle = 'rgba(0,0,0,0.6)'; x.fillRect(0, 0, 1024, 160);
  x.fillStyle = '#9fd39a'; x.font = 'bold 26px monospace'; x.fillText(canal ? `CANAL ${canal}` : 'INTERFERENCIA', 20, 34);
  x.fillStyle = '#f2efe6'; x.font = '30px system-ui, sans-serif';
  const pal = texto.split(' '); let l = '', y = 74;
  for (const p of pal) { if (x.measureText(l + p).width > 980) { x.fillText(l, 20, y); y += 38; l = ''; if (y > 150) break; } l += p + ' '; }
  if (y <= 150) x.fillText(l, 20, y);
  subt.tex.needsUpdate = true;
}
function colocarSubtitulo() {
  if (!subt.m.visible) return;
  const arriba = new THREE.Vector3(0, 1, 0);
  subt.m.position.copy(cabeza).addScaledVector(dirOjo, 0.6).addScaledVector(arriba, -0.17);
  subt.m.lookAt(cabeza);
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
  manos.pinchar = true;
  crearSonidoYLargo();
  informe.log('Sesión abierta. Funciones: ' + (session.enabledFeatures ? [...session.enabledFeatures].join(', ') : '?'));
  session.addEventListener('end', () => { informe.log(`Sesión cerrada · fps mínimo ${fpsMin}`); pasarela.detener(); mostrarInforme(); modo = null; $('#intro').style.display = ''; });
  await renderer.xr.setSession(session);
  pasarela.alEntrar(); // solo si ya hay permiso: pedirlo dentro cerraría la sesión
  $('#intro').style.display = 'none';
  for (let i = 0; i < 2; i++) {
    const grip = renderer.xr.getControllerGrip(i);
    scene.add(grip);
    grip.addEventListener('connected', e => {
      if (e.data.handedness === 'right') {
        manoD = manos.nueva('der', grip);
        manos.coger(manoD, linterna);
      } else {
        manoI = manos.nueva('izq', grip);
        grip.add(barraTiza, puntaTiza);
        grip.add(panel.mesh); panel.mesh.position.set(0, 0.035, 0.06); panel.mesh.rotation.set(-1.2, 0, 0);
      }
    });
  }
  tInicio = reloj.elapsedTime;
}

// ---------- ordenador ----------
// Dos manos fijas delante de la cámara. Q / E: coger o soltar con la izquierda / derecha lo que miras.
// Clic izquierdo / derecho: gatillo de la mano derecha / izquierda. Teclas mantenidas para los gestos:
// V visor · R mecer (Mayús+R a lo bruto) · F sacudir · C manivela · T inclinar el bote · Z tiza.
const anclaI = new THREE.Object3D(), anclaD = new THREE.Object3D();
const REPOSO_I = new THREE.Vector3(-0.17, -0.19, -0.36), REPOSO_D = new THREE.Vector3(0.17, -0.19, -0.36);
function gestosEscritorio(t, dt) {
  for (const [a, reposo] of [[anclaI, REPOSO_I], [anclaD, REPOSO_D]]) {
    a.position.copy(reposo);
    const m = a === anclaI ? manoI : manoD;
    // sacudir: la mano que tiene una foto va y viene muy rápido
    if (teclas.has('KeyF') && m.objeto?.userData.esFoto) a.position.x += Math.sin(t * 26) * 0.06;
    // mecer: la mano que agarra el borde sube y baja
    if (teclas.has('KeyR') && m.objeto === cubeta.borde) a.position.y += teclas.has('ShiftLeft') || teclas.has('ShiftRight') ? Math.sin(t * 2 * Math.PI * 2.2) * 0.07 : Math.sin(t * 2 * Math.PI * 0.8) * 0.03;
    // manivela: la mano que agarra el asa da vueltas
    if (teclas.has('KeyC') && m.objeto === dinamo.asa) { a.position.x += Math.cos(t * 9) * 0.03; a.position.y += Math.sin(t * 9) * 0.03; }
    // verter sal: la mano va encima de lo que miras (la cubeta, el suelo de una puerta)
    if (teclas.has('KeyT') && m.objeto === sal.bote) {
      const hit = puntoSuelo();
      if (hit) {
        // que la boca del bote (no la mano) quede 20 cm encima de donde miras
        const meta = hit.add(new THREE.Vector3(0, 0.2, 0));
        a.updateMatrixWorld(true);
        const boca = sal.boca.getWorldPosition(new THREE.Vector3()), mano = a.getWorldPosition(new THREE.Vector3());
        a.position.copy(cam.worldToLocal(mano.add(meta.sub(boca))));
      }
    }
    // cámara a la cara con V
    if (teclas.has('KeyV') && m.objeto === camaraF.grupo) a.position.set(-0.045, -0.035, -0.12);
  }
  camaraF.forzarVisor = false;
  // inclinar el bote de sal
  if (sal.bote.userData.agarre.cogido) sal.bote.rotation.z += ((teclas.has('KeyT') ? -2.3 : 0) - sal.bote.rotation.z) * Math.min(1, dt * 5);
}
// Lo que miras hacia abajo: la superficie (mesa, lavabo, suelo) que corta la vista, a menos de 2 m
function puntoSuelo() {
  for (let d = 0.2; d < 2; d += 0.02) {
    const p = cabeza.clone().addScaledVector(dirOjo, d);
    if (cubeta.contiene(p, 0.06) || p.y <= manos.apoyo(p) + 0.005) {
      // cerca de la cubeta, apunta a su centro (en el ordenador no hay muñeca para afinar)
      const c = cubeta.grupo.getWorldPosition(new THREE.Vector3());
      if (cubeta.grupo.parent && Math.hypot(p.x - c.x, p.z - c.z) < 0.35 && Math.abs(p.y - c.y) < 0.2) return c.setY(c.y + 0.03);
      return p;
    }
  }
  return null;
}
function rayoVista() { return new THREE.Ray(cabeza.clone(), dirOjo.clone()); }
function cercaDelFax() { return fax.grupo.visible && fax.grupo.parent && fax.grupo.getWorldPosition(new THREE.Vector3()).distanceTo(cabeza) < 1.9; }

function entrarEscritorio() {
  modo = 'escritorio';
  $('#intro').style.display = 'none';
  $('#ayuda-escritorio').style.display = 'block';
  scene.background = new THREE.Color(0x000000);
  const trozos = casaFalsa();
  trozos.forEach((t, i) => casa.actualizar('falso' + i, t, 0));
  scene.add(fondoSimulado(trozos));
  controles = new Controles(cam, renderer.domElement);
  cam.add(anclaI, anclaD);
  manoI = manos.nueva('izq', anclaI); manoD = manos.nueva('der', anclaD);
  manos.coger(manoD, linterna);
  camara.luzMin = 0.7;
  cam.add(panel.mesh); panel.mesh.position.set(0.17, 0.1, -0.3); panel.mesh.visible = true;
  tInicio = reloj.elapsedTime;
  crearSonidoYLargo();
  informe.log('Modo ordenador: casa falsa (puesto, pasillo, baño y la del fax)');
  const dom = renderer.domElement;
  dom.addEventListener('contextmenu', e => e.preventDefault());
  dom.addEventListener('mousedown', e => {
    sonido.despertar();
    if (document.pointerLockElement !== dom) { dom.requestPointerLock(); return; }
    const t = reloj.elapsedTime;
    if (e.button === 0) manos.usar(manoD, true, t);
    if (e.button === 2) manos.usar(manoI, true, t);
  });
  addEventListener('mouseup', e => { const t = reloj.elapsedTime; if (e.button === 0) manos.usar(manoD, false, t); if (e.button === 2) manos.usar(manoI, false, t); });
  addEventListener('keyup', e => teclas.delete(e.code));
  addEventListener('keydown', e => {
    if (e.repeat) return;
    teclas.add(e.code);
    const t = reloj.elapsedTime;
    // cerca del fax, los números marcan
    const k = e.key;
    if (cercaDelFax() && /^[0-9*#]$/.test(k)) { fax.pulsar(k); return; }
    if (/^Digit[1-4]$/.test(e.code)) nivelOscuridad(+e.code.slice(5) - 1);
    if (e.code === 'KeyQ') agarrarEscritorio(manoI);
    if (e.code === 'KeyE') agarrarEscritorio(manoD);
    if (e.code === 'KeyH') panel.mesh.visible = !panel.mesh.visible;
    if (e.code === 'KeyM') { tiza.trazarAuto(marcasFalsas()); informe.log('Marcas automáticas de la casa falsa'); }
    if (e.code === 'KeyN') empezarNoche(t);
    if (e.code === 'KeyP') largo.forzarAsomo(cabeza, dirOjo);
    if (e.code === 'KeyO') largo.forzarPasos(cabeza);
    if (e.code === 'KeyI') largo.seguir();
    if (e.code === 'KeyB') mostrarTodo();
    if (FASE3 && e.code === 'KeyJ') { const l = ['dedos', 'cara', 'cuerpo', 'retirarse', 'quieto', 'ladear', 'empujar', 'caminar', 'dormido']; demoI = (demoI + 1) % l.length; largo.demo(l[demoI], cabeza); }
    if (FASE3 && e.code === 'KeyK') largo.pararDemo();
    if (emisora && e.code === 'Comma') emisora.cambiarCanal(-1);
    if (emisora && e.code === 'Period') emisora.cambiarCanal(1);
    if (emisora && e.code === 'KeyX') emisora.encendido ? emisora.apagar() : emisora.encender();
  });
}
// En el ordenador la foto recién salida se coge con Q aunque cuelgue fuera de la vista
let demoI = -1;
function agarrarEscritorio(m) {
  if (!m.objeto && camaraF.expulsando?.listo) { const f = camaraF.expulsando.foto; if (manos.coger(m, f)) { informe.log('Coges la foto recién salida'); return; } }
  // soltar en el ordenador: lo que tienes va adonde miras (la ranura del fax, una pinza, la cubeta, la mesa)
  if (m.objeto && !m.objeto.userData.agarre.fijo) {
    const o = m.objeto, r = rayoVista();
    const anclas = [fax.ranura, ...cuerda.pinzas.map(z => z.obj)].filter(x => x.parent && visibleDe(x));
    let destino = null, dm = 0.14;
    for (const x of anclas) {
      const q = x.getWorldPosition(new THREE.Vector3()), a = q.clone().sub(r.origin).dot(r.direction);
      if (a < 0 || a > 1.8) continue;
      const d = r.distanceToPoint(q);
      if (d < dm) { dm = d; destino = q; }
    }
    if (!destino) {
      const h = puntoSuelo();
      if (h) destino = h.add(new THREE.Vector3(0, 0.06, 0));
      // en la cubeta solo caben fotos: lo demás se deja en el borde del lavabo, hacia ti
      if (h && !o.userData.esFoto && cubeta.contiene(h, 0.1)) destino.add(cabeza.clone().sub(h).setY(0).normalize().multiplyScalar(0.22));
    }
    if (destino) { o.updateMatrixWorld(); o.parent.worldToLocal(destino); o.position.copy(destino); }
  }
  agarrar(m, rayoVista());
}
function visibleDe(o) { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; }
function mostrarTodo() {
  for (const o of reparto.objetos) { o.obj.visible = true; o.aparecido = true; }
  informe.log('Depuración: todos los objetos a la vista');
}

// ---------- tarjeta QSL ----------
function crearQSL() {
  const c = document.createElement('canvas'); c.width = 560; c.height = 360;
  const x = c.getContext('2d');
  x.fillStyle = '#efe6cf'; x.fillRect(0, 0, 560, 360);
  x.fillStyle = '#8f2a20'; x.fillRect(0, 0, 560, 74);
  x.fillStyle = '#efe6cf'; x.font = 'bold 46px Georgia, serif'; x.fillText('EA7 · LECHUZA', 24, 52);
  x.fillStyle = '#2a2622'; x.font = '22px Georgia, serif';
  x.fillText('Harinera Santa Rosa · Córdoba', 24, 112);
  x.fillText('27.065 MHz · canal 7 · QSL confirmado', 24, 146);
  x.font = 'bold 34px monospace';
  // cifra a cifra: donde hay «·», una mancha de agua se ha comido el número
  let px = 24;
  for (const ch of 'FAX  ' + QSL_FAX) {
    const w = x.measureText(ch === '·' ? '0' : ch).width;
    if (ch === '·') { x.fillStyle = 'rgba(90,70,40,0.55)'; x.beginPath(); x.ellipse(px + w / 2, 210, 15, 20, 0.3, 0, 7); x.fill(); }
    else { x.fillStyle = '#2a2622'; x.fillText(ch, px, 222); }
    px += w;
  }
  x.font = 'italic 26px "Segoe Script", "Bradley Hand", cursive';
  x.fillText('Si ves algo, mándamelo. —T.', 24, 300);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.09), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, side: THREE.DoubleSide }));
  const g = new THREE.Group(); g.add(m);
  m.castShadow = true;
  g.userData.nombre = 'tarjeta QSL';
  return g;
}

// ---------- portada ----------
function mostrarInforme() {
  const txt = localStorage.getItem(CLAVE_INFORME);
  if (!txt) return;
  $('#informe').textContent = txt; $('#informe-caja').hidden = false;
}
$('#copiar').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('#informe').textContent); $('#copiar').textContent = 'Copiado'; }
  catch (e) { const r = document.createRange(); r.selectNodeContents($('#informe')); getSelection().removeAllRanges(); getSelection().addRange(r); }
});
$('#escritorio').addEventListener('click', entrarEscritorio);
$('#entrar').addEventListener('click', entrarXR);
pasarela.montarBoton($('#entrar').parentElement);
mostrarInforme();
(async () => {
  const ok = navigator.xr && await navigator.xr.isSessionSupported('immersive-ar').catch(() => false);
  $('#entrar').disabled = !ok;
  $('#estado').textContent = ok ? 'Listo. Ponte las gafas y entra.' : 'Este navegador no abre realidad mixta. Usa el de las Quest, o prueba en el ordenador.';
})();
window.__f2 = {
  scene, casa, camara, camaraF, pasarela, cubeta, sal, fax, cuerda, dinamo, manos, radio, U, informe, renderer, tiza, mapa, reparto, teclas,
  get cabeza() { return cabeza; }, get manoI() { return manoI; }, get manoD() { return manoD; },
  avanzar: (seg, paso = 1 / 30) => { for (let k = 0; k < seg / paso; k++) bucle(0, null, paso); },
  empezarNoche: () => empezarNoche(reloj.elapsedTime), mostrarTodo, agarrar: (lado, obj) => manos.coger(lado === 'izq' ? manoI : manoD, obj),
  soltar: lado => manos.soltar(lado === 'izq' ? manoI : manoD), soltarMirando: lado => agarrarEscritorio(lado === 'izq' ? manoI : manoD), usar: (lado, on = true) => manos.usar(lado === 'izq' ? manoI : manoD, on, reloj.elapsedTime),
};
Object.defineProperty(window.__f2, 'controles', { get: () => controles });
