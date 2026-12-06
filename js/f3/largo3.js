// El Largo de verdad (F3): el modelo del hub con su esqueleto, las siete animaciones y la IA con su oído.
// Hereda del provisional (F1) lo que no tiene cuerpo: rutas por la casa, pasos filtrados por las paredes,
// pasos que te siguen y la huella de por dónde has ido.
//
// Qué hace, según el plan (doc, «El Largo en escena»):
// · Dos formas de estar: dormido en un umbral (solo lo ven el visor y las fotos) o asomado (siempre en el mismo
//   orden: dedos, ojos, cara y, al final, medio cuerpo). El marco real lo tapa.
// · Un ciclo de acecho, presión, asedio y retirada de 3 a 4 minutos. Como mucho, un asomo fuerte cada 90 s.
// · Lo que oye: el chillido del fax (va hacia allí), la manivela (se acerca un umbral), el pitido del flash
//   (sabe dónde estás). Si te quedas quieto y a oscuras, pierde tu rastro poco a poco.
// · Cuando lo tienes delante: menos de 2 s mirándolo, se queda quieto y ladea la cabeza; entre 2 y 6 s, se retira
//   despacio sin desaparecer; la linterna le hace retroceder rápido (y gasta el doble); el flash lo esconde 20 s.
// · Si vigilas siempre el mismo umbral, se cambia en silencio al que tienes a la espalda.
// · Un umbral sellado con sal no lo usa: lo empuja. A la tercera, la sal salta y hay que reponerla.
// · Nunca a menos de un metro de ti.
import * as THREE from 'three';
import { Largo } from '../largo.js';
import { Titiritero } from './cuerpo.js';

const ETAPAS = ['nada', 'dedos', 'ojos', 'cara', 'medio cuerpo'];
const OBJETIVO = [[0, 0, 0], [1, 0, 0], [1, 0.38, 0], [1, 1, 0], [1, 1, 1]];
const Y = new THREE.Vector3(0, 1, 0);
const FASES = { acecho: [62, 80], presion: [55, 70], asedio: [45, 60], retirada: [26, 36] };
const SIGUIENTE = { acecho: 'presion', presion: 'asedio', asedio: 'retirada', retirada: 'acecho' };
const FUERTE_CADA = 90;      // s entre asomos fuertes (cara o más, o empujar)
const DIST_MIN = 1.0;        // nunca más cerca

export class LargoF3 extends Largo {
  // cuerpo: un Cuerpo ya cargado o la promesa de uno (hasta que llega, el Largo solo se oye)
  constructor(scene, sonido, informe, cuerpo) {
    super(scene, sonido, informe);
    // fuera el rig provisional
    this.marco.remove(this.rig.raiz, this.figura);
    this.cuerpo = null; this.titiritero = null;
    const vacio = new THREE.Group(); vacio.visible = false;
    this.figura = vacio;
    this.rig = { raiz: vacio, puntoMano: () => new THREE.Vector3(), puntoCabeza: () => new THREE.Vector3(0, 1.8, -0.3), posar() {}, ajustar() {} };
    Promise.resolve(cuerpo).then(c => { if (c) this.vestir(c); });

    this.ciclo = { fase: 'acecho', t: 0, dur: 70 };
    this.ultimoFuerte = -999; this.reloj = 0;
    this.rastro = null;                 // { pos, t, fuerza }: lo último que sabe de dónde estás
    this.vigilancia = new Map();        // umbral -> segundos mirado (con olvido)
    this.quietoOscuro = 0;
    this.ladeo = 0; this.empuje = null;
    this.marcas = [];                   // arañazos que deja en los marcos
    this.peligro = 0;                   // 0..1: lo cerca que está del umbral más próximo a ti (para la estática)
    this.enLuz = false;                 // la linterna le está dando (gasta el doble)
    this.alEmpujar = null;              // (umbral, golpe 1..3) la sal salta al tercero
    this.alGolpe = null;                // (umbral) para vibrar
    this.final = false;                 // asedio final: puede usar los umbrales sellados (F4)
    this.demoModo = null;
  }

  vestir(c) {
    this.cuerpo = c;
    this.titiritero = new Titiritero(c, this.marco);
    const raiz = c.raiz;
    raiz.visible = false;
    raiz.userData.soloEnFoto = false;
    raiz.traverse(o => { if (o.isMesh) o.castShadow = o.material === c.mat.piel; });
    this.rig = {
      raiz, figura: raiz,
      puntoMano: () => this.titiritero.puntoMano(),
      puntoCabeza: () => this.titiritero.puntoCabeza(),
      posar() {}, ajustar() {},
    };
    this.figura = raiz;
    this.uPalidez = c.uPalidez;
    this.matOjo = c.mat.ojo;
    this.informe.log(`El Largo: modelo v3 del hub, ${c.triangulos} triángulos, ${c.huesos.length} huesos`);
  }

