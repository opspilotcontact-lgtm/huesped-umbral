// Reparto de objetos por la casa (provisionales hasta F2). Lo fijo va donde manda su papel: el fax en la sala
// más lejana, contra tu pared; la cubeta junto a la cruz del grifo; la cuerda cruzando el pasillo.
// Lo demás cae en habitaciones distintas en cada partida, y nada aparece a la vista: surge cuando no miras.
import * as THREE from 'three';

export const PAGINAS = [
  'Agua y sal. Sin sal no sale. Mecer despacio, como una cuna.',
  'Los ojos: cerrados, duerme. Abiertos, mira. Si mira, no pases.',
  'Los dedos son lo que le falta. Con cuatro, no apartes la vista.',
  'La mano dice adónde va. T. tiene el plano. Su fax: el número que no se lee es un 3.',
  'Cuando está al otro lado de la puerta, oye respirar. Aguanta el aire.',
  'El espejo no se mira. Lo que hay en el agua, tampoco.',
];
// F4 usa el acertijo del doc: la QSL dice «957 5· ·3 41», el camionero del 19 da el 6 y esta página el 0
export const PAGINAS_F4 = PAGINAS.map((t, i) => (i === 3 ? 'La mano dice adónde va. T. tiene el plano. Al margen: Recado: llamar a T. a la oficina. Ojo, que el 0 se lo come la tarjeta.' : t));

export class Reparto {
  constructor(scene, casa, mapa, informe, semilla) {
    this.scene = scene; this.casa = casa; this.mapa = mapa; this.informe = informe;
    this.semilla = semilla; this.azar = mulberry32(semilla);
    this.objetos = []; this.raiz = new THREE.Group(); scene.add(this.raiz);
    this.hecho = false;
    this.fabricas = {}; // F2: objetos definitivos por nombre (si no hay, el provisional)
  }

  limpiar() { this.raiz.clear(); this.objetos = []; this.usados = []; this.hecho = false; this.azar = mulberry32(this.semilla); }

  // umbrales: los de la tiza; inicio: el puesto
  repartir(umbrales) {
    this.limpiar();
    const m = this.mapa;
    if (!m.listo) return false;
    const salas = m.salas.filter(s => s.rol !== 'sin puerta');
    const otras = salas.filter(s => s !== m.puesto);
    const log = [];

    // el fax: en la pared más alejada de la entrada de su sala
    const salaFax = m.fax;
    const sFax = this.sitioLejos(salaFax);
    if (sFax) { this.poner(this.fabricas.fax?.() || crearFax(), sFax, salaFax, 'fax', { pared: true, fijo: true }); log.push(`fax → ${salaFax.rol}`); }

    // la cubeta: junto a la cruz, sobre el lavabo si hay plano cerca
    const cruz = umbrales.find(u => u.tipo === 'cruz');
    if (cruz) {
      const sobre = this.superficieCerca(cruz.c, 0.9);
      const p = sobre ? sobre.clone().addScaledVector(new THREE.Vector3(cruz.n.x, 0, cruz.n.z).normalize(), 0.16) : cruz.c.clone().addScaledVector(cruz.n, 0.28).setY(0);
      if (!sobre) p.y = 0;
      this.poner(this.fabricas.cubeta?.() || crearCubeta(), p, m.agua, 'cubeta', { fijo: true, mirar: cruz.n });
      log.push(`cubeta → ${sobre ? 'sobre el lavabo' : 'en el suelo, bajo la cruz'}`);
    } else log.push('cubeta → falta la cruz del grifo');

    // la cuerda de Pilar, de pared a pared del pasillo
    const pasillo = m.salas.find(s => s.rol === 'pasillo');
    if (pasillo) { const c = this.cuerda(pasillo); if (c) log.push('cuerda → pasillo'); }
    else log.push('cuerda → no hay pasillo');

    // lo repartido: nunca dos veces seguidas en la misma sala, la cámara nunca en el puesto
    const sueltos = [
      ['cámara', this.fabricas['cámara']?.() || crearCaja(0.13, 0.09, 0.1, 0x2a2826, 'CÁMARA'), s => s !== m.puesto],
      ['saco de sal', this.fabricas['saco de sal']?.() || crearCaja(0.26, 0.34, 0.12, 0xcfc6b4, 'SAL GORDA 3 kg'), s => true],
      ['cargador', crearCaja(0.1, 0.02, 0.1, 0x3a3226, 'CARGADOR 10'), s => s !== m.puesto],
      ['cargador', crearCaja(0.1, 0.02, 0.1, 0x3a3226, 'CARGADOR 10'), s => true],
      ['pilas', this.fabricas.pilas?.() || crearCaja(0.07, 0.065, 0.025, 0x7a2a1f, 'PETACA 4,5 V'), s => s !== m.puesto],
      ['rollo del fax', this.fabricas['rollo del fax']?.() || crearCaja(0.24, 0.1, 0.1, 0xe7dfcc, 'PAPEL TÉRMICO'), s => s !== m.fax],
      ...(this.paginas || PAGINAS).map((t, i) => [`página ${i + 1} del cuaderno`, this.fabricas.pagina?.(t, i + 1) || crearPagina(t, i + 1), s => true]),
    ];
    const pool = otras.length ? otras : salas;
    let ultima = null;
    for (const [nombre, obj, vale] of sueltos) {
      const posibles = pool.filter(s => vale(s) && (pool.length < 2 || s !== ultima));
      const sala = posibles.length ? posibles[Math.floor(this.azar() * posibles.length)] : pool[0];
      const sitio = (nombre === 'saco de sal' ? null : this.superficieEn(sala)) || this.sitioPared(sala);
      if (!sitio) continue;
      this.poner(obj, sitio, sala, nombre, { pared: !sitio.sobreMueble });
      ultima = sala;
      log.push(`${nombre} → ${sala.rol}`);
    }
    this.informe.log(`Reparto (semilla ${this.semilla}): ${log.join(' · ')}`);
    this.hecho = true;
    return true;
  }

