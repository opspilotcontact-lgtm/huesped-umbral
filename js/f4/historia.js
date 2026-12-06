// F4 · El director de la noche: decide qué dice Tomás (y qué dice el Largo con su voz) según lo que haces.
// Sigue el guion del doc (pestaña «Guion»): contacto y tiza → apagón y cámara → el rastro → la caída (minuto 20)
// → el cierre (el orden del FX4) → amanecer, o línea abierta si contestas tres veces a la voz falsa.
// Todo va por eventos del juego, con tiempos de respaldo para que la noche no se quede atascada.
import * as THREE from 'three';
import { HORAS, FAXES, HOJA_HUMEDA } from './guion.js';
import { Pista } from './pista.js';

const MIN = 60;
const HAB_ROL = { dormitorio: 'dormitorio', baño: 'bano', bano: 'bano', cocina: 'cocina', salón: 'salon', salon: 'salon', pasillo: 'pasillo' };
const ORDEN = { espera: 0, contacto: 1, indicativo: 2, tiza: 3, apagon: 4, rastro: 5, caida: 6, cierre: 7, apagar: 8, amanecer: 9, linea: 9 };

// «Tomás repite»: las frases que dicen qué hacer ahora. Si pulsas el botón y sueltas sin hablar, o te quedas un
// minuto sin avanzar, Tomás repite la última que dijo (la misma toma grabada). Una vez cada 45 s como mucho.
const INSTRUCCIONES = new Set(['T02', 'T03', 'T07', 'T08', 'T09', 'T10', 'T12b', 'T13', 'T15', 'T16', 'A01', 'A02',
  'R01', 'R02', 'R03', 'R05', 'T19', 'T24', 'N01', 'A03', 'T31', 'A04', 'T34']);
const REPITE_CADA = 45, QUIETO = 60;
const FASES_REPITE = new Set(['contacto', 'indicativo', 'tiza', 'apagon', 'rastro', 'cierre']);

// El parte: en cada paso de la noche el fax imprime una hoja corta con lo que toca, de puño y letra de Tomás.
// La primera (la tiza) está ya en la mesa del puesto: el fax no llega a la casa hasta el apagón.
const PARTES = {
  tiza: 'Con la tiza, una raya en el marco de cada puerta. Por dentro, de arriba abajo.\nLuego las ventanas, y el espejo grande si lo hay.\nY una cruz en la pared, junto al grifo. T.',
  camara: 'Busca la cámara de Pilar donde se guardan las cosas que no se usan.\nAgáchate y mira debajo. T.',
  cubeta: 'Coge la sal de tu mesa y ve a la cubeta del lavabo, junto a la cruz.\nAgua hasta la mitad, un puñado de sal y la foto dentro.\nMécela despacio. T.',
  fotos: 'Antes de entrar en un cuarto, mira por el visor. Si ves algo, foto.\nRevélala, sécala y mándamela por el fax.\nEl número está en mi tarjeta, junto a la radio. T.',
  pila: 'Si se te va la radio, son las pilas.\nHay una petaca de 4,5 en algún cajón. Déjala junto a la radio. T.',
  ultimo: 'Todo sellado. Hazle una foto al último y mándamela. T.',
  apagar: 'Apaga la radio ya. Aunque te llame con mi voz. T.',
};

export class Historia {
  // j: lo que el juego expone (cabeza, dirOjo, sala, puesto, walkieColocado, mapa, empezarNoche, crearPapel, vibrar, U)
  constructor({ emisora, fax, camaraF, camara, sal, tiza, radio, cubeta, dinamo, manos, informe, renderer, j }) {
    Object.assign(this, { emisora, fax, camaraF, camara, sal, tiza, radio, cubeta, dinamo, manos, informe, renderer, j });
    this.fase = 'espera'; this.t = 0; this.hecho = new Set(); this.tareas = [];
    this.falsas = 0; this.ultimaFalsa = -99; this.ultimaVerdad = -99;
    this.envios = 0; this.tIni = null;
    this.oscuro = 0; this.fotosVacias = 0;
    sal.tipos = ['puerta', 'ventana', 'cruz'];
    sal.ponerUmbrales(tiza.umbrales());
    radio.carga = 1; // la pila dura hasta el minuto 17 (lo decide la historia)
    fax.papel = 4;   // FX1 y tres respuestas: a la tercera foto se acaba el rollo (T50)

    emisora.alHablado = h => this.alHablado(h);
    emisora.alClics = n => this.alClics(n);
    emisora.alGritar = () => this.alGritar();
    emisora.alCanal = c => this.alCanal(c);
    fax.alConectar = conDoc => this.alConectar(conDoc);
    fax.alEnviado = foto => this.alEnviado(foto);
    fax.respuestaDe = foto => this.respuestaDe(foto);
    fax.alSinPapel = () => this.una('T50', () => this.decir('T50'));
    fax.alArrancar = h => this.alArrancar(h);
    emisora.alMudo = () => this.pedirRepeticion('pulsas sin hablar');
    // guía: lo que Tomás repite, los partes del fax, la pista de luz y lo que aparece en el puesto
    this.instruccion = null; this.tRepite = -99; this.nQuieto = 0; this.tProgreso = 0; this.firma = '';
    this.parteDebido = null; this.textosParte = new Set(); this.tRecibe = -99;
    this.porAparecer = new Set();
    this.pista = new Pista(j.scene);
    // las hojas de Tomás tapan el parte que nadie ha cogido (el parte viejo ya no vale)
    const recibir = fax.recibir.bind(fax);
    fax.recibir = c => { if (!c?.parte) this.retirarPartes(); this.tRecibe = this.t; return recibir(c); };
    const cambiar = radio.cambiarPila.bind(radio);
    radio.cambiarPila = nueva => { cambiar(nueva); this.alPila(); };
    document.addEventListener('visibilitychange', () => { if (!document.hidden && this.fase !== 'espera' && this.t - (this.tOculto || 0) > 5) this.decir('T40'); else if (document.hidden) this.tOculto = this.t; });
  }