  // ---------- colocar en un umbral ----------
  colocar(u, ojo) {
    this.umbral = u;
    this.lado = -u.lado(ojo);
    const z = u.n.clone().multiplyScalar(-this.lado).normalize();
    const x = new THREE.Vector3().crossVectors(Y, z).normalize();
    const base = new THREE.Vector3(u.c.x, 0, u.c.z);
    this.marco.matrix.makeBasis(x, Y, z).setPosition(base);
    this.marco.matrixWorldNeedsUpdate = true; this.marco.updateMatrixWorld(true);
    this.pos.copy(base);
    // la jamba más lejos de ti, para que el hueco tape al principio
    const lx = new THREE.Vector3().subVectors(ojo, base).dot(x);
    this.lateral = Math.abs(lx) < 0.15 ? (Math.random() < 0.5 ? -1 : 1) : (lx > 0 ? -1 : 1);
    this.titiritero?.ajustar(u.tipo, u.ancho / 2, u.tipo === 'puerta' ? u.arriba : u.abajo, u.abajo, this.lateral);
    if (this.titiritero) { this.titiritero.arriba = u.arriba; this.titiritero.abajo = u.abajo; }
  }
  posarFigura() {}

  dormir(u, ojo) {
    this.colocar(u, ojo);
    this.estado = 'dormido'; this.tEstado = 0;
    this.ojosAbiertos = Math.random() < 0.5;
    this.informe.log(`Duerme en ${u.tipo} #${u.id} (solo lo ven el visor y las fotos)`);
    this.rig.raiz.visible = false;
    this.tProximo = this.esperaFase();
  }

  esperaFase() {
    return { acecho: 22 + Math.random() * 14, presion: 12 + Math.random() * 10, asedio: 5 + Math.random() * 5, retirada: 30 }[this.ciclo.fase];
  }

  puedeFuerte() { return this.reloj - this.ultimoFuerte >= FUERTE_CADA || this.final; }

  asomarse(u, ojo, motivo) {
    if (!this.cuerpo) { this.informe.log('Asomo pedido, pero el modelo aún se está cargando'); return; }
    if (u.c.distanceTo(ojo) < DIST_MIN + 0.2 && !this.final) { this.dormir(u, ojo); this.informe.log('Estás demasiado cerca del umbral: no se asoma'); return; }
    this.colocar(u, ojo);
    this.estado = 'asomando'; this.tEstado = 0;
    this.etapa = 1; this.tEtapa = 0; this.tMirado = 0; this.tNoMirado = 0; this.tLuz = 0; this.ladeo = 0;
    // hasta dónde llega este asomo: lo fuerte (cara, medio cuerpo) solo cada 90 s y en presión o asedio
    const tope = this.ciclo.fase === 'asedio' || motivo === 'pedido' || /oye/.test(motivo) ? 4 : this.ciclo.fase === 'presion' ? 3 : 2;
    this.etapaMax = this.puedeFuerte() ? tope : Math.min(tope, 2);
    this.rig.raiz.visible = true; this.rig.raiz.userData.soloEnFoto = false;
    this.v = { dedos: 0, cara: 0, cuerpo: 0 };
    this.asomos++;
    this.sonido?.sonar('unas', this.marco.localToWorld(this.titiritero.puntoMano()), { vol: 0.7, alcance: 1.5 });
    this.informe.log(`Asomo #${this.asomos} en ${u.tipo} #${u.id} (${motivo}), jamba ${this.lateral > 0 ? 'derecha' : 'izquierda'}, hasta «${ETAPAS[this.etapaMax]}» · fase ${this.ciclo.fase}`);
  }

  retirarse(rapido, motivo) {
    if (this.estado !== 'asomando' && this.estado !== 'empujando') return;
    if (this.estado === 'empujando') { this.estado = 'retirandose'; this.rapido = true; this.v = { dedos: 0, cara: 0, cuerpo: 0 }; this.informe.log(`Deja de empujar (${motivo})`); return; }
    this.estado = 'retirandose'; this.tEstado = 0; this.rapido = rapido; this.etapa = 0;
    this.informe.log(`Se retira ${rapido ? 'rápido' : 'despacio'} (${motivo}) tras ${this.tEstadoAsomo?.toFixed(1) ?? '?'} s asomado`);
    if (!rapido) this.sonido?.sonar('roce', this.marco.localToWorld(new THREE.Vector3(this.lateral * 0.7, 1.2, -0.3)), { vol: 0.5 });
    if (this.v.dedos > 0.8) this.arañar();
  }

