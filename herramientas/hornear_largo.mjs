// Hornea el Largo para las gafas a partir del esculpido v3 del hub (herramientas/hub-v3.html).
// El hub esculpe con campos de distancia y los convierte en malla en el navegador; en las Quest eso tarda
// demasiado, así que aquí se hace una vez y se guarda en assets/largo.bin + assets/largo.json.
// Uso: cd herramientas && npm i && node hornear_largo.mjs [paso_cuerpo] [paso_manos]
// No hace falta para jugar: el resultado va en el repo.
import * as T from 'three';
import { readFileSync, writeFileSync } from 'node:fs';

const hub = readFileSync(new URL('./hub-v3.html', import.meta.url), 'utf8');
const ini = hub.indexOf('/* ---- campos de distancia ---- */'), fin = hub.indexOf('/* ---- escultura ---- */');
if (ini < 0 || fin < 0) throw new Error('No encuentro los campos de distancia en hub-v3.html');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Las funciones del hub tal cual: campos, malla por superficie, pesos de piel, dientes y garras.
const H = new Function('T', 'clamp', hub.slice(ini, fin) +
  '\nreturn {vn,smin,rc,sph,ell,vert,field,bounds,polygonize,skinW,toothGeo,clawGeo,march,seed,rnd:()=>rnd()};')(T, clamp);
const { vn, rc, sph, ell, vert, field, bounds, polygonize, skinW, march, seed } = H;
// Dientes y garras como en el hub, con menos subdivisiones (de cerca, en las gafas, no se nota).
function toothGeo(w, h, d, pointy) {
  const g = new T.BoxGeometry(1, 1, 1, 2, 3, 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const L = Math.hypot(x, y, z) || 1; x = x * .5 + x / L * .4; y = y * .6 + y / L * .35; z = z * .5 + z / L * .4; const tt = .5 - y; x *= 1 - pointy * .55 * tt * tt; z *= 1 - .35 * tt; p.setXYZ(i, x * w, y * h, z * d); }
  g.computeVertexNormals(); return g;
}
function clawGeo(r, len, s) {
  const g = new T.ConeGeometry(r, len, 7, 5); g.rotateX(Math.PI); g.translate(0, -len / 2, 0); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), t = -y / len; p.setX(i, p.getX(i) - s * .5 * len * t * t); p.setZ(i, p.getZ(i) * .8); }
  g.computeVertexNormals(); return g;
}

// Parámetros por defecto de la v3 (DEF del hub).
const P = { altura: 2.4, brazos: 1, piernas: 1, grosor: 1, dedos: 1, unas: .11, sonrisa: 1, dientes: 16, ojos: 1, masa: 1,
  m_hombros: .3, m_pecho: .25, m_brazos: .3, m_antebrazos: .3, m_abdomen: .25, m_espalda: .3, m_muslos: .3, m_gemelos: .35 };
const PASO_CUERPO = +process.argv[2] || 0.0165, PASO_MANOS = +process.argv[3] || 0.0062;

const t0 = Date.now();
const g = P.grosor, D = P.dedos, B = P.brazos;
const bones = [], nombres = new Map();
const mk = (par, x, y, z, nombre) => { const b = new T.Bone(); b.name = nombre; b.position.set(x, y, z); if (par) par.add(b); bones.push(b); nombres.set(b, nombre); return b; };
const footH = .091, legT = .55 * P.piernas, legS = .56 * P.piernas;
const root = mk(null, 0, 0, 0, 'raiz'), hips = mk(root, 0, footH + legT + legS, 0, 'cadera'), spine = mk(hips, 0, .02, 0, 'espalda'),
  chest = mk(spine, 0, .4, 0, 'pecho'), neck = mk(chest, 0, .33, 0, 'cuello'), head = mk(neck, 0, .12, 0, 'cabeza');
