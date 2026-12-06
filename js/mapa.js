// Mapa de la casa: convierte lo escaneado (suelos y paredes) y las puertas marcadas con tiza en habitaciones.
// Rejilla de 15 cm sobre el suelo; las paredes bloquean salvo en el hueco de una puerta marcada.
// Cada zona conectada es una habitación. Sirve para repartir objetos, elegir el papel de cada sala,
// trazar las rutas del Largo y saber cuántas paredes hay entre un ruido y tu oído.
import * as THREE from 'three';

const C = 0.15;                 // lado de la celda
const GROSOR = 0.11;            // media pared, en metros
const AREA_MIN = 0.5;           // menos que esto no es una habitación

const _a = new THREE.Vector3(), _b = new THREE.Vector3();

export class Mapa {
  constructor() { this.salas = []; this.paredes = []; this.listo = false; this.version = -1; }

  // trozos: casa.trozos.values(); umbrales: lista de Umbral; inicio: Vector3 (donde está el puesto)
  rehacer(trozos, umbrales, inicio) {
    const suelos = [], paredes = [];
    for (const t of trozos) {
      const i = t.info;
      if (i.tipo !== 'plano' || !i.poligono) continue;
      const pts = i.poligono.map(q => new THREE.Vector3(q.x, 0, q.z).applyMatrix4(i.matriz));
      if (i.orientacion === 'horizontal') {
        const y = pts[0].y;
        if (i.etiqueta === 'floor' || (!i.etiqueta && y < 0.25) || (i.etiqueta !== 'ceiling' && i.etiqueta !== 'table' && y < 0.12)) suelos.push(pts);
      } else {
        const pared = segmentoPared(pts, i);
        if (pared) paredes.push(pared);
      }
    }
    this.paredes = paredes;
    this.puertas = umbrales.filter(u => u.tipo === 'puerta');

    // límites
    const caja = new THREE.Box3();
    (suelos.length ? suelos.flat() : paredes.flatMap(p => [p.a, p.b])).forEach(p => caja.expandByPoint(p));
    if (caja.isEmpty()) { this.listo = false; return; }
    this.x0 = caja.min.x - 0.3; this.z0 = caja.min.z - 0.3;
    this.nx = Math.ceil((caja.max.x - caja.min.x + 0.6) / C);
    this.nz = Math.ceil((caja.max.z - caja.min.z + 0.6) / C);
    const N = this.nx * this.nz;
    if (N > 250000) { this.listo = false; return; } // algo raro: no más de 75 × 75 m

    // libre = dentro de algún suelo y lejos de toda pared (salvo en el hueco de una puerta)
    this.libre = new Uint8Array(N);
    this.umbralK = new Uint8Array(N); // franja de una puerta: se anda por ella, pero separa habitaciones
    const p = new THREE.Vector3();
    for (let iz = 0; iz < this.nz; iz++) for (let ix = 0; ix < this.nx; ix++) {
      this.centro(ix, iz, p);
      let dentro = !suelos.length || suelos.some(s => dentroPoligono(p, s));
      if (dentro) for (const w of paredes) {
        if (distSegmento(p, w.a, w.b) < GROSOR && !this.enPuerta(p)) { dentro = false; break; }
      }
      this.libre[iz * this.nx + ix] = dentro ? 1 : 0;
      if (dentro && this.enPuerta(p)) this.umbralK[iz * this.nx + ix] = 1;
    }

    // habitaciones: zonas conectadas
    this.sala = new Int16Array(N).fill(-1);
    this.salas = [];
    const cola = new Int32Array(N);
    for (let k = 0; k < N; k++) {
      if (!this.libre[k] || this.umbralK[k] || this.sala[k] >= 0) continue;
      const id = this.salas.length, celdas = [];
      let ini = 0, fin = 0;
      cola[fin++] = k; this.sala[k] = id;
      while (ini < fin) {
        const c = cola[ini++]; celdas.push(c);
        const ix = c % this.nx, iz = (c / this.nx) | 0;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const jx = ix + dx, jz = iz + dz;
          if (jx < 0 || jz < 0 || jx >= this.nx || jz >= this.nz) continue;
          const j = jz * this.nx + jx;
          if (this.libre[j] && !this.umbralK[j] && this.sala[j] < 0) { this.sala[j] = id; cola[fin++] = j; }
        }
      }
      this.salas.push({ id, celdas, area: celdas.length * C * C });
    }
    // fuera lo diminuto (huecos entre muebles, restos)
    const vivas = this.salas.filter(s => s.area >= AREA_MIN);
    for (const s of this.salas) if (s.area < AREA_MIN) for (const c of s.celdas) { this.sala[c] = -1; this.libre[c] = 0; }
    vivas.forEach((s, i) => { s.id = i; for (const c of s.celdas) this.sala[c] = i; });
    this.salas = vivas;