  // 4 · empujar un umbral sellado
  empujar(u, ojo) {
    if (!this.cuerpo) return;
    this.colocar(u, ojo);
    this.estado = 'empujando'; this.tEstado = 0;
    this.empuje = { golpes: 0, f: 0, tSig: 1.8 };
    this.rig.raiz.visible = true; this.rig.raiz.userData.soloEnFoto = false;
    this.ultimoFuerte = this.reloj;
    this.informe.log(`Empuja el marco sellado de ${u.tipo} #${u.id}`);
  }

  flash(pos) {
    if (this.estado === 'asomando' || this.estado === 'empujando') {
      const u = this.umbral;
      this.retirarse(true, 'flash');
      this.estado = 'escondido'; this.tEstado = 0; this.durEscondido = 20; this.umbralEscondido = u;
      this.informe.log('El flash lo esconde 20 s, pero ya sabe dónde estás');
    }
    this.saber(pos, 0.8);
  }

  saber(pos, fuerza) { this.rastro = { pos: pos.clone(), t: this.reloj, fuerza }; }

  // ---------- lo que oye ----------
  oir(pos, fuerza, que, ojo) {
    if (!this.auto || !this.mapa?.listo || !this.umbrales.length) return;
    this.saber(pos, fuerza);
    if (this.estado === 'asomando' || this.estado === 'andando' || this.estado === 'siguiendo' || this.estado === 'empujando') return;
    if (this.estado === 'escondido' && fuerza < 1) return;
    if (Math.random() > fuerza) { this.informe.log(`El Largo oye ${que}, pero no se mueve`); return; }
    if (this.ciclo.fase === 'acecho' && fuerza >= 0.8) this.cambiarFase('presion', `oye ${que}`);
    const libres = this.umbrales.filter(u => (this.final || !this.sellados?.has(u)) && u.tipo !== 'cruz');
    if (!libres.length) { this.informe.log(`El Largo oye ${que}, pero todos los umbrales están sellados`); return; }
    let u;
    if (fuerza >= 0.8) {
      // el fax: al umbral más cercano al ruido
      u = libres.reduce((a, b) => (b.c.distanceTo(pos) < a.c.distanceTo(pos) ? b : a));
    } else {
      // la manivela, el pitido: se acerca un umbral (el siguiente más cerca del ruido que el suyo)
      const dAct = this.umbral ? this.umbral.c.distanceTo(pos) : this.pos.distanceTo(pos);
      const mas = libres.filter(v => v !== this.umbral && v.c.distanceTo(pos) < dAct - 0.3).sort((a, b) => b.c.distanceTo(pos) - a.c.distanceTo(pos));
      u = mas[0];
      if (!u) { if (this.umbral && this.estado === 'dormido' && this.ciclo.fase !== 'acecho') this.asomarse(this.umbral, ojo, `oye ${que}`); return; }
    }
    if (u === this.umbral && this.estado === 'dormido') { this.asomarse(u, ojo, `oye ${que}`); return; }
    this.irA(u, ojo, `oye ${que} y va a ${u.tipo} #${u.id}`);
  }

  irA(u, ojo, motivo) {
    const desde = this.umbral ? this.umbral.pie() : this.pos.clone();
    const meta = u.pie().addScaledVector(u.n, -u.lado(ojo) * 0.45);
    const ruta = this.mapa.ruta(desde, meta);
    if (!ruta?.length) { this.dormir(u, ojo); return; }
    this.andar(ruta, u, ojo, motivo);
  }

  andar(ruta, destino, ojo, motivo) {
    super.andar(ruta, destino, ojo, motivo);
    this.motivoAndar = motivo;
    this.fasePaso = 0; this.rumbo = 0;
    if (this.titiritero) { this.marco.matrix.identity(); this.marco.matrixWorldNeedsUpdate = true; this.marco.updateMatrixWorld(true); }
  }

  cambiarFase(f, motivo) {
    const [a, b] = FASES[f];
    this.ciclo = { fase: f, t: 0, dur: a + Math.random() * (b - a) };
    this.quietoOscuro = 0;
    this.informe.log(`Fase del Largo: ${f} (${motivo})`);
    if (f === 'retirada' && this.estado === 'dormido') this.tProximo = 0;
  }