  // ---------- utilidades ----------
  get largo() { return this.j.largo; }
  una(clave, fn) { if (this.hecho.has(clave)) return false; this.hecho.add(clave); fn(); return true; }
  luego(seg, fn) { this.tareas.push({ t: this.t + seg, fn }); }
  decir(codigo, op = {}) {
    const p = this.emisora.decir(codigo, op);
    const l = typeof codigo === 'string' ? codigo : codigo.codigo;
    if (INSTRUCCIONES.has(l) && !op.repite) { if (l !== this.instruccion) this.nQuieto = 0; this.instruccion = l; this.tProgreso = this.t; }
    p.then(r => {
      if (!r.oido) return;
      if (/^F/.test(l)) this.ultimaFalsa = this.t;
      else if (/^[TRNKA]/.test(l)) this.ultimaVerdad = this.t;
    });
    return p;
  }
  min() { return this.tIni === null ? 0 : (this.t - this.tIni) / MIN; }
  habDe(u) {
    const s = u?.salas?.find(x => x !== this.j.puesto) || u?.salas?.[0];
    return HAB_ROL[s?.rol] || 'otra';
  }
  horaReal() {
    const d = new Date(); let h = d.getHours(), m = Math.round(d.getMinutes() / 15) * 15;
    if (m === 60) { m = 0; h = (h + 1) % 24; }
    const k = `${String(h).padStart(2, '0')}${String(m).padStart(2, '0')}`;
    return HORAS.some(([c]) => c === k) ? k : '0245';
  }
  saltar(fase) {
    // depuración: llevar la noche a un punto (contacto, tiza, apagon, rastro, pila, caida, cierre, amanecer, linea)
    this.emisora.callar();
    if (this.tIni === null) this.tIni = this.t;
    if (fase === 'pila') { this.tIni = this.t - 17 * MIN; this.fase = 'rastro'; return; }
    if (fase === 'caida') { this.tIni = this.t - 20 * MIN; this.hecho.add('pila'); this.hecho.add('pilaNueva'); this.fase = 'rastro'; return; }
    if (fase === 'cierre') { this.hecho.add('pila'); this.hecho.add('pilaNueva'); this.empezarCierre(); return; }
    if (fase === 'amanecer') return this.amanecer();
    if (fase === 'linea') return this.lineaAbierta();
    if (fase === 'rastro') { this.hecho.add('FX1'); this.tRastro = this.t; }
    if (fase === 'apagon') { this.j.empezarNoche(); }
    this.fase = fase; this.tFase = this.t;
    this.informe.log(`Historia: salto a ${fase}`);
  }

  // ---------- eventos del juego ----------
  alHablado({ durante }) {
    // contestar a la voz falsa: lo último que te ha hablado fue el Largo, hace menos de 12 s
    if (this.ultimaFalsa > this.ultimaVerdad && this.t - this.ultimaFalsa < 12 && this.fase !== 'linea' && this.fase !== 'amanecer') return this.contestaFalsa();
    if (this.fase !== 'contacto' && durante && /^[TRNK]/.test(durante)) { this.una('T04', () => this.decir('T04')); return; }
    if (this.largo && (this.largo.estado === 'andando' || this.largo.estado === 'siguiendo') && this.largo.pos?.distanceTo(this.j.cabeza) < 4) this.una('T14', () => this.decir('T14', { prioridad: true }));
    if (this.fase === 'contacto') {
      this.emisora.callar();
      this.fase = 'indicativo'; this.tIni = this.t;
      this.informe.log('Historia: contestas a Tomás');
      this.decir('T03').then(() => { this.t03Hecho = true; });
    } else if (this.fase === 'indicativo' && this.t03Hecho) this.indicativoDicho = true;
  }
  // tu indicativo, cuando Tomás ha acabado de pedírtelo
  trasIndicativo() {
    this.fase = 'tiza'; this.tFase = this.t;
    const hora = this.horaReal();
    for (const [c, op] of [['T05a'], ['T05h', { var: hora }], ['T05b'], ['T06'], ['T07']]) this.decir(c, op);
    this.decir('T08');
  }
  alClics(n) {
    if (this.ultimaFalsa > this.ultimaVerdad && this.t - this.ultimaFalsa < 15 && this.hecho.has('pilaNueva')) return this.contestaFalsa();
    const k = this.esperaClic; if (!k) return this.pedirRepeticion(`${n} clic${n > 1 ? 's' : ''}`);
    this.esperaClic = null;
    if (k.espera && !k.espera.includes(n)) this.decir('K06');
    k.luego?.();
  }
  alGritar() {
    if (this.fase === 'espera' || this.t - (this.tGrito || -99) < 60) return;
    this.tGrito = this.t;
    this.largo?.oir(this.j.cabeza.clone(), 0.6, 'tu voz', this.j.cabeza);
    this.decir('T41');
  }
  alCanal(c) {
    this.tCanal = this.t;
    if (c === 9 && this.hecho.has('FX3')) this.una('T27', () => this.decir('T27', { prioridad: true }));
    if (c === 9 && this.fase === 'caida' && this.t > this.tCaida + 40) this.una('T31', () => {
      this.emisora.callar();
      this.decir('T31', { prioridad: true }).then(() => this.luego(4, () => { this.fax.recibir(FAXES.FX4); this.empezarCierre(); }));
      this.decir('F05');
    });
  }
  alUmbral(u) {
    if (!u || this.fase !== 'tiza') return;
    this.una('T09', () => this.decir('T09'));
    this.sal.ponerUmbrales(this.tiza.umbrales());
  }
  alSala(s) {
    if (this.fase === 'tiza' && this.hecho.has('T09') && s && s !== this.j.puesto) this.una('T10', () => this.decir('T10'));
  }
  alNoche() {
    this.una('T12', () => { this.decir('T12', { prioridad: true }); this.fase = 'apagon'; this.tFase = this.t; this.radio.gasta = false; });
  }
  alCoger(obj) {
    if (obj === this.camaraF.grupo) this.una('camara', () => {
      this.luego(1.2, () => { const f = this.fotoPilar(); this.pilar = f; this.camaraF.expulsar(f, this.t); this.camaraF.alFoto?.(f); });
      this.decir('T17'); this.decir('R01');
    });
    if (obj === this.sal.bote && this.fase !== 'espera') this.una('T25', () => this.decir('T25'));
    if (this.pilar && obj === this.pilar) this.hecho.add('pilarCogida');
    if (obj.userData?.esFoto) {
      const e = obj.userData.estado;
      if (e.mojada > 0.3) this.una('R05', () => this.decir('R05'));
      if (obj.userData.enCubetaAntes && e.sal < 0.2 && this.cubeta.salinidad < 0.15) this.una('R06', () => this.decir('R06'));
    }
  }
  alFoto(foto) {
    if (this.fase === 'cierre' && this.cierreHecho) { this.fotoFinal = foto; this.una('F07', () => this.decir('F07', { canal: 0 })); }
  }
  alDisparo(conLargo) {
    if (conLargo) { this.fotosVacias = 0; return; }
    if (++this.fotosVacias >= 2) this.una('T28', () => this.decir('T28'));
  }
  alFax(texto) {
    if (texto === FAXES.FX1) this.una('T16', () => { this.decir('T16'); this.fase = 'rastro'; this.tRastro = this.t; });
  }
  alArrancar(h) {
    if (h.texto === FAXES.FX1) this.hecho.add('FX1leido');
    if (h.texto === FAXES.FX4) this.hecho.add('FX4leido');
    if (h.texto === FAXES.FX5) this.una('caboSuelto', () => this.luego(3, () => { const f = this.fotoCaboSuelto(); this.camaraF.expulsar(f, this.t); this.camaraF.alFoto?.(f); this.informe.log('FINAL · amanecer: la cámara expulsa una foto más'); }));
  }
  alConectar(conDoc) {
    this.una('N03', () => this.decir('N03'));
    const l = this.largo;
    if (l?.umbral && (l.estado === 'asomando' || l.estado === 'dormido') && l.umbral.c.distanceTo(this.fax.grupo.getWorldPosition(new THREE.Vector3())) < 2.5) this.una('T29', () => this.decir('T29', { prioridad: true }));
  }
  alEnviado(foto) {
    this.envios++;
    this.una('T21', () => this.decir('T21'));
    if (this.envios === 3) this.fax.papel = 0; // se acaba el rollo: la respuesta se queda en memoria (T50)
    if (this.fase === 'cierre' && foto === this.fotoFinal) {
      this.luego(6, () => this.decir('T35', { canal: 9, prioridad: true }).then(() => { this.fase = 'apagar'; this.tFase = this.t; this.informe.log('Historia: hay que apagar el walkie'); }));
    }
  }
  alPila() {
    if (!this.hecho.has('pila')) return;
    this.una('pilaNueva', () => {
      this.radio.gasta = false; this.emisora.encender?.();
      this.luego(2, () => this.decir('F00'));
      this.luego(22, () => this.decir('T53'));
      this.tFalsas = this.t + 60;
    });
  }