    // forma de cada sala: centro y ancho (el pasillo es estrecho)
    for (const s of this.salas) {
      let mx = 0, mz = 0;
      for (const c of s.celdas) { this.centroK(c, p); mx += p.x; mz += p.z; }
      mx /= s.celdas.length; mz /= s.celdas.length;
      let sxx = 0, szz = 0, sxz = 0;
      for (const c of s.celdas) { this.centroK(c, p); const dx = p.x - mx, dz = p.z - mz; sxx += dx * dx; szz += dz * dz; sxz += dx * dz; }
      sxx /= s.celdas.length; szz /= s.celdas.length; sxz /= s.celdas.length;
      const tr = sxx + szz, det = sxx * szz - sxz * sxz, raiz = Math.sqrt(Math.max(0, tr * tr / 4 - det));
      s.centro = new THREE.Vector3(mx, 0, mz);
      s.ancho = Math.sqrt(12 * Math.max(0, tr / 2 - raiz));
      s.largo = Math.sqrt(12 * (tr / 2 + raiz));
      s.puertas = []; s.umbrales = []; s.rol = null;
    }

    // qué une cada puerta y a qué sala pertenece cada umbral
    for (const u of umbrales) {
      const r1 = this.salaEn(_a.copy(u.c).addScaledVector(u.n, 0.4));
      const r2 = this.salaEn(_b.copy(u.c).addScaledVector(u.n, -0.4));
      u.salas = [r1, r2].filter(r => r);
      for (const r of u.salas) { r.umbrales.push(u); if (u.tipo === 'puerta') r.puertas.push(u); }
    }