  // ---------- fotograma ----------
  actualizar(dt, j) {
    this.reloj += dt;
    this.tEstado += dt;
    this.apuntarHuella(j.ojo);
    if (this.demoModo) return this.actualizarDemo(dt, j);
    if (this.auto) this.dirigir(dt, j);
    const raiz = this.rig.raiz;

    // pálido si la linterna le da de cerca; los ojos apenas brillan
    const cab = this.titiritero && raiz.visible ? this.marco.localToWorld(this.titiritero.puntoCabeza()) : null;
    const luzCerca = cab && this.iluminado(j, cab, 1.4);
    this.uPalidez.value += ((luzCerca ? 1 : 0) - this.uPalidez.value) * Math.min(1, dt * 3);
    if (this.matOjo) this.matOjo.emissiveIntensity = this.estado === 'asomando' ? 0.25 * Math.min(1, this.v.cara * 2) : this.estado === 'empujando' ? 0.2 : 0;
    this.enLuz = false;

    switch (this.estado) {
      case 'asomando': this.actualizarAsomo(dt, j); break;
      case 'retirandose':
        if (this.v.dedos + this.v.cara + this.v.cuerpo < 0.02) {
          raiz.visible = false;
          const u = this.umbral;
          this.estado = 'fuera'; this.tEstado = 0; this.tProximo = 6 + Math.random() * 6;
          // tras retirarse sigue ahí, dormido: el visor lo encuentra al otro lado
          if (u && !this.rapido) { this.dormir(u, j.ojo); this.tProximo = this.esperaFase(); }
          else this.umbral = null;
        }
        break;
      case 'escondido':
        if (this.tEstado > this.durEscondido) {
          const u = this.umbralEscondido; this.umbralEscondido = null;
          if (u) { this.dormir(u, j.ojo); this.tProximo = 4; } else { this.irseDe(); this.tProximo = 4; }
        }
        break;
      case 'empujando': this.actualizarEmpuje(dt, j); break;
      case 'andando': this.actualizarAndar(dt, j); break;
      case 'siguiendo': this.actualizarSeguir(dt, j); break;
      case 'dormido': case 'fuera': if (this.auto) this.pensar(j); break;
    }

    // las etapas se alcanzan despacio; al retirarse, deprisa si le da la luz (3 · retirarse despacio)
    const obj = OBJETIVO[this.estado === 'asomando' ? this.etapa : 0];
    const vel = this.estado === 'asomando' ? 0.35 : this.rapido ? 3 : 0.32;
    const k = Math.min(1, dt * vel * 2.2);
    this.v.dedos += (obj[0] - this.v.dedos) * (this.estado === 'asomando' ? Math.min(1, dt * 0.8) : this.rapido ? k : Math.min(1, dt * 0.35));
    this.v.cara += (obj[1] - this.v.cara) * k;
    this.v.cuerpo += (obj[2] - this.v.cuerpo) * k * 0.7;
    this.posar(dt, j);
    this.calcularPeligro(j);
  }

  posar(dt, j) {
    const t = this.titiritero; if (!t) return;
    const raiz = this.rig.raiz;
    // 6 · ladear la cabeza: cuando le miras poco tiempo, curioso
    const quiereLadeo = this.estado === 'asomando' && this.tMirado > 0.3 && this.tMirado < 2 ? Math.sin(this.reloj * 0.7) > -0.2 ? 1 : -0.4 : 0;
    this.ladeo += (quiereLadeo - this.ladeo) * Math.min(1, dt * 1.2);
    switch (this.estado) {
      case 'asomando': case 'retirandose':
        if (this.umbral) t.asomo(this.v, { t: this.reloj, mirado: this.tMirado, ladeo: this.ladeo, ojo: j.ojo });
        break;
      case 'empujando': t.empujar(this.empuje.f, { ojo: j.ojo }); break;
      case 'dormido':
        raiz.visible = false; raiz.userData.soloEnFoto = true;
        if (this.umbral) t.dormido({ t: this.reloj, ojo: j.ojo, ojosAbiertos: this.ojosAbiertos });
        break;
      case 'andando': {
        // 7 · caminar encorvado: no se ve a simple vista, pero el visor y las fotos lo pillan por el pasillo
        raiz.visible = false; raiz.userData.soloEnFoto = true;
        const d = this.posAnterior ? this.pos.clone().sub(this.posAnterior) : new THREE.Vector3();
        if (d.lengthSq() > 1e-8) this.rumbo = Math.atan2(d.x, d.z);
        this.posAnterior = this.pos.clone();
        this.fasePaso += dt * Math.PI / 0.65;
        t.caminar(this.pos, this.rumbo, this.fasePaso, 0.7);
        break;
      }
      default: raiz.userData.soloEnFoto = false;
    }
  }