  // La respuesta del fax a tus fotos (FX2): tu foto devuelta, tramada, con un círculo y una palabra
  respuestaDe(foto) {
    if (this.fase === 'cierre' && foto === this.fotoFinal) return null;
    if (foto.userData.dePilar) return { texto: 'Esa es la de Pilar. Ya la conozco. Mándame las tuyas. T.', imagen: this.imagenFoto(foto, true) };
    const e = foto.userData.estado, l = this.largo;
    let palabra = 'NADA';
    if (e.sal < 0.3) { palabra = 'NADA'; this.decir('T22'); }
    else if (foto.userData.conLargo) {
      const dormido = foto.userData.estadoLargo === 'dormido';
      palabra = dormido ? 'DORMIDO' : l?.ciclo?.fase === 'asedio' ? 'SAL AQUÍ' : 'NO ENTRES';
      if (dormido) this.decir('T23', { var: this.habDe(foto.userData.umbralLargo) });
      this.una('K01', () => this.contraste(foto));
    } else { this.decir('T22'); }
    if (this.hecho.has('K01')) this.una('T24', () => this.luego(30, () => this.decir('T24')));
    return { texto: `${palabra}\nT.`, imagen: this.imagenFoto(foto, palabra !== 'NADA') };
  }
  // El juego de los clics sobre la foto que te devuelve
  contraste(foto) {
    const dormido = foto.userData.estadoLargo === 'dormido';
    this.decir('K01').then(() => {
      this.esperaClic = { avisos: 0, espera: [1], luego: () => this.decir('K02').then(() => {
        this.esperaClic = { avisos: 0, espera: [dormido ? 2 : 1], luego: () => this.decir('K05', { var: this.habDe(this.largo?.umbrales?.find(u => u !== this.largo.umbral)) }) };
        this.tClic = this.t;
      }) };
      this.tClic = this.t;
    });
  }
  contestaFalsa() {
    this.falsas++;
    this.ultimaFalsa = -99;
    this.informe.log(`Contestas a la voz falsa (${this.falsas} de 3)`);
    this.j.vibrar('left', 0.4, 200);
    if (this.falsas >= 3) this.lineaAbierta();
  }

  // ---------- fotograma ----------
  actualizar(t, dt) {
    this.t = t;
    for (const x of this.tareas.filter(x => x.t <= t)) { this.tareas.splice(this.tareas.indexOf(x), 1); x.fn(); }
    const em = this.emisora, l = this.largo, j = this.j;
    if (j.sala !== this.salaAntes) { this.salaAntes = j.sala; this.alSala(j.sala); }
    if (this.esperaClic && t - this.tClic > 25) {
      this.tClic = t;
      if (++this.esperaClic.avisos > 2) this.esperaClic = null; // no insiste más: sigue la noche
      else this.decir('K07');
    }

    switch (this.fase) {
      case 'espera':
        if (j.walkieColocado) { this.fase = 'contacto'; this.tFase = t; this.tT01 = t + 4; this.informe.log('Historia: Tomás llama por el 7'); }
        break;
      case 'contacto':
        if (!em.ocupada() && t >= this.tT01) { this.decir('T01'); this.tT01 = t + 12 + 5; }
        if (t - this.tFase > 60) this.una('T02', () => this.decir('T02'));
        break;
      case 'indicativo':
        if (this.indicativoDicho && !em.ocupada()) this.trasIndicativo();
        else if (!em.ocupada() && t - this.tIni > 40) this.una('T03bis', () => this.decir('T03'));
        break;
      case 'tiza':
        if (t - this.tFase > 90) this.una('pitido', () => { this.fax.sonido?.sonar('tono', this.fax.grupo.getWorldPosition(new THREE.Vector3()), { vol: 0.6, variante: false }); this.luego(3, () => this.decir('T11')); });
        if (t - this.tFase > 240) this.una('T12b', () => this.decir('T12b'));
        if (t - this.tFase > 360) this.una('nocheSola', () => j.empezarNoche());
        break;
      case 'apagon':
        if (t - this.tFase > 25) this.una('T13', () => this.decir('T13').then(() => { this.tT13 = this.t; }));
        if (this.tT13 && (j.sala === j.puesto || t - this.tT13 > 50)) this.una('T15', () => this.decir('T15').then(() => this.luego(3, () => { this.fax.recibir({ texto: FAXES.FX1, imagen: dibujoCamara() }); this.tFX1 = this.t; })));
        if (this.tFX1 && t - this.tFX1 > 90 && !this.hecho.has('FX1leido')) this.una('A01', () => this.decir('A01'));
        break;
      case 'rastro': this.rastro(t, dt); break;
      case 'caida': this.caida(t); break;
      case 'cierre': this.cierre(t); break;
      case 'apagar':
        if (!em.encendido) this.amanecer();
        // si no lo apagas, la pila se acaba sola a los 5 min: amanece igual, pero lo has oído llamarte hasta el final
        else if (t - this.tFase > 300) this.una('pilaFinal', () => { this.radio.carga = 0; this.informe.log('Historia: no apagaste el walkie; se queda sin pila'); this.amanecer(); });
        else if (!em.ocupada() && t - (this.tLlamada || 0) > 20) {
          this.tLlamada = t;
          if (em.indicativo && !this.hecho.has('U01')) { this.hecho.add('U01'); this.decir({ codigo: 'U01', quien: 'U', canal: 0, texto: 'Aquí Umbral… cambio.' }, { buffer: em.indicativo }); }
          else this.decir('F06', { canal: 0 });
        }
        break;
    }
    this.ambiente(t);
    this.guia(t, dt);
    // sacudir una foto sin revelar: T43
    if (this.hecho.has('camara')) for (const m of this.manos.manos) {
      const o = m.objeto;
      if (o?.userData.esFoto && !o.userData.lienzo && o.userData.estado.sal < 0.05 && !o.userData.enCubetaAntes && m.sacudida?.(t) > 0.4) this.una('T43', () => this.decir('T43'));
    }
    // la linterna a oscuras: A05
    if (this.fase !== 'espera' && this.fase !== 'contacto' && this.fase !== 'amanecer') {
      this.oscuro = j.U.uCarga.value < 0.08 ? this.oscuro + dt : 0;
      if (this.oscuro > 90) this.una('A05', () => this.decir('A05'));
      if (l?.quietoOscuro > 15) this.una('T42', () => this.decir('T42'));
      if (this.sal.cantidad < 0.375 && this.hecho.has('T25')) this.una('T54', () => this.decir('T54'));
      if (l?.estado === 'asomando' && l.umbral?.tipo === 'ventana') this.una('T20', () => this.decir('T20', { prioridad: true }));
    }
  }