const J = { arm: {}, leg: {}, fing: {} };
const ua = .5 * B, fa = .48 * B;
const LADO = s => (s > 0 ? 'I' : 'D'); // s = 1 es la izquierda del Largo (en el hub, «mano izquierda»)
for (const s of [1, -1]) {
  const L_ = LADO(s);
  const sh = mk(chest, s * (.15 * g + .02), .26, 0, 'hombro' + L_); sh.rotation.z = s * .28;
  const el = mk(sh, 0, -ua, 0, 'codo' + L_); el.rotation.x = -.08;
  const wr = mk(el, 0, -fa, 0, 'muneca' + L_);
  const fs = [];
  [[.026, .95], [.009, 1.08], [-.008, 1.04], [-.024, .88]].forEach(([zo, k], i) => {
    const L = [.062, .05, .04].map(v => v * D * k);
    const b1 = mk(wr, 0, -.098, zo, `dedo${i}a${L_}`); b1.rotation.x = -(zo / .026) * .07;
    const b2 = mk(b1, 0, -L[0], 0, `dedo${i}b${L_}`), b3 = mk(b2, 0, -L[1], 0, `dedo${i}c${L_}`), tip = mk(b3, 0, -L[2], 0, `dedo${i}p${L_}`);
    fs.push({ b: [b1, b2, b3], tip, th: false, L });
  });
  {
    const L = [.045, .038, .032].map(v => v * D);
    const b1 = mk(wr, -s * .012, -.032, .03, `pulgara${L_}`); b1.rotation.set(-.55, 0, -s * .3);
    const b2 = mk(b1, 0, -L[0], 0, `pulgarb${L_}`), b3 = mk(b2, 0, -L[1], 0, `pulgarc${L_}`), tip = mk(b3, 0, -L[2], 0, `pulgarp${L_}`);
    fs.push({ b: [b1, b2, b3], tip, th: true, L });
  }
  J.arm[s] = { sh, el, wr }; J.fing[s] = fs;
}
for (const s of [1, -1]) {
  const L_ = LADO(s);
  const hp = mk(hips, s * .08 * g, -.03, 0, 'muslo' + L_); hp.rotation.z = s * .05;
  const kn = mk(hp, 0, -legT, 0, 'rodilla' + L_), an = mk(kn, 0, -legS, 0, 'tobillo' + L_); an.rotation.z = -s * .05;
  J.leg[s] = { hp, kn, an };
}
root.updateMatrixWorld(true);
const W = (b, x = 0, y = 0, z = 0) => { const v = b.localToWorld(new T.Vector3(x, y, z)); return [v.x, v.y, v.z]; };
const AX = b => { const q = b.getWorldQuaternion(new T.Quaternion()); return [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(a => new T.Vector3(...a).applyQuaternion(q).toArray()); };

// ---- cuerpo (igual que el hub) ----
const BP = [], add = p => (BP.push(p), p);
add(ell(W(chest, 0, .06, 0), [.14 * g, .2, .105 * g], null, .06, chest));
add(rc(W(hips, 0, .06, 0), W(spine, 0, .3, 0), .1 * g, .083 * g, .06, spine));
add(ell(W(hips, 0, .03, 0), [.13 * g, .1, .085 * g], null, .05, hips));
for (const s of [1, -1]) {
  add(sph(W(hips, s * .105 * g, .07, .035), .028, .03, hips));
  add(rc(W(chest, s * .025, .285, .065 * g), W(chest, s * (.15 * g + .01), .28, .02), .012, .014, .018, chest));
  add(rc(W(neck, 0, 0, -.015), W(chest, s * .14 * g, .27, -.02), .045 * g, .028, .04, chest));
  add(ell(W(chest, s * .075 * g, .13, -.08 * g), [.055, .075, .022], null, .035, chest));
}
const chY = W(chest)[1], hipY = W(hips)[1], nkY = W(neck)[1];
add(vert(hipY + .08, chY, -.078 * g, .034, .012, spine)); add(vert(chY + .034, nkY - .01, -.094 * g, .034, .013, chest));
add(rc(W(neck, 0, -.02, 0), W(head, 0, .03, .01), .05 * g, .04 * g, .03, neck));
for (const s of [1, -1]) add(rc(W(head, s * .048, .02, -.005), W(chest, s * .02, .325, .07 * g), .011, .012, .02, neck));
const HP = [ell(W(head, 0, .13, -.005), [.11, .132, .122], null, .04, head), ell(W(head, 0, .07, .03), [.098, .08, .098], null, .05, head), sph(W(head, 0, .03, .085), .03, .04, head)];
for (const s of [1, -1]) HP.push(sph(W(head, s * .066, .112, .078), .024, .03, head), rc(W(head, s * .012, .19, .097), W(head, s * .07, .184, .082), .016, .013, .025, head));
HP.forEach(add);
for (const s of [1, -1]) { const a = J.arm[s]; add(sph(W(a.sh), .048 * g, .035, a.sh)); add(rc(W(a.sh), W(a.el), .04 * g, .03 * g, .03, a.sh)); add(sph(W(a.el, 0, 0, -.012), .027 * g, .02, a.el)); add(rc(W(a.el), W(a.wr), .031 * g, .021 * g, .025, a.el)); }
for (const s of [1, -1]) {
  const l = J.leg[s];
  add(rc(W(l.hp, 0, .02, 0), W(l.kn), .062 * g, .04 * g, .05, l.hp)); add(sph(W(l.kn, 0, .005, .025), .025, .02, l.kn)); add(rc(W(l.kn), W(l.an), .04 * g, .024 * g, .025, l.kn));
  for (const t of [1, -1]) add(sph(W(l.an, t * .019, 0, 0), .02, .012, l.an));
  add(rc(W(l.an, 0, -.055, -.035), W(l.an, 0, -.064, .13), .028, .025, .02, l.an)); add(rc(W(l.an, 0, -.064, .13), W(l.an, 0, -.072, .215), .024, .013, .015, l.an));
}
// músculos (modo base, sin tensión ni flexión)
const MS = [], mus = (zone, s, c, r, X, bone) => MS.push({ zone, s, c, r, X, bone });
for (const s of [1, -1]) {
  const a = J.arm[s], l = J.leg[s], As = AX(a.sh), Ae = AX(a.el), Ah = AX(l.hp), Ak = AX(l.kn);
  mus('hombros', s, W(a.sh, 0, -.055, 0), [.05, .085, .054], As, a.sh);
  mus('brazos', s, W(a.sh, 0, -ua * .56, .022), [.03, .115 * B, .034], As, a.sh);
  mus('brazos', s, W(a.sh, 0, -ua * .48, -.024), [.032, .125 * B, .031], As, a.sh);
  mus('antebrazos', s, W(a.el, 0, -fa * .24, .008), [.033, .12 * B, .03], Ae, a.el);
  mus('pecho', s, W(chest, s * .078, .215, .07 * g), [.088, .056, .024], null, chest);
  mus('espalda', s, W(chest, s * .105 * g, .04, -.035), [.048, .13, .055], null, chest);
  mus('espalda', s, W(chest, s * .062, .255, -.055), [.065, .05, .032], null, chest);
  mus('abdomen', s, W(spine, s * .034, .19, .07 * g), [.036, .145, .03], null, spine);
  mus('muslos', s, W(hips, s * .07 * g, -.035, -.065 * g), [.075, .085, .065], null, hips);
  mus('muslos', s, W(l.hp, 0, -legT * .42, .03), [.06, .2 * P.piernas, .054], Ah, l.hp);
  mus('muslos', s, W(l.hp, 0, -legT * .52, -.03), [.05, .19 * P.piernas, .048], Ah, l.hp);
  mus('gemelos', s, W(l.kn, 0, -.14, -.02), [.034, .085, .036], Ak, l.kn);
}
for (const m of MS) { const f = P.masa * P['m_' + m.zone]; if (f < .03) continue; add(ell(m.c, m.r.map(v => v * (.45 + .55 * f) * g), m.X, .02 + .012 * f, m.bone)); }
const chestF = P.masa * P.m_pecho, ribA = .0038 * clamp(1 - chestF * .7, .15, 1);
const fAb = P.masa * P.m_abdomen, absA = .0034 * clamp((fAb - .2) / .8, 0, 1.3), ay0 = W(spine, 0, .07, 0)[1], ay1 = W(spine, 0, .36, 0)[1];

// ---- cara: ojos y boca tallados sobre la superficie ----
const F0 = field(HP, []), SUB = [], hb = W(head), eR = .024 * P.ojos, eyes = [];
for (const s of [1, -1]) { const p = march(F0, [hb[0] + s * .047, hb[1] + .152, hb[2] + .4], [0, 0, -1]); if (!p) continue; const c = [p[0], p[1], p[2] - eR * .5]; eyes.push({ c, s }); SUB.push(sph(c, eR * 1.3, .01, head)); }
const Wd = 1.05 * P.sonrisa, curve = [];
for (let i = 0; i <= 16; i++) {
  const u = i / 8 - 1, ph = u * Wd, dir = [Math.sin(ph), 0, Math.cos(ph)], y = hb[1] + .064 + .02 * u * u * P.sonrisa, o = [hb[0] + dir[0] * .4, y, hb[2] + .03 + dir[2] * .4];
  const p = march(F0, o, [-dir[0], 0, -dir[2]]); if (p) curve.push({ p, dir, u });
}
for (let i = 0; i < curve.length - 1; i++) {
  const A = curve[i], Bq = curve[i + 1], ia = [A.p[0] - A.dir[0] * .004, A.p[1], A.p[2] - A.dir[2] * .004], ib = [Bq.p[0] - Bq.dir[0] * .004, Bq.p[1], Bq.p[2] - Bq.dir[2] * .004];
  SUB.push(rc(ia, ib, .0165 * (1 - .5 * A.u * A.u), .0165 * (1 - .5 * Bq.u * Bq.u), .005, head));
}
// Relieve: con el paso de las gafas, los poros del hub serían ruido; se quedan costillas y abdomen.
const ry0 = chY - .13, ry1 = chY + .18, rx1 = .15 * g;
const extra = (x, y, z, d) => {
  if (d > .02 || d < -.02) return d;
  d += .0016 * (vn(x * 14, y * 14, z * 14) - .5) * 2;
  if (y > ry0 && y < ry1 && z > -.07) { const ax = Math.abs(x); if (ax > .022 && ax < rx1) { const c = Math.cos((y + .45 * z) / .034 * 6.2832), bump = c > 0 ? c * c : 0; d -= ribA * 1.6 * bump * Math.min(1, (ax - .022) / .03) * Math.min(1, (rx1 - ax) / .035) * Math.min(1, (y - ry0) / .05) * Math.min(1, (ry1 - y) / .05); } }
  if (absA > 0 && z > .02 && y > ay0 && y < ay1) { const ax = Math.abs(x); if (ax < .075) { let gr = Math.exp(-((x / .0075) ** 2)); if (ax < .062) for (const t of [.28, .53, .78]) gr += .75 * Math.exp(-(((y - (ay0 + (ay1 - ay0) * t)) / .0065) ** 2)); d += absA * gr * Math.min(1, (.075 - ax) / .015); } }
  return d;
};
const FB = field(BP, SUB, extra);

// ---- manos ----
const CUT = .84, arms = {};
for (const s of [1, -1]) { const a = J.arm[s]; arms[s] = { A: W(a.el), Bv: W(a.wr) }; }
const tArm = (s, x, y, z) => { const { A, Bv } = arms[s], dx = Bv[0] - A[0], dy = Bv[1] - A[1], dz = Bv[2] - A[2], L2 = dx * dx + dy * dy + dz * dz, t = ((x - A[0]) * dx + (y - A[1]) * dy + (z - A[2]) * dz) / L2; const r = Math.hypot(x - A[0] - dx * t, y - A[1] - dy * t, z - A[2] - dz * t); return [t, r]; };
const ef = .004 / fa, hands = {}, gh = .85 + .15 * g;
for (const s of [1, -1]) {
  const a = J.arm[s], HPs = [], h = p => (HPs.push(p), p), ax = AX(a.wr), fA = W(a.el, 0, -fa * .7, 0);
  h(rc(fA, W(a.wr), .024 * g, .021 * g, .02, a.el)); h(sph(W(a.wr, 0, -.012, 0), .022 * gh, .012, a.wr)); h(ell(W(a.wr, 0, -.055, 0), [.017 * gh, .052, .04 * gh], ax, .02, a.wr));
  for (const f of J.fing[s]) {
    const [b1, b2, b3] = f.b, R = f.th ? 1.25 : 1;
    if (f.th) h(rc(W(a.wr, -s * .01, -.03, .022), W(b1), .014 * gh, .011 * gh, .012, b1)); else h(sph(W(b1), .0112 * gh, .01, a.wr));
    h(rc(W(b1), W(b2), .0092 * R * gh, .0082 * R * gh, .006, b1)); h(sph(W(b2), .0096 * R * gh, .004, b2)); h(rc(W(b2), W(b3), .0082 * R * gh, .007 * R * gh, .006, b2)); h(sph(W(b3), .0083 * R * gh, .004, b3)); h(rc(W(b3), W(f.tip, 0, .004, 0), .007 * R * gh, .0056 * R * gh, .005, b3));
  }
  hands[s] = HPs;
}

// ---- mallado ----
const keepB = (x, y, z) => { for (const s of [1, -1]) { const [t, r] = tArm(s, x, y, z); if (t > CUT + ef && r < .07) return false; } return true; };
const [blo, bhi] = bounds(BP, .02); bhi[1] = Math.min(bhi[1], 2.6); blo[1] = Math.max(blo[1], -.01);
const bi = new Map(bones.map((b, i) => [b, i])), adj = new Map(bones.map(b => [b, new Set([b, ...(b.parent && b.parent.isBone ? [b.parent] : []), ...b.children.filter(c => c.isBone)])]));
const partes = [];
const rb = polygonize(FB, blo, bhi, PASO_CUERPO, keepB);
partes.push({ nombre: 'cuerpo', material: 'piel', r: rb, sk: skinW(rb.pos, BP, .012, bi, adj) });
for (const s of [1, -1]) {
  const FH = field(hands[s], [], (x, y, z, d) => Math.abs(d) > .01 ? d : d + .0005 * (vn(x * 60, y * 60, z * 60) - .5) * 2);
  const [lo, hi] = bounds(hands[s], .012);
  const r = polygonize(FH, lo, hi, PASO_MANOS, (x, y, z) => tArm(s, x, y, z)[0] > CUT - ef);
  partes.push({ nombre: 'mano' + LADO(s), material: 'piel', r, sk: skinW(r.pos, hands[s], .004, bi, adj) });
}

// Piezas rígidas (dientes y garras): se hornean en postura de reposo, pegadas al 100 % a un hueso.
function rigida(nombre, material, geos) {
  const pos = [], nor = [], idx = [], SI = [], SW = [];
  for (const { geo, matriz, hueso } of geos) {
    const g2 = geo.index ? geo : geo; g2.applyMatrix4(matriz);
    const base = pos.length / 3, p = g2.attributes.position, n = g2.attributes.normal;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); SI.push(bi.get(hueso), 0, 0, 0); SW.push(1, 0, 0, 0); }
    const ix = g2.index.array; for (let i = 0; i < ix.length; i++) idx.push(base + ix[i]);
  }
  partes.push({ nombre, material, r: { pos: new Float32Array(pos), nor: new Float32Array(nor), idx }, sk: { SI: new Uint16Array(SI), SW: new Float32Array(SW) } });
}
seed(7);
const dientes = [];
if (curve.length > 4) {
  const cc = new T.CatmullRomCurve3(curve.map(c => new T.Vector3(...c.p))), n = Math.round(P.dientes), arc = cc.getLength(), rnd = H.rnd;
  for (const up of [1, -1]) for (let i = 0; i < n; i++) {
    const u = (i + .5) / n, uu = u * 2 - 1, p = cc.getPointAt(u), o = new T.Vector3(p.x - hb[0], 0, p.z - hb[2] - .03).normalize(), sc = 1 - .35 * uu * uu;
    const hh = (up > 0 ? .0165 : .0145) * sc * (.9 + .2 * rnd()), ww = arc / n * .94, can = Math.abs(Math.abs(uu) - .55) < .08;
    const geo = toothGeo(ww, hh * (can ? 1.25 : 1), .008 * sc, can ? 1 : .12 + .2 * rnd());
    const o3 = new T.Object3D(); o3.position.set(p.x - o.x * .006, p.y + up * (hh / 2 - .0004), p.z - o.z * .006); o3.lookAt(o3.position.clone().add(o));
    if (up < 0) o3.rotateZ(Math.PI); o3.rotateZ((rnd() - .5) * .14); o3.rotateX((rnd() - .5) * .12); o3.updateMatrix();
    rnd(); // el hub sorteaba aquí el material del diente
    dientes.push({ geo, matriz: o3.matrix, hueso: head });
  }
}
rigida('dientes', 'diente', dientes);
const garras = [];
for (const s of [1, -1]) for (const f of J.fing[s]) {
  const len = P.unas * (f.th ? .8 : 1), geo = clawGeo(.0068 * (f.th ? 1.2 : 1), len, s);
  const m = new T.Matrix4().makeTranslation(0, -f.L[2] * .85, 0).premultiply(f.b[2].matrixWorld);
  garras.push({ geo, matriz: m, hueso: f.b[2] });
}
rigida('garras', 'una', garras);