  actualizarAsomo(dt, j) {
    this.tEstadoAsomo = this.tEstado;
    const t = this.titiritero;
    const punto = this.marco.localToWorld(this.v.cara > 0.2 ? t.puntoCabeza() : t.puntoMano());
    const hacia = punto.clone().sub(j.ojo); const dist = hacia.length(); hacia.normalize();
    const mirado = hacia.dot(j.dir) > Math.cos(THREE.MathUtils.degToRad(20)) && dist < 9;
    if (mirado) { this.tMirado += dt; this.tNoMirado = 0; } else { this.tNoMirado += dt; if (this.tNoMirado > 1) this.tMirado = 0; }
    this.tEtapa += dt;

    // no se deja acercar a menos de un metro
    if (!this.final && this.umbral.c.distanceTo(j.ojo) < DIST_MIN) { this.retirarse(false, 'te acercas a menos de un metro'); return; }
    // la linterna de lleno medio segundo: retrocede rápido (y la linterna gasta el doble mientras le da)
    const luz = this.iluminado(j, punto, 4.5);
    this.enLuz = luz;
    this.tLuz = luz ? (this.tLuz || 0) + dt : 0;
    if (this.tLuz > 0.5) { this.retirarse(true, 'linterna'); return; }
    if (mirado) {
      // 5 · menos de 2 s: quieto (y 6 · ladea la cabeza). Entre 2 y 6: retrocede despacio, sin desaparecer.
      if (this.tMirado > 2 && this.tMirado < 6 && this.tEtapa > 1.4 && this.etapa > 1) { this.etapa--; this.tEtapa = 0; this.informe.log(`Le miras: retrocede a «${ETAPAS[this.etapa]}»`); }
      if (this.tMirado >= 6 && this.etapa === 1 && this.tEtapa > 3) this.retirarse(false, 'le has aguantado la mirada');
    } else if (this.tEtapa > 3.2 + Math.random() * 2 && this.etapa < this.etapaMax) {
      this.etapa++; this.tEtapa = 0;
      if (this.etapa >= 3) this.ultimoFuerte = this.reloj;
      const p = this.marco.localToWorld(t.puntoCabeza());
      if (this.etapa === 2) this.sonido?.sonar('respira', p, { vol: 0.55, alcance: 1 });
      if (this.etapa === 4) this.sonido?.sonar('roce', p, { vol: 0.6 });
      this.informe.log(`Asomo: ${ETAPAS[this.etapa]}`);
    }
    if (this.etapa === this.etapaMax && this.tEtapa > (this.etapa >= 3 ? 9 : 7)) this.retirarse(false, 'se cansa');
  }

  actualizarEmpuje(dt, j) {
    const e = this.empuje, u = this.umbral;
    e.f = Math.max(0, e.f - dt * 2.2);
    const punto = this.marco.localToWorld(new THREE.Vector3(0, 1.5, -0.2));
    if (this.iluminado(j, punto, 4.5)) { this.enLuz = true; this.tLuz = (this.tLuz || 0) + dt; if (this.tLuz > 0.8) { this.retirarse(true, 'linterna'); this.tLuz = 0; return; } }
    e.tSig -= dt;
    if (e.tSig <= 0 && e.golpes < 3) {
      e.golpes++; e.f = 1; e.tSig = 2.4 + Math.random() * 0.8;
      this.sonido?.sonar('golpe', u.c.clone().setY(1.4), { vol: 1, alcance: 1.6 });
      this.sonido?.sonar('puerta', u.c.clone().addScaledVector(u.x, u.ancho / 2), { vol: 0.6, tono: 0.7 });
      this.alGolpe?.(u);
      this.informe.log(`Empujón ${e.golpes}/3 contra la sal de ${u.tipo} #${u.id}`);
      if (e.golpes === 3) this.alEmpujar?.(u);
    }
    if (e.golpes >= 3 && e.f <= 0.05) { this.estado = 'retirandose'; this.rapido = false; this.v = { dedos: 0, cara: 0, cuerpo: 0 }; this.tEstado = 0; }
  }