  rastro(t, dt) {
    const j = this.j, l = this.largo, m = this.min();
    if (!this.hecho.has('camara') && t - this.tRastro > 90) this.una('A02', () => this.decir('A02'));
    // la foto de Pilar, revelada
    if (this.pilar?.userData.estado.sal > 0.6) this.una('T18', () => { this.decir('T18'); this.decir('T19'); });
    // la cubeta
    if (this.hecho.has('R01') || this.hecho.has('camara')) {
      const c = this.cubeta.grupo.parent ? this.cubeta.grupo.getWorldPosition(new THREE.Vector3()) : null;
      if (c && c.distanceTo(j.cabeza) < 1.3) this.una('R02', () => this.decir('R02'));
      if (this.hecho.has('R02') && this.cubeta.salinidad > 0.3 && this.cubeta.nivel > 0.01) this.una('R03', () => this.decir('R03'));
      if (this.cubeta.foto && this.cubeta.calidadTxt === 'a lo bruto' && t - (this.tR04 || -99) > 60 && (this.nR04 || 0) < 2) { this.tR04 = t; this.nR04 = (this.nR04 || 0) + 1; this.decir('R04'); }
      if (this.cubeta.foto) this.cubeta.foto.userData.enCubetaAntes = true;
    }
    // ante el fax con una foto en la mano
    const fotoEnMano = this.manos.manos.some(x => x.objeto?.userData.esFoto);
    if (fotoEnMano && this.fax.grupo.parent && this.fax.grupo.getWorldPosition(new THREE.Vector3()).distanceTo(j.cabeza) < 1.6) this.una('N01', () => this.decir('N01'));
    if (this.hecho.has('R05') && !this.hecho.has('T21') && t - (this.tA03 || this.t) > 90) this.una('A03', () => this.decir('A03'));
    if (this.hecho.has('R05')) this.tA03 = this.tA03 || t;
    // las imitaciones torpes, a partir del minuto 8
    if (m > 8 && !this.emisora.ocupada() && t > (this.tImit || 0) && (this.nImit || 0) < 5 && !this.hecho.has('pila')) {
      const c = `I0${(this.nImit || 0) + 1}`;
      this.nImit = (this.nImit || 0) + 1; this.tImit = t + 100 + Math.random() * 40;
      this.decir(c).then(() => { if (c === 'I01') this.una('T26', () => this.decir('T26').then(() => this.luego(5, () => { this.fax.recibir(FAXES.FX3); this.hecho.add('FX3'); }))); });
    }
    // el Largo al otro lado de tu puerta
    if (m > 10 && l?.estado === 'asomando' && l.umbral && l.umbral.c.distanceTo(j.cabeza) < 2.2) this.una('F08', () => this.decir('F08'));
    // minuto 17: la pila
    if (m > 17) this.una('pila', () => {
      this.emisora.callar();
      this.decir('T52', { prioridad: true });
      this.radio.carga = Math.min(this.radio.carga, 0.14); this.radio.gasta = true;
      this.luego(14, () => { this.radio.carga = 0; this.informe.log('Historia: el walkie se queda sin pila. La petaca está en un cajón'); });
    });
    // con la pila nueva, la voz falsa pregunta
    if (this.hecho.has('pilaNueva') && t > this.tFalsas && !this.emisora.ocupada()) {
      const lista = ['F10', 'F09', 'F11'].filter(c => !this.hecho.has(c));
      if (lista.length) { const c = lista[0]; this.hecho.add(c); this.decir(c, c === 'F09' ? { var: HAB_ROL[j.sala?.rol] || 'otra' } : {}); this.tFalsas = t + 70; }
    }
    // minuto 20: la caída (con la pila cambiada, o 3 min después si no la encuentras)
    if (m > 20 && (this.hecho.has('pilaNueva') || m > 23)) this.empezarCaida();
  }