  poner(obj, p, sala, nombre, { pared = false, fijo = false, mirar = null } = {}) {
    obj.position.copy(p);
    if (pared) {
      const w = this.mapa.paredCercana(p);
      if (w) { obj.position.copy(w.punto).addScaledVector(w.n, (obj.userData.fondo || 0.1) / 2 + 0.03); obj.position.y = p.y; obj.rotation.y = Math.atan2(w.n.x, w.n.z); }
    } else if (mirar) obj.rotation.y = Math.atan2(mirar.x, mirar.z);
    else obj.rotation.y = this.azar() * Math.PI * 2;
    obj.position.y += obj.userData.agarre?.alturaApoyo || 0;
    obj.visible = false;
    obj.traverse(o => { o.castShadow = true; o.receiveShadow = true; });
    this.raiz.add(obj);
    this.objetos.push({ obj, sala, nombre, fijo, aparecido: false });
  }

  // Cada fotograma tras el apagón: lo que aún no ha salido aparece cuando no lo miras.
  actualizar(ojo, camara, activo) {
    if (!activo) return;
    const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camara.projectionMatrix, camara.matrixWorldInverse));
    for (const o of this.objetos) {
      if (o.aparecido || (this.permitir && !this.permitir(o.nombre))) continue; // F4: nada antes de que la historia lo pida
      const lejos = o.obj.position.distanceTo(ojo) > 1.3;
      if (lejos && !fr.containsPoint(o.obj.position)) { o.obj.visible = true; o.aparecido = true; }
    }
  }

  // ---------- sitios ----------
  sitioLejos(sala) {
    const cands = this.mapa.sitios(sala, { min: 2, max: 3 });
    if (!cands.length) return sala.centro.clone();
    const refs = sala.puertas.length ? sala.puertas.map(u => u.pie()) : [this.mapa.puesto.centro];
    let mejor = cands[0], dm = -1;
    for (const c of cands) { const d = Math.min(...refs.map(r => r.distanceTo(c))); if (d > dm) { dm = d; mejor = c; } }
    return mejor;
  }
  sitioPared(sala) {
    const c = this.mapa.sitios(sala, { min: 2, max: 3 }).filter(q => !this.usados.some(u => u.distanceTo(q) < 0.3));
    const q = c.length ? c[Math.floor(this.azar() * c.length)].clone() : sala.centro.clone().add(new THREE.Vector3((this.azar() - 0.5) * 0.5, 0, (this.azar() - 0.5) * 0.5));
    this.usados.push(q);
    return q;
  }
  // un mueble (mesa, cómoda, sofá) de esa sala
  superficieEn(sala) {
    if (this.azar() < 0.4) return null; // a veces, en el suelo
    const opciones = [];
    for (const t of this.casa.trozos.values()) {
      const i = t.info;
      if (i.tipo !== 'plano' || i.orientacion !== 'horizontal') continue;
      const p = new THREE.Vector3().setFromMatrixPosition(i.matriz);
      if (p.y < 0.3 || p.y > 1.3 || this.mapa.salaEn(p) !== sala) continue;
      if (this.objetos.some(o => o.fijo && o.obj.position.distanceTo(p) < 0.7)) continue; // el lavabo es de la cubeta
      opciones.push(p);
    }
    if (!opciones.length) return null;
    const p = opciones[Math.floor(this.azar() * opciones.length)].clone();
    p.x += (this.azar() - 0.5) * 0.2; p.z += (this.azar() - 0.5) * 0.2; p.y += 0.002;
    p.sobreMueble = true;
    return p;
  }
  superficieCerca(c, max) {
    let mejor = null, dm = max;
    for (const t of this.casa.trozos.values()) {
      const i = t.info;
      if (i.tipo !== 'plano' || i.orientacion !== 'horizontal') continue;
      const p = new THREE.Vector3().setFromMatrixPosition(i.matriz);
      if (p.y < 0.5 || p.y > 1.2) continue;
      const d = Math.hypot(p.x - c.x, p.z - c.z) + Math.abs(p.y - (c.y - 0.2)) * 0.5;
      if (d < dm) { dm = d; mejor = p; }
    }
    if (mejor) {
      // a 25 cm de la pared de la cruz, encima del plano
      mejor = new THREE.Vector3(c.x, mejor.y + 0.002, c.z);
    }
    return mejor;
  }

  // Cuerda a 1,9 m, cruzando el pasillo por su parte ancha, con tres pinzas.
  cuerda(sala) {
    const m = this.mapa, c = sala.centro;
    // eje largo del pasillo
    let sxx = 0, szz = 0, sxz = 0; const p = new THREE.Vector3();
    for (const k of sala.celdas) { m.centroK(k, p); const dx = p.x - c.x, dz = p.z - c.z; sxx += dx * dx; szz += dz * dz; sxz += dx * dz; }
    const ang = 0.5 * Math.atan2(2 * sxz, sxx - szz);
    const corto = new THREE.Vector3(-Math.sin(ang), 0, Math.cos(ang)); // perpendicular al eje largo
    const extremo = sgn => { const q = c.clone(); for (let d = 0; d < 3; d += 0.05) { q.copy(c).addScaledVector(corto, sgn * d); const k = m.k(q); if (k == null || !m.libre[k]) return q.addScaledVector(corto, sgn * 0.12); } return null; };
    const a = extremo(1), b = extremo(-1);
    if (!a || !b) return null;
    a.y = b.y = 1.9;
    const hecha = this.fabricas.cuerda?.(a, b);
    if (hecha) { this.poner(hecha, new THREE.Vector3(), sala, 'cuerda', { fijo: true }); hecha.rotation.set(0, 0, 0); hecha.position.set(0, 0, 0); return true; }
    const pts = []; for (let i = 0; i <= 24; i++) { const t = i / 24; const q = a.clone().lerp(b, t); q.y -= Math.sin(Math.PI * t) * 0.07; pts.push(q); }
    const g = new THREE.Group();
    const tubo = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.0028, 5), new THREE.MeshStandardMaterial({ color: 0xbdb5a3, roughness: 0.9 }));
    g.add(tubo);
    for (const t of [0.3, 0.45, 0.68]) {
      const q = pts[Math.round(t * 24)];
      const pinza = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.07, 0.01), new THREE.MeshStandardMaterial({ color: 0x9a7650, roughness: 0.8 }));
      pinza.position.copy(q).add(new THREE.Vector3(0, -0.025, 0));
      pinza.rotation.y = ang; pinza.rotation.z = (this.azar() - 0.5) * 0.3;
      g.add(pinza);
    }
    this.poner(g, new THREE.Vector3(), sala, 'cuerda', { fijo: true });
    g.rotation.set(0, 0, 0); g.position.set(0, 0, 0);
    return true;
  }
}