    // distancia a la pared más cercana, en celdas (para colocar cosas junto a la pared)
    this.dPared = new Uint8Array(N).fill(255);
    let ini = 0, fin = 0;
    for (let k = 0; k < N; k++) if (!this.libre[k]) { this.dPared[k] = 0; cola[fin++] = k; }
    while (ini < fin) {
      const c = cola[ini++], ix = c % this.nx, iz = (c / this.nx) | 0, d = this.dPared[c];
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const jx = ix + dx, jz = iz + dz;
        if (jx < 0 || jz < 0 || jx >= this.nx || jz >= this.nz) continue;
        const j = jz * this.nx + jx;
        if (this.dPared[j] > d + 1) { this.dPared[j] = d + 1; cola[fin++] = j; }
      }
    }

    this.ponerRoles(umbrales, inicio);
    this.listo = this.salas.length > 0;
  }

  // El puesto es donde empiezas; la del fax, la más lejana andando; el agua, donde está la cruz; el pasillo, la estrecha con dos puertas.
  ponerRoles(umbrales, inicio) {
    for (const s of this.salas) s.rol = null;
    const puesto = this.salaEn(inicio) || this.salaMasCercana(inicio);
    if (!puesto) return;
    puesto.rol = 'puesto';
    const dist = this.distancias(this.k(inicio) ?? puesto.celdas[0]);
    const alcanzables = this.salas.filter(s => s !== puesto && s.celdas.some(c => dist[c] < 1e9));
    const cruz = umbrales.find(u => u.tipo === 'cruz');
    const agua = cruz && cruz.salas[0];
    let fax = null, mejor = -1;
    for (const s of alcanzables) {
      if (s === agua && alcanzables.length > 1) continue;
      let m = 0; for (const c of s.celdas) m += dist[c];
      m /= s.celdas.length;
      const pasilloso = s.ancho < 1.6 && s.puertas.length >= 2;
      if (pasilloso && alcanzables.length > 2) m *= 0.5; // el fax no va en el pasillo si hay otra opción
      if (m > mejor) { mejor = m; fax = s; }
    }
    if (fax) fax.rol = 'fax';
    if (agua && !agua.rol) agua.rol = 'agua';
    const pasillos = this.salas.filter(s => !s.rol && s.puertas.length >= 2 && s.ancho < 1.6).sort((a, b) => a.ancho - b.ancho);
    if (pasillos[0]) pasillos[0].rol = 'pasillo';
    for (const s of this.salas) if (!s.rol) s.rol = s.celdas.some(c => dist[c] < 1e9) ? 'otra' : 'sin puerta';
    this.puesto = puesto; this.fax = fax || puesto; this.agua = agua || null;
  }

  // ---------- consultas ----------
  centro(ix, iz, out) { return out.set(this.x0 + (ix + 0.5) * C, 0, this.z0 + (iz + 0.5) * C); }
  centroK(k, out) { return this.centro(k % this.nx, (k / this.nx) | 0, out); }
  k(p) {
    const ix = Math.floor((p.x - this.x0) / C), iz = Math.floor((p.z - this.z0) / C);
    if (ix < 0 || iz < 0 || ix >= this.nx || iz >= this.nz) return null;
    return iz * this.nx + ix;
  }
  salaEn(p) {
    if (!this.sala) return null;
    const k = this.k(p);
    if (k == null) return null;
    if (this.sala[k] >= 0) return this.salas[this.sala[k]];
    // justo encima de una pared: mira las celdas vecinas
    const ix = k % this.nx, iz = (k / this.nx) | 0;
    for (let r = 1; r <= 2; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      const jx = ix + dx, jz = iz + dz;
      if (jx < 0 || jz < 0 || jx >= this.nx || jz >= this.nz) continue;
      const s = this.sala[jz * this.nx + jx];
      if (s >= 0) return this.salas[s];
    }
    return null;
  }
  salaMasCercana(p) {
    let mejor = null, dmin = Infinity;
    for (const s of this.salas) { const d = s.centro.distanceTo(_a.set(p.x, 0, p.z)); if (d < dmin) { dmin = d; mejor = s; } }
    return mejor;
  }
  enPuerta(p) {
    for (const u of this.puertas || []) {
      _a.subVectors(p, u.c); _a.y = 0;
      if (Math.abs(_a.dot(u.n)) < 0.3 && Math.abs(_a.dot(u.x)) < u.ancho / 2 - 0.02) return true;
    }
    return false;
  }

  // Distancias andando (en metros) desde una celda a todas.
  distancias(k0) {
    const N = this.nx * this.nz, d = new Float64Array(N).fill(1e9); // Float32 redondea y re-encola celdas: la cola se desborda
    if (k0 == null || !this.libre[k0]) return d;
    const cola = new Int32Array(N); let ini = 0, fin = 0;
    d[k0] = 0; cola[fin++] = k0;
    while (ini < fin) {
      const c = cola[ini++], ix = c % this.nx, iz = (c / this.nx) | 0;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const jx = ix + dx, jz = iz + dz;
        if (jx < 0 || jz < 0 || jx >= this.nx || jz >= this.nz) continue;
        const j = jz * this.nx + jx;
        if (this.libre[j] && d[j] > d[c] + C + 1e-9) { d[j] = d[c] + C; cola[fin++] = j; }
      }
    }
    return d;
  }

  // Ruta andando de a hasta b (puntos cada ~45 cm). Si no hay camino, línea recta.
  ruta(a, b) {
    const ka = this.k(a), kb = this.k(b);
    const recta = () => { const n = Math.max(2, Math.ceil(a.distanceTo(b) / 0.45)); return Array.from({ length: n + 1 }, (_, i) => a.clone().lerp(b, i / n).setY(0)); };
    if (ka == null || kb == null) return recta();
    const ini = this.libre[ka] ? ka : this.celdaLibreCerca(ka), fin = this.libre[kb] ? kb : this.celdaLibreCerca(kb);
    if (ini == null || fin == null) return recta();
    const d = this.distancias(fin);
    if (d[ini] >= 1e9) return recta();
    const pts = []; let c = ini, paso = 0;
    while (c !== fin && paso++ < 4000) {
      if (paso % 3 === 1) pts.push(this.centroK(c, new THREE.Vector3()));
      const ix = c % this.nx, iz = (c / this.nx) | 0;
      let sig = c;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const j = (iz + dz) * this.nx + (ix + dx);
        if (ix + dx >= 0 && iz + dz >= 0 && ix + dx < this.nx && iz + dz < this.nz && d[j] < d[sig]) sig = j;
      }
      if (sig === c) break;
      c = sig;
    }
    pts.push(this.centroK(fin, new THREE.Vector3()));
    return pts;
  }
  celdaLibreCerca(k) {
    const ix = k % this.nx, iz = (k / this.nx) | 0;
    for (let r = 1; r < 6; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      const jx = ix + dx, jz = iz + dz;
      if (jx < 0 || jz < 0 || jx >= this.nx || jz >= this.nz) continue;
      if (this.libre[jz * this.nx + jx]) return jz * this.nx + jx;
    }
    return null;
  }

  // Sitios junto a la pared de una sala, lejos de sus puertas: donde se deja algo.
  sitios(sala, { min = 2, max = 3, lejosPuerta = 0.9 } = {}) {
    const out = [], p = new THREE.Vector3();
    for (const c of sala.celdas) {
      const d = this.dPared[c];
      if (d < min || d > max) continue;
      this.centroK(c, p);
      if ((this.puertas || []).some(u => _a.subVectors(p, u.c).setY(0).length() < lejosPuerta)) continue;
      out.push(p.clone());
    }
    return out;
  }

  // Cuántas paredes cruza el sonido de a hasta b (el hueco de una puerta marcada no cuenta).
  paredesEntre(a, b) {
    let n = 0;
    for (const w of this.paredes) {
      const t = cruce(a, b, w.a, w.b);
      if (t == null) continue;
      _a.copy(a).lerp(b, t);
      if (!this.enPuerta(_a)) n++;
    }
    return n;
  }

  // La pared más cercana a un punto: segmento, punto más cercano y normal hacia el punto.
  paredCercana(p) {
    let mejor = null, dmin = Infinity;
    for (const w of this.paredes) {
      const d = distSegmento(p, w.a, w.b);
      if (d < dmin) { dmin = d; mejor = w; }
    }
    if (!mejor) return null;
    const q = proyectar(p, mejor.a, mejor.b, new THREE.Vector3());
    const n = new THREE.Vector3(p.x - q.x, 0, p.z - q.z).normalize();
    return { pared: mejor, punto: q, n, dist: dmin };
  }

  texto() {
    if (!this.listo) return 'Mapa: sin suelo ni paredes todavía';
    const s = this.salas.map(r => `${r.rol} ${r.area.toFixed(1)} m² (${r.ancho.toFixed(1)}×${r.largo.toFixed(1)}), ${r.puertas.length} puertas`).join(' · ');
    return `Mapa: ${this.salas.length} salas · ${this.paredes.length} paredes · ${s}`;
  }
}