  empezarCaida() {
    if (this.fase === 'caida') return;
    this.fase = 'caida'; this.tCaida = this.t;
    this.instruccion = null; // lo que dijo en el 7 ya no vale: ahora en el 7 habla el otro
    this.radio.carga = Math.max(this.radio.carga, 0.6); this.radio.gasta = false;
    this.informe.log('Historia: LA CAÍDA (minuto 20)');
    this.j.crearPapel(HOJA_HUMEDA);
    this.emisora.callar();
    this.decir('T30', { prioridad: true }).then(() => {
      this.emisora.estatica(40);
      this.luego(12, () => this.fax.recibir({ imagen: this.imagenDesdeUmbral(), cabecera: false }));
      this.luego(40, () => { this.decir('F01'); this.tF = this.t; this.nF = 1; });
    });
    if (this.largo) this.largo.cambiarFase('presion', 'la caída');
  }
  caida(t) {
    if (!this.tF || this.emisora.ocupada()) return;
    const f = ['F01', 'F02', 'F03', 'F04', 'F05'];
    if (t - this.tF > 28 && this.nF < 5) {
      const c = f[this.nF++];
      this.tF = t;
      this.decir(c, c === 'F02' ? { var: this.habDe(this.tiza.umbrales().find(u => u.tipo === 'ventana')) } : {});
    }
    if (t - this.tCaida > 5 * MIN) this.una('A04caida', () => this.decir('T27', { canal: 9 }));
  }

  // ---------- los otros canales ----------
  // Solo suenan si estás en ellos: el 19 son camioneros (uno da la cifra del fax que falta), el 9 la central antes
  // de que Tomás se pase a él, el 13 alguien que respira y nunca habla.
  ambiente(t) {
    const em = this.emisora, c = em.canal;
    if (!em.encendido || em.ocupada() || this.fase === 'espera' || this.fase === 'contacto' || this.fase === 'amanecer' || this.fase === 'linea') return;
    if (t - (this.tCanal ?? -99) < 1.5) return;
    this.tAmb ||= {};
    if (t < (this.tAmb[c] ?? 0)) return;
    if (c === 19) {
      this.nCamion = (this.nCamion || 0) + 1;
      this.decir(this.nCamion % 2 ? 'C04' : 'C01', this.nCamion % 2 ? {} : { var: this.habDe(this.tiza.umbrales()[Math.floor(Math.random() * Math.max(1, this.tiza.umbrales().length))]) });
      this.tAmb[c] = t + 40;
    } else if (c === 9 && this.fase !== 'caida' && this.fase !== 'cierre' && this.fase !== 'apagar') {
      this.decir('C02'); this.tAmb[c] = t + 120;
    } else if (c === 13) {
      this.decir('C03'); this.tAmb[c] = t + 10;
    }
  }

  // ---------- el cierre: el orden del FX4 ----------
  empezarCierre() {
    this.fase = 'cierre'; this.tFase = this.t;
    const ums = this.tiza.umbrales(), ini = this.j.inicio;
    const ventanas = ums.filter(u => u.tipo === 'ventana');
    const puertas = ums.filter(u => u.tipo === 'puerta').sort((a, b) => b.c.distanceTo(ini) - a.c.distanceTo(ini));
    const espejo = ums.filter(u => u.tipo === 'cruz' && u.ancho > 0);
    this.orden = [...ventanas, ...puertas, ...espejo];
    this.paso = 0;
    this.sal.ponerUmbrales(ums);
    if (this.largo) { this.largo.final = true; this.largo.cambiarFase('asedio', 'el cierre'); }
    this.informe.log(`Historia: EL CIERRE · orden ${this.orden.map(u => u.tipo[0] + u.id).join(' → ') || '(nada marcado)'}`);
  }
  siguiente() { return this.orden[this.paso]; }
  alSellar(u) {
    if (this.fase !== 'cierre' || this.cierreHecho) return;
    const s = this.siguiente();
    const vale = s && (u === s || (u.tipo === 'ventana' && s.tipo === 'ventana'));
    if (!vale) {
      this.decir('T33', { canal: 9, prioridad: true });
      this.luego(2.5, () => this.sal.romper(u));
      return;
    }
    if (u !== s) { const i = this.orden.indexOf(u); this.orden[i] = s; this.orden[this.paso] = u; } // ventanas: cualquier orden entre ellas
    this.avanzar();
  }
  avanzar() {
    this.paso++;
    const s = this.siguiente();
    if (!s) { this.cierreHecho = true; this.ultimo = this.orden.at(-1); this.informe.log('Historia: todo sellado. Falta la foto del último'); this.decir('T32', { canal: 9 }); return; }
    if (s.tipo === 'puerta' && !this.orden.slice(this.paso + 1).some(u => u.tipo === 'puerta')) this.decir('T34', { canal: 9 });
    else this.decir('T32', { canal: 9 });
  }
  cierre(t) {
    // los que ya estaban sellados cuando llega su turno cuentan
    let s = this.siguiente();
    while (s && !this.cierreHecho && this.sal.sellados.has(s)) { this.paso++; s = this.siguiente(); if (!s) { this.paso--; this.avanzar(); break; } }
    if (t - this.tFase > 40) this.una('F06', () => this.decir('F06', { canal: 0 }));
    if (t - this.tFase > 120 && !this.cierreHecho && t - (this.tA04 || 0) > 90) { this.tA04 = t; this.decir('A04', { canal: 9 }); }
    if (!this.orden.length) this.una('vacio', () => { this.cierreHecho = true; });
    // todo sellado y sin foto del último: Tomás lo recuerda y, a los 4 min, da la noche por cerrada igual
    if (this.cierreHecho) {
      this.tSellado ??= t;
      if (t - this.tSellado > 90 && !this.fotoFinal) this.una('A04foto', () => this.decir('A04', { canal: 9 }));
      if (t - this.tSellado > 240) this.una('T35solo', () => this.decir('T35', { canal: 9, prioridad: true }).then(() => { this.fase = 'apagar'; this.tFase = this.t; this.informe.log('Historia: sin foto del último, Tomás cierra igual'); }));
    }
  }