// ---- escribir ----
let top = 0; for (let i = 1; i < rb.pos.length; i += 3) top = Math.max(top, rb.pos[i]);
const trozos = [], manifiesto = { version: 'v3', hub: 'Kni3Ng7xAhke8EGurp3d7T', alturaNatural: top, altura: P.altura,
  huesos: bones.map(b => ({ n: b.name, p: b.parent && b.parent.isBone ? bi.get(b.parent) : -1, pos: b.position.toArray().map(v => +v.toFixed(5)), rot: [b.rotation.x, b.rotation.y, b.rotation.z].map(v => +v.toFixed(5)) })),
  ojos: eyes.map(({ c, s }) => ({ c: c.map(v => +v.toFixed(5)), s, r: eR })), partes: [] };
let off = 0;
const meter = (arr) => { const buf = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength); const pad = (4 - (buf.length % 4)) % 4; const o = off; trozos.push(buf, Buffer.alloc(pad)); off += buf.length + pad; return [o, arr.length]; };
let tris = 0;
for (const p of partes) {
  const n = p.r.pos.length / 3, idx = n < 65536 ? new Uint16Array(p.r.idx) : new Uint32Array(p.r.idx);
  tris += idx.length / 3;
  manifiesto.partes.push({ nombre: p.nombre, material: p.material, vertices: n, triangulos: idx.length / 3,
    pos: meter(new Float32Array(p.r.pos)), nor: meter(new Float32Array(p.r.nor)), idx: meter(idx), idx32: !(idx instanceof Uint16Array),
    si: meter(new Uint8Array(p.sk.SI)), sw: meter(new Float32Array(p.sk.SW)) });
}
if (bones.length > 255) throw new Error('Demasiados huesos para índices de 8 bits');
writeFileSync(new URL('../assets/largo.bin', import.meta.url), Buffer.concat(trozos));
manifiesto.triangulos = tris;
writeFileSync(new URL('../assets/largo.json', import.meta.url), JSON.stringify(manifiesto));
console.log(`Largo horneado: ${tris} triángulos, ${bones.length} huesos, ${(off / 1024).toFixed(0)} KB, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
for (const p of manifiesto.partes) console.log(`  ${p.nombre}: ${p.triangulos} tri, ${p.vertices} vért`);