  // ---------- el director: fases, vigilancia y rastro ----------
  dirigir(dt, j) {
    const c = this.ciclo;
    c.t += dt;
    if (c.t > c.dur && this.estado !== 'asomando' && this.estado !== 'empujando') this.cambiarFase(SIGUIENTE[c.fase], 'toca');
    // quieto y a oscuras: pierde tu rastro poco a poco
    const v = this.vPrev ? Math.hypot(j.ojo.x - this.vPrev.x, j.ojo.z - this.vPrev.z) / Math.max(dt, 1e-3) : 0;
    this.vPrev = j.ojo.clone();
    const oscuro = !j.luzPos || j.carga < 0.2;
    this.quietoOscuro = v < 0.12 && oscuro ? this.quietoOscuro + dt : 0;
    if (this.quietoOscuro > 25 && c.fase === 'asedio') { this.cambiarFase('retirada', 'te quedas quieto a oscuras: pierde tu rastro'); this.quietoOscuro = 0; }
    if (this.rastro && this.reloj - this.rastro.t > 40) this.rastro = null;

    // vigilancia: lo que miras sin parar
    for (const [u, s] of this.vigilancia) this.vigilancia.set(u, s * Math.exp(-dt / 25));
    // el umbral que vigilas: el más cercano dentro de la mirada (los de detrás quedan tapados por él)
    let mirado = null, dmin = 8;
    for (const u of this.umbrales) { const d = u.c.clone().sub(j.ojo); const dist = d.length(); if (d.normalize().dot(j.dir) > Math.cos(0.3) && dist < dmin) { dmin = dist; mirado = u; } }
    if (mirado) this.vigilancia.set(mirado, (this.vigilancia.get(mirado) || 0) + dt);
    if (mirado && this.vigilancia.get(mirado) > 14 && (this.estado === 'dormido' || this.estado === 'fuera') && c.fase !== 'acecho' && c.fase !== 'retirada') {
      const espalda = this.umbrales.filter(u => u !== mirado && !this.sellados?.has(u) && u.tipo !== 'cruz' && u.c.clone().sub(j.ojo).normalize().dot(j.dir) < -0.2 && u.c.distanceTo(j.ojo) > DIST_MIN + 0.3);
      if (espalda.length) {
        const u = espalda.reduce((a, b) => (b.c.distanceTo(j.ojo) < a.c.distanceTo(j.ojo) ? b : a));
        this.vigilancia.set(mirado, 0);
        this.dormir(u, j.ojo);
        this.espalda = u;
        this.tProximo = 3 + Math.random() * 3;
        this.informe.log(`Vigilas ${mirado.tipo} #${mirado.id} sin parar: se cambia en silencio a ${u.tipo} #${u.id}, a tu espalda`);
      }
    }
  }

  // La IA: según la fase, a dónde va y qué hace cuando toca.
  pensar(j) {
    if (this.tEstado < this.tProximo || !this.umbrales.length || !this.mapa?.listo) return;
    const f = this.ciclo.fase, mia = this.mapa.salaEn(j.ojo);
    const usable = u => (this.final || !this.sellados?.has(u)) && u.tipo !== 'cruz';
    const tuyos = this.umbrales.filter(u => mia && u.salas?.includes(mia) && u.tipo !== 'cruz' && u.c.distanceTo(j.ojo) > DIST_MIN + 0.2);
    const lejos = this.umbrales.filter(u => usable(u) && !(mia && u.salas?.includes(mia)));
    const r = Math.random();
    this.tEstado = 0;
    // se cambió a tu espalda mientras vigilabas otra cosa: ahí es donde se asoma
    if (this.espalda && this.espalda === this.umbral && this.estado === 'dormido' && f !== 'acecho' && f !== 'retirada') {
      this.espalda = null; this.asomarse(this.umbral, j.ojo, 'a tu espalda'); return;
    }
    this.espalda = null;

    if (f === 'acecho') {
      // lejos de ti, de umbral en umbral; a veces, pasos al otro lado de tu pared
      if (r < 0.25) { this.forzarPasos(j.ojo); this.tProximo = 18; return; }
      const lista = lejos.length ? lejos : this.umbrales.filter(usable);
      const u = lista[Math.floor(Math.random() * lista.length)];
      if (u && u !== this.umbral) this.irA(u, j.ojo, `acecha: se mueve a ${u.tipo} #${u.id}`);
      else this.tProximo = 10;
      return;
    }
    if (f === 'presion') {
      if (r < 0.2) { this.forzarPasos(j.ojo); this.tProximo = 12; return; }
      if (r < 0.3) { this.seguir(14); return; }
      const lista = tuyos.filter(usable);
      if (!lista.length) { const u = lejos[0]; if (u) this.irA(u, j.ojo, 'presiona'); return; }
      // el que menos vigilas
      lista.sort((a, b) => (this.vigilancia.get(a) || 0) - (this.vigilancia.get(b) || 0) + (Math.random() - 0.5) * 2);
      const u = lista[0];
      if (u === this.umbral && this.estado === 'dormido') this.asomarse(u, j.ojo, 'presiona');
      else this.irA(u, j.ojo, `presiona: va a ${u.tipo} #${u.id} de tu sala`);
      return;
    }
    if (f === 'asedio') {
      // a tu puerta: si está sellada, la empuja; si no, se asoma entero
      const sellado = tuyos.find(u => this.sellados?.has(u) && u.tipo === 'puerta');
      if (sellado && this.puedeFuerte() && r < 0.6) {
        if (this.umbral === sellado || (this.umbral && this.umbral.c.distanceTo(sellado.c) < 0.5)) this.empujar(sellado, j.ojo);
        else { this.dormir(sellado, j.ojo); this.tProximo = 2; this.informe.log('Va hacia la puerta sellada'); }
        return;
      }
      const lista = tuyos.filter(usable);
      const u = lista.length ? lista.reduce((a, b) => ((this.vigilancia.get(b) || 0) < (this.vigilancia.get(a) || 0) ? b : a)) : null;
      if (!u) { this.tProximo = 6; return; }
      if (u === this.umbral && this.estado === 'dormido') this.asomarse(u, j.ojo, 'asedio');
      else this.irA(u, j.ojo, `asedio: va a ${u.tipo} #${u.id}`);
      return;
    }
    // retirada: al umbral más lejano, y silencio
    const lista = this.umbrales.filter(usable);
    if (!lista.length) return;
    const u = lista.reduce((a, b) => (b.c.distanceTo(j.ojo) > a.c.distanceTo(j.ojo) ? b : a));
    if (u !== this.umbral) this.irA(u, j.ojo, 'se retira lejos');
    else this.tProximo = 60;
  }