  // ---------- los finales ----------
  amanecer() {
    if (this.fase === 'amanecer') return;
    this.fase = 'amanecer'; this.tFase = this.t;
    this.informe.log('FINAL · amanecer: walkie apagado');
    const l = this.largo; if (l) { l.auto = false; l.rig.raiz.visible = false; l.estado = 'fuera'; }
    this.emisora.callar(); if (this.emisora.encendido) this.emisora.apagar();
    this.fax.sonido?.apagarZumbido?.(1);
    const U = this.j.U, desde = U.uOscuridad.value;
    this.luego(10, () => {
      const t0 = this.t;
      const aclarar = () => { const k = Math.min(1, (this.t - t0) / 40); U.uOscuridad.value = desde + (0.12 - desde) * k; if (k < 1) this.luego(0.2, aclarar); };
      aclarar();
      this.luego(8, () => { this.fax.papel = Math.max(1, this.fax.papel); this.fax.pendiente = null; this.fax.recibir(FAXES.FX5); });
    });
  }
  lineaAbierta() {
    if (this.fase === 'linea') return;
    this.fase = 'linea'; this.tFase = this.t;
    this.informe.log('FINAL · línea abierta: has contestado tres veces a la voz falsa');
    const j = this.j, l = this.largo;
    this.emisora.callar();
    for (const u of [...this.sal.sellados]) if (u.salas?.includes(j.puesto) || u.c.distanceTo(j.cabeza) < 3) this.sal.romper(u);
    if (l) {
      const d = j.dirOjo.clone().setY(0).normalize(), p = j.cabeza.clone().addScaledVector(d, 1.0); p.y = 0;
      this.luego(4, () => l.plantarse(p));
    }
    this.luego(10, () => { this.fax.papel = Math.max(1, this.fax.papel); this.fax.pendiente = null; this.fax.recibir({ imagen: this.imagenDesdeUmbral(true), cabecera: false }); });
    const bucle = () => {
      if (this.fase !== 'linea') return;
      if (!this.emisora.encendido) this.emisora.encender();
      this.decir({ codigo: 'U02', quien: 'U', canal: 0, texto: '¿Me recibe alguien? Cambio.' }, { buffer: this.emisora.indicativo || undefined }).then(() => this.luego(6, bucle));
    };
    this.luego(14, bucle);
    this.luego(45, () => {
      const U = j.U, t0 = this.t, desde = U.uOscuridad.value;
      const negro = () => { const k = Math.min(1, (this.t - t0) / 8); U.uOscuridad.value = desde + (1 - desde) * k; if (k < 1) this.luego(0.1, negro); else this.informe.log('Fundido a negro con el LED rojo encendido'); };
      negro();
    });
  }

  // ---------- imágenes ----------
  // Lo que se ve en una foto, leído del render target (o del lienzo si es de las nuestras), a lienzo tramado
  imagenFoto(foto, circulo) {
    const L = 256, c = document.createElement('canvas'); c.width = c.height = L;
    const x = c.getContext('2d');
    const src = foto.userData.lienzoSal || foto.userData.lienzo;
    if (src) x.drawImage(src, 0, 0, L, L);
    else {
      const rt = foto.userData.estado.sal > 0.3 ? foto.userData.rtSal || foto.userData.rt : foto.userData.rt;
      try {
        const n = rt.width, buf = new Uint8Array(n * n * 4);
        this.renderer.readRenderTargetPixels(rt, 0, 0, n, n, buf);
        const img = new ImageData(n, n);
        for (let y = 0; y < n; y++) img.data.set(buf.subarray((n - 1 - y) * n * 4, (n - y) * n * 4), y * n * 4);
        const t = document.createElement('canvas'); t.width = t.height = n; t.getContext('2d').putImageData(img, 0, 0);
        x.drawImage(t, 0, 0, L, L);
      } catch (e) { x.fillStyle = '#333'; x.fillRect(0, 0, L, L); }
    }
    tramar(x, L, L);
    if (circulo) { x.strokeStyle = '#111'; x.lineWidth = 4; x.beginPath(); x.ellipse(L * 0.5, L * 0.45, L * 0.3, L * 0.34, 0.2, 0, 6.6); x.stroke(); }
    return c;
  }
  // FL1 / FL2: tu habitación vista desde uno de tus umbrales, y tú de espaldas
  imagenDesdeUmbral(mano = false) {
    const j = this.j, L = 256;
    const u = this.tiza.umbrales().filter(u => u.tipo !== 'cruz').sort((a, b) => a.c.distanceTo(j.cabeza) - b.c.distanceTo(j.cabeza))[0];
    const c = document.createElement('canvas'); c.width = c.height = L;
    const x = c.getContext('2d');
    x.fillStyle = '#222'; x.fillRect(0, 0, L, L);
    if (u) {
      const cam = new THREE.PerspectiveCamera();
      const lado = u.lado ? u.lado(j.cabeza) : 1;
      cam.position.copy(u.c).addScaledVector(u.n, 0.15 * lado).setY(1.75);
      cam.lookAt(j.cabeza.x, j.cabeza.y - 0.3, j.cabeza.z);
      const rt = new THREE.WebGLRenderTarget(256, 256, { colorSpace: THREE.SRGBColorSpace }); rt.isXRRenderTarget = true;
      const raiz = this.largo?.rig?.raiz, vis = raiz?.visible;
      if (raiz) raiz.visible = false; // la foto es suya: él no sale
      try {
        this.camara.renderVista(rt, cam, { conLargo: false, flash: 2 });
        const buf = new Uint8Array(256 * 256 * 4);
        this.renderer.readRenderTargetPixels(rt, 0, 0, 256, 256, buf);
        const img = new ImageData(256, 256);
        for (let y = 0; y < 256; y++) img.data.set(buf.subarray((255 - y) * 1024, (256 - y) * 1024), y * 1024);
        x.putImageData(img, 0, 0);
      } catch (e) { /* sin lectura: queda en gris */ }
      if (raiz) raiz.visible = vis;
      rt.dispose();
    }
    // tú, de espaldas, con las gafas: una silueta en el centro
    x.fillStyle = '#0c0c0c';
    x.beginPath(); x.ellipse(L * 0.5, L * 0.5, 22, 27, 0, 0, 7); x.fill();
    x.fillRect(L * 0.5 - 44, L * 0.6, 88, L * 0.4);
    x.beginPath(); x.ellipse(L * 0.5, L * 0.62, 50, 20, 0, 0, 7); x.fill();
    x.fillStyle = '#3a3a3a'; x.fillRect(L * 0.5 - 26, L * 0.47, 52, 6); // la correa de las gafas
    if (mano) dedosLargos(x, L * 0.5 + 34, L * 0.6);
    tramar(x, L, L);
    return c;
  }
  // La foto de Pilar: su cocina, en marzo. Con sal aparece la mano en la puerta.
  fotoPilar() {
    const n = cocinaPilar(false), s = cocinaPilar(true);
    const f = this.camara.fotoDeLienzos(n, s, this.t, { conLargo: true });
    f.userData.lienzo = n; f.userData.lienzoSal = s; f.userData.esFoto = true; f.userData.dePilar = true;
    return f;
  }
  // Cabo suelto: tu puerta, tu marco con tiza, y una mano de mujer agarrada al borde
  fotoCaboSuelto() {
    const base = this.imagenDesdeUmbral(false);
    const n = document.createElement('canvas'); n.width = n.height = 256;
    const x = n.getContext('2d');
    x.filter = 'sepia(0.5) contrast(1.1)'; x.drawImage(base, 0, 0); x.filter = 'none';
    x.fillStyle = '#e8e2d0'; x.fillRect(40, 20, 7, 220); // la raya de tiza del marco
    manoMujer(x, 47, 120);
    const f = this.camara.fotoDeLienzos(n, n, this.t, { conLargo: false });
    f.userData.lienzo = n; f.userData.esFoto = true;
    return f;
  }