// ---------- geometría plana (XZ) ----------
function segmentoPared(pts, info) {
  const ys = pts.map(p => p.y), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const esPared = info.etiqueta === 'wall' || ((!info.etiqueta || info.etiqueta === 'other') && y1 - y0 > 1.5);
  if (!esPared || y0 > 0.3) return null; // un dintel o un cuadro no cortan el paso
  const n = new THREE.Vector3().setFromMatrixColumn(info.matriz, 1); n.y = 0;
  if (n.lengthSq() < 1e-4) return null;
  n.normalize();
  const x = new THREE.Vector3(-n.z, 0, n.x);
  let lo = Infinity, hi = -Infinity, prof = 0;
  for (const p of pts) { const s = p.x * x.x + p.z * x.z; lo = Math.min(lo, s); hi = Math.max(hi, s); prof += p.x * n.x + p.z * n.z; }
  prof /= pts.length;
  const a = new THREE.Vector3().addScaledVector(x, lo).addScaledVector(n, prof); a.y = 0;
  const b = new THREE.Vector3().addScaledVector(x, hi).addScaledVector(n, prof); b.y = 0;
  return { a, b, n, alto: y1 };
}

function dentroPoligono(p, pol) {
  let dentro = false;
  for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) {
    const a = pol[i], b = pol[j];
    if ((a.z > p.z) !== (b.z > p.z) && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) dentro = !dentro;
  }
  return dentro;
}
function proyectar(p, a, b, out) {
  const dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l));
  return out.set(a.x + dx * t, 0, a.z + dz * t);
}
const _q = new THREE.Vector3();
function distSegmento(p, a, b) { proyectar(p, a, b, _q); return Math.hypot(p.x - _q.x, p.z - _q.z); }
// t en [0,1] sobre a→b donde corta al segmento c→d, o null
function cruce(a, b, c, d) {
  const r = { x: b.x - a.x, z: b.z - a.z }, s = { x: d.x - c.x, z: d.z - c.z };
  const den = r.x * s.z - r.z * s.x;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c.x - a.x) * s.z - (c.z - a.z) * s.x) / den;
  const u = ((c.x - a.x) * r.z - (c.z - a.z) * r.x) / den;
  return t > 0.02 && t < 0.98 && u >= 0 && u <= 1 ? t : null;
}