  // Al llegar andando a un umbral: dormir o, si toca, asomarse
  actualizarAndar(dt, j) {
    const r = this.ruta;
    if (!r || this.iRuta >= r.length - 1) {
      this.ruta = null; this.posAnterior = null;
      if (this.destino) {
        const u = this.destino, f = this.ciclo.fase;
        const mia = this.mapa?.salaEn(j.ojo), mismaSala = mia && u.salas?.includes(mia);
        const p = f === 'asedio' ? 0.9 : f === 'presion' ? 0.65 : /oye/.test(this.motivoAndar || '') ? 0.7 : 0.1;
        if (this.auto && mismaSala && Math.random() < p) this.asomarse(u, j.ojo, f === 'acecho' ? 'llega a tu puerta' : f);
        else this.dormir(u, j.ojo);
      } else this.irseDe();
      return;
    }
    super.actualizarAndar(dt, j);
  }

  // ---------- peligro: la estática del walkie y el latido ----------
  calcularPeligro(j) {
    let p = 0;
    const cerca = this.umbrales.length ? this.umbrales.reduce((a, b) => (b.c.distanceTo(j.ojo) < a.c.distanceTo(j.ojo) ? b : a)) : null;
    if (cerca) {
      const donde = this.estado === 'andando' || this.estado === 'siguiendo' ? this.pos : this.umbral ? this.umbral.c : null;
      if (donde) {
        const d = Math.hypot(donde.x - cerca.c.x, donde.z - cerca.c.z);
        p = THREE.MathUtils.clamp(1 - d / 6, 0, 1);
        if (this.estado === 'asomando' || this.estado === 'empujando') p = Math.max(p, 0.9);
      }
    }
    this.peligro += (p - this.peligro) * 0.05;
    // latido: a menos de 2 m del umbral que miras
    this.latido = false;
    if (this.umbral && (this.estado === 'dormido' || this.estado === 'asomando' || this.estado === 'empujando')) {
      const d = this.umbral.c.clone().sub(j.ojo), dist = d.length();
      this.latido = d.normalize().dot(j.dir) > 0.8 && dist < 6;
    }
  }

  // ---------- rastro: arañazos en el marco donde se agarró ----------
  arañar() {
    if (!this.umbral || this.umbral.tipo !== 'puerta') return;
    const m = new THREE.Mesh(GEO_ARAÑAZO, matArañazo());
    const t = this.titiritero;
    m.position.copy(this.marco.localToWorld(new THREE.Vector3(this.lateral * (t.hw + 0.06), t.yMano() - 0.03, 0.004)));
    m.quaternion.copy(this.marco.getWorldQuaternion(new THREE.Quaternion()));
    m.rotateZ((Math.random() - 0.5) * 0.4 + 0.3 * this.lateral);
    m.userData.noEnFoto = false;
    this.scene.add(m);
    this.marcas.push(m);
    if (this.marcas.length > 8) this.scene.remove(this.marcas.shift());
    this.informe.log('Deja arañazos en el marco');
  }

  // ---------- la foto: dormido sale de pie al otro lado; andando, encorvado en el pasillo ----------
  antesFoto(desde) {
    this.palidezPrevia = this.uPalidez.value;
    this.uPalidez.value = 1;
    if (this.estado === 'dormido' && this.umbral) { this.colocar(this.umbral, desde); this.titiritero?.dormido({ t: this.reloj, ojo: desde, ojosAbiertos: this.ojosAbiertos }); }
    if (this.estado === 'dormido') this.informe.log(`Foto con el Largo dormido en ${this.umbral.tipo} #${this.umbral.id} (${this.ojosAbiertos ? 'ojos abiertos' : 'ojos cerrados'})`);
    if (this.estado === 'andando') this.informe.log('Foto con el Largo andando encorvado');
  }