// ---------- objetos provisionales ----------
function etiqueta(txt, w = 256, h = 96, fondo = '#d8d0bd', tinta = '#2a2622', fuente = 'bold 30px monospace') {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = fondo; g.fillRect(0, 0, w, h);
  g.fillStyle = tinta; g.font = fuente; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(txt, w / 2, h / 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function crearCaja(w, h, d, color, txt) {
  const g = new THREE.Group();
  const caja = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.8 }));
  caja.position.y = h / 2;
  const tapa = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.86, Math.min(d * 0.6, w * 0.4)), new THREE.MeshStandardMaterial({ map: etiqueta(txt), roughness: 0.9 }));
  tapa.rotation.x = -Math.PI / 2; tapa.position.y = h + 0.001;
  g.add(caja, tapa);
  g.userData.fondo = d;
  return g;
}

function crearFax() {
  const g = crearCaja(0.32, 0.11, 0.27, 0xb9ae95, 'FAX · HARINERA');
  // teclado y la ranura del papel
  const teclas = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.07), new THREE.MeshStandardMaterial({ map: etiqueta('1 2 3  4 5 6  7 8 9  * 0 #', 256, 96, '#9c927d', '#1d1a16', '20px monospace'), roughness: 0.6 }));
  teclas.rotation.x = -Math.PI / 2; teclas.position.set(0.1, 0.112, 0.06);
  const pantalla = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.018), new THREE.MeshStandardMaterial({ color: 0x18260f, emissive: 0x4f8a2a, emissiveIntensity: 0.25 }));
  pantalla.rotation.x = -Math.PI / 2; pantalla.position.set(0.1, 0.112, -0.02);
  const ranura = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.006, 0.02), new THREE.MeshStandardMaterial({ color: 0x111111 }));
  ranura.position.set(-0.03, 0.111, -0.1);
  g.add(teclas, pantalla, ranura);
  g.userData.fondo = 0.27;
  return g;
}