  // ---------- la guía: que nadie se quede sin saber qué toca ----------
  guia(t, dt) {
    const j = this.j;
    // lo del puesto sale cuando la historia lo nombra, y solo cuando no lo miras (como lo del reparto)
    this.puestoPorFases();
    for (const o of this.porAparecer) {
      const v = o.getWorldPosition(new THREE.Vector3()).sub(j.cabeza), d = v.length();
      if (d > 3 || v.dot(j.dirOjo) < d * 0.5) { o.visible = true; this.porAparecer.delete(o); }
    }
    // la pista de luz sobre lo que toca usar
    const obj = this.fase === 'espera' ? null : this.objetivo();
    this.pista.poner(obj || null);
    this.pista.actualizar(t, dt, j.cabeza);
    // el parte del fax
    this.partes();
    if (t - (this.tParte ?? -9) > 1) { this.tParte = t; this.intentarParte(); }
    // un minuto sin que cambie nada: Tomás repite lo último que pidió (dos veces por frase, como mucho)
    if (t - (this.tFirma ?? -9) > 0.5) {
      this.tFirma = t;
      const firma = [this.fase, this.hecho.size, this.tiza.umbrales().length, this.sal.sellados.size, this.envios, obj?.uuid, ...this.manos.manos.map(m => m.objeto?.uuid)].join('|');
      if (firma !== this.firma) { this.firma = firma; this.tProgreso = t; }
    }
    if (t - this.tProgreso > QUIETO && this.nQuieto < 2 && this.fase !== 'contacto' && this.repetir('un minuto sin avanzar')) this.nQuieto++;
  }

  pedirRepeticion(motivo) { return this.repetir(motivo); }
  repetir(motivo) {
    const em = this.emisora;
    const c = this.instruccion || (this.fase === 'contacto' ? 'T02' : null);
    if (!c || !FASES_REPITE.has(this.fase) || this.t - this.tRepite < REPITE_CADA) return false;
    if (em.ocupada() || !em.encendido || this.radio.carga <= 0 || this.esperaClic) return false;
    if (this.ultimaFalsa > this.ultimaVerdad && this.t - this.ultimaFalsa < 15) return false;
    this.tRepite = this.t; this.tProgreso = this.t;
    if (c === 'T02') this.hecho.add('T02');
    this.informe.log(`Tomás repite ${c} (${motivo})`);
    this.decir(c, { repite: true });
    return true;
  }

  // Lo que toca usar ahora (la pista de luz). null: nada en concreto.
  objetivo() {
    const o = this.j.objetos, h = k => this.hecho.has(k), rep = n => this.j.reparto(n);
    const enMano = this.manos.manos.map(m => m.objeto).filter(Boolean);
    const foto = enMano.find(x => x.userData.esFoto && !x.userData.dePilar);
    switch (this.fase) {
      case 'contacto': case 'indicativo': return o.walkie;
      case 'tiza': return h('T09') ? null : o.tiza;
      case 'apagon': return this.tFX1 && !h('FX1leido') ? o.fax : null;
      case 'rastro': {
        if (h('pila') && !h('pilaNueva')) return rep('pilas');
        if (this.fax.pendiente) return rep('rollo del fax');
        if (!h('FX1leido') && !h('FX1')) return o.fax;
        if (!h('camara')) return o.camara;
        if (!h('T18')) {
          // la foto de Pilar: cogerla, la sal de la mesa, la cubeta
          const p = this.pilar, c = this.cubeta;
          if (p && !h('pilarCogida')) return p;
          if (c.foto === p || c.salinidad >= 0.3 || c.nivel < 0.01 || enMano.includes(o.sal)) return o.cubeta;
          return o.sal;
        }
        if (foto) { const e = foto.userData.estado; return e.sal < 0.3 ? o.cubeta : e.mojada < 0.3 ? o.fax : rep('cuerda'); }
        if (!this.envios && !enMano.includes(o.camara)) return o.camara;
        return null;
      }
      case 'caida': return h('T31') && !h('FX4leido') ? o.fax : null;
      case 'cierre':
        if (!this.cierreHecho) return h('T31') && !h('FX4leido') ? o.fax : o.sal;
        return this.fotoFinal ? o.fax : o.camara;
      case 'apagar': return o.walkie;
    }
    return null;
  }

  // F4: lo del reparto no sale antes de que la historia llegue a la fase que lo pide
  permitido(nombre) {
    const f = ORDEN[this.fase] ?? 0, h = k => this.hecho.has(k);
    if (f >= ORDEN.caida) return true;
    if (nombre === 'cámara' || nombre.startsWith('página')) return f >= ORDEN.rastro;
    if (nombre === 'cargador') return h('camara');
    if (nombre === 'cubeta' || nombre === 'saco de sal') return h('camara') || h('T24');
    if (nombre === 'cuerda') return h('R05') || h('T18');
    if (nombre === 'pilas') return h('pila');
    if (nombre === 'rollo del fax') return h('T50') || this.envios >= 2 || this.fax.papel <= 0;
    return true; // el fax: ya lo nombró en la tiza (T11)
  }

  // El puesto se completa según avanza la noche: el parte de la tiza, el cuaderno de Pilar (T16), la tarjeta con
  // el número (T19 o N01) y la sal (R01, al coger la cámara)
  puestoPorFases() {
    const o = this.j.objetos, f = ORDEN[this.fase] ?? 0, h = k => this.hecho.has(k);
    if (f >= ORDEN.tiza && this.j.walkieColocado) this.una('ver:parte', () => {
      const g = this.j.ponerParte?.({ texto: PARTES.tiza, cabecera: this.cabeceraParte() });
      if (g) { g.visible = false; this.porAparecer.add(g); this.informe.log('Parte de Tomás en la mesa: la tiza'); }
    });
    const ver = (clave, obj, cond) => { if (cond && obj) this.una('ver:' + clave, () => { if (!obj.visible) this.porAparecer.add(obj); }); };
    ver('cuaderno', o.cuaderno, f >= ORDEN.rastro);
    ver('qsl', o.qsl, h('T18') || h('N01') || f >= ORDEN.caida);
    ver('sal', o.sal, h('camara') || h('T24') || f >= ORDEN.caida);
  }