  // ---------- demostración de las animaciones (ordenador: teclas 1-8 con J) ----------
  demo(nombre, ojo) {
    const u = this.umbralMasVisible(ojo, this.ultimaDir || new THREE.Vector3(0, 0, -1)) || this.umbrales[0];
    if (!u || !this.cuerpo) { this.informe.log('Demo: hace falta un umbral marcado y el modelo cargado'); return; }
    this.auto = false;
    this.demoModo = nombre; this.tDemo = 0;
    this.colocar(u, ojo);
    this.rig.raiz.visible = true;
    this.informe.log(`Demo: ${nombre} en ${u.tipo} #${u.id}`);
  }
  // Final de línea abierta: de pie, quieto, a un metro de ti, mirándote
  plantarse(pos) { this.auto = false; this.demoModo = 'plantado'; this.tDemo = 0; this.plantado = pos.clone(); this.rig.raiz.visible = true; this.informe.log('El Largo entra y se queda de pie, quieto'); }
  pararDemo() { this.demoModo = null; this.rig.raiz.visible = false; this.estado = 'fuera'; this.informe.log('Demo parada'); }

  actualizarDemo(dt, j) {
    const t = this.titiritero, n = this.demoModo; this.tDemo += dt;
    this.ultimaDir = j.dir.clone();
    const k = Math.min(1, this.tDemo / 3), ojo = j.ojo;
    const ida = (Math.sin(this.tDemo * 0.6) * 0.5 + 0.5);
    this.matOjo.emissiveIntensity = 0.25;
    this.rig.raiz.visible = true;
    switch (n) {
      case 'dedos': t.asomo({ dedos: k, cara: 0, cuerpo: 0 }, { t: this.reloj, mirado: 0, ojo }); break;
      case 'cara': t.asomo({ dedos: 1, cara: k, cuerpo: 0 }, { t: this.reloj, mirado: 0, ojo }); break;
      case 'retirarse': t.asomo({ dedos: 1 - ida * 0, cara: 1 - k, cuerpo: 0 }, { t: this.reloj, mirado: 0, ojo }); break;
      case 'empujar': t.empujar(Math.max(0, Math.sin(this.tDemo * 2.5)), { ojo }); break;
      case 'quieto': t.asomo({ dedos: 1, cara: 1, cuerpo: 0 }, { t: this.reloj, mirado: 1, ojo }); break;
      case 'ladear': t.asomo({ dedos: 1, cara: 1, cuerpo: 0 }, { t: this.reloj, mirado: 1, ladeo: Math.sin(this.tDemo * 0.8), ojo }); break;
      case 'cuerpo': t.asomo({ dedos: 1, cara: 1, cuerpo: k }, { t: this.reloj, mirado: 0, ojo }); break;
      case 'dormido': t.dormido({ t: this.reloj, ojo, ojosAbiertos: true }); break;
      case 'plantado': {
        const pos = this.plantado, rumbo = Math.atan2(ojo.x - pos.x, ojo.z - pos.z);
        this.marco.matrix.identity(); this.marco.matrixWorldNeedsUpdate = true; this.marco.updateMatrixWorld(true);
        t.caminar(pos, rumbo, 0, 0);
        t.c.mirarA(ojo, 1, 0);
        break;
      }
      case 'caminar': {
        // de un lado al otro por delante del umbral, al otro lado
        const u = this.umbral, x = u.x.clone(), z = u.n.clone().multiplyScalar(-u.lado(ojo));
        const a = Math.sin(this.tDemo * 0.25) * 1.6, pos = u.pie().addScaledVector(z, 1.4).addScaledVector(x, a);
        const rumbo = Math.atan2(x.x, x.z) + (Math.cos(this.tDemo * 0.25) > 0 ? 0 : Math.PI);
        this.marco.matrix.identity(); this.marco.matrixWorldNeedsUpdate = true; this.marco.updateMatrixWorld(true);
        t.caminar(pos, rumbo, this.tDemo * Math.PI / 0.65, 0.7);
        break;
      }
    }
  }

  texto() {
    const u = this.umbral ? `${this.umbral.tipo} #${this.umbral.id}` : '-';
    const e = this.estado === 'asomando' ? ` · ${ETAPAS[this.etapa]}` : '';
    return `Largo: ${this.estado}${e} · ${u} · ${this.ciclo.fase}`;
  }
}

const GEO_ARAÑAZO = new THREE.PlaneGeometry(0.12, 0.16);
let _matArañazo = null;
function matArañazo() {
  if (_matArañazo) return _matArañazo;
  const c = document.createElement('canvas'); c.width = 64; c.height = 96;
  const g = c.getContext('2d');
  g.strokeStyle = 'rgba(235,225,205,0.85)'; g.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    g.lineWidth = 1.2 + Math.random();
    g.beginPath(); g.moveTo(14 + i * 11, 8 + Math.random() * 6);
    g.bezierCurveTo(16 + i * 11, 35, 10 + i * 12, 60, 12 + i * 11 + Math.random() * 4, 86 - Math.random() * 10); g.stroke();
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  _matArañazo = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  return _matArañazo;
}