function crearCubeta() {
  const g = new THREE.Group();
  const naranja = new THREE.MeshStandardMaterial({ color: 0xc8571c, roughness: 0.45 });
  const W = 0.3, D = 0.24, H = 0.055, e = 0.006;
  const fondo = new THREE.Mesh(new THREE.BoxGeometry(W, e, D), naranja); fondo.position.y = e / 2;
  g.add(fondo);
  for (const [x, z, w, d] of [[0, D / 2, W, e], [0, -D / 2, W, e], [W / 2, 0, e, D], [-W / 2, 0, e, D]]) {
    const pared = new THREE.Mesh(new THREE.BoxGeometry(w, H, d), naranja); pared.position.set(x, H / 2, z); g.add(pared);
  }
  return g;
}

function crearPagina(txt, n) {
  const c = document.createElement('canvas'); c.width = 300; c.height = 420;
  const g = c.getContext('2d');
  g.fillStyle = '#e8e0cc'; g.fillRect(0, 0, 300, 420);
  g.strokeStyle = 'rgba(70,90,140,0.35)'; for (let y = 60; y < 420; y += 26) { g.beginPath(); g.moveTo(14, y); g.lineTo(286, y); g.stroke(); }
  g.fillStyle = '#23304f'; g.font = 'italic 22px Georgia, serif';
  const palabras = txt.split(' '); let linea = '', y = 82;
  for (const p of palabras) { if (g.measureText(linea + p).width > 260) { g.fillText(linea, 20, y); y += 26; linea = ''; } linea += p + ' '; }
  g.fillText(linea, 20, y);
  g.font = '16px Georgia, serif'; g.fillText(String(n), 270, 400);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.148, 0.207), new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.002;
  const gr = new THREE.Group(); gr.add(m); gr.userData.fondo = 0.21;
  return gr;
}

function mulberry32(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