  partes() {
    const h = k => this.hecho.has(k), f = this.fase;
    const vale = {
      camara: f === 'rastro' && (h('FX1leido') || h('FX1')) && !h('camara'),
      cubeta: f === 'rastro' && h('camara') && !h('T18'),
      fotos: f === 'rastro' && h('T18') && !(h('pila') && !h('pilaNueva')),
      pila: f === 'rastro' && h('pila') && !h('pilaNueva'),
      ultimo: f === 'cierre' && this.cierreHecho && !this.fotoFinal,
      apagar: f === 'apagar',
    };
    for (const k in vale) if (vale[k]) this.una('parte:' + k, () => { this.parteDebido = { clave: k, texto: PARTES[k] }; });
    if (this.parteDebido && !vale[this.parteDebido.clave]) this.parteDebido = null; // el que ya no toca no se imprime
  }
  intentarParte() {
    const p = this.parteDebido, fax = this.fax;
    if (!p || !fax.grupo.parent || fax.papel <= 0 || fax.pendiente || fax.ocupado || this.t - this.tRecibe < 12) return;
    // una hoja de Tomás sin arrancar se lee antes: el parte espera (hasta 2 min; luego sale encima)
    const colgadas = fax.hojas.filter(h => h.malla.parent === h.pivote && !this.textosParte.has(h.texto));
    if (colgadas.some(h => h.k < 1) || (colgadas.length && this.t - this.tRecibe < 120)) return;
    for (const h of colgadas) { h.pivote.position.y -= 0.003; h.pivote.position.z += 0.004; } // la vieja, empujada hacia la bandeja
    this.retirarPartes();
    fax.papel++; // el parte no gasta el rollo de la historia (FX1 y tres respuestas, luego T50)
    this.textosParte.add(p.texto);
    fax.recibir({ texto: p.texto, cabecera: this.cabeceraParte(), parte: true });
    this.parteDebido = null;
    this.informe.log(`Parte en el fax: ${p.clave}`);
  }
  // el parte que nadie ha arrancado se quita cuando llega otro (o una hoja de Tomás)
  retirarPartes() {
    const fax = this.fax;
    for (const h of [...fax.hojas]) {
      if (!this.textosParte.has(h.texto) || h.malla.parent !== h.pivote) continue;
      h.ruido?.parar?.(); this.manos.quitar(h.malla); h.pivote.removeFromParent();
      fax.hojas.splice(fax.hojas.indexOf(h), 1);
    }
  }
  cabeceraParte() { const d = new Date(); return `PARTE · ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }

  texto() { return `Historia: ${this.fase} · min ${this.min().toFixed(1)} · falsas ${this.falsas}/3${this.orden ? ` · cierre ${this.paso}/${this.orden.length}` : ''}`; }
}

// ---------- dibujos ----------
function tramar(x, W, H) {
  const img = x.getImageData(0, 0, W, H), d = img.data;
  const B = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
  for (let y = 0; y < H; y++) for (let i = 0; i < W; i++) {
    const k = (y * W + i) * 4, v = (d[k] * 0.3 + d[k + 1] * 0.59 + d[k + 2] * 0.11) / 255;
    const o = Math.pow(v, 0.6) * 1.25 > (B[y % 4][i % 4] + 0.5) / 16 ? 236 : 20;
    d[k] = d[k + 1] = d[k + 2] = o;
  }
  x.putImageData(img, 0, 0);
}
function dedosLargos(x, cx, cy) {
  x.strokeStyle = '#000'; x.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    x.lineWidth = 6 - i * 0.6;
    x.beginPath(); x.moveTo(cx + 30, cy - 40 + i * 4); x.quadraticCurveTo(cx + 8 - i * 6, cy - 30 + i * 6, cx - 6 - i * 9, cy + 6 + i * 8); x.stroke();
  }
}
function manoMujer(x, cx, cy) {
  x.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    x.strokeStyle = '#d6b49a'; x.lineWidth = 6;
    x.beginPath(); x.moveTo(cx - 10, cy + i * 9); x.quadraticCurveTo(cx + 4, cy - 3 + i * 9, cx + 10, cy + 4 + i * 9); x.stroke();
    x.strokeStyle = '#c9a189'; x.lineWidth = 1.5;
    x.beginPath(); x.moveTo(cx + 8, cy + 2 + i * 9); x.lineTo(cx + 10, cy + 4 + i * 9); x.stroke();
  }
  x.fillStyle = '#c9a33a'; x.fillRect(cx - 4, cy + 25, 4, 6); // la alianza
}
function cocinaPilar(conMano) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#6f5a42'; x.fillRect(0, 0, 256, 256);
  // azulejos
  x.fillStyle = '#9c8c6c';
  for (let y = 120; y < 256; y += 18) for (let i = (y / 18) % 2 ? 0 : 9; i < 256; i += 18) x.fillRect(i, y, 16, 16);
  // la puerta, oscura, con su marco
  x.fillStyle = '#d8ccb0'; x.fillRect(150, 30, 70, 200);
  x.fillStyle = '#120e0a'; x.fillRect(158, 38, 54, 192);
  // una mesa con hule y un frutero
  x.fillStyle = '#7d3a2c'; x.fillRect(10, 170, 120, 40);
  x.fillStyle = '#c69a3c'; x.beginPath(); x.ellipse(60, 165, 22, 9, 0, 0, 7); x.fill();
  if (conMano) {
    x.strokeStyle = '#e4dccb'; x.lineCap = 'round';
    for (let i = 0; i < 4; i++) { x.lineWidth = 5; x.beginPath(); x.moveTo(214, 80 + i * 11); x.quadraticCurveTo(206, 76 + i * 11, 198 + (i === 1 ? -6 : 0), 84 + i * 11); x.stroke(); }
    x.fillStyle = 'rgba(230,220,200,0.6)'; x.beginPath(); x.ellipse(196, 64, 3, 2, 0, 0, 7); x.fill(); // un ojo
  }
  // viñeta y tono de polaroid vieja
  const g = x.createRadialGradient(128, 128, 60, 128, 128, 190); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.65)');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  return c;
}
function dibujoCamara() {
  const c = document.createElement('canvas'); c.width = 300; c.height = 170;
  const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, 300, 170);
  x.strokeStyle = '#111'; x.lineWidth = 3;
  x.strokeRect(40, 40, 200, 110); x.strokeRect(60, 20, 80, 22);
  x.beginPath(); x.arc(140, 98, 36, 0, 7); x.stroke(); x.beginPath(); x.arc(140, 98, 20, 0, 7); x.stroke();
  x.strokeRect(200, 50, 26, 16);
  x.beginPath(); x.moveTo(40, 140); x.lineTo(240, 140); x.stroke();
  return c;
}
