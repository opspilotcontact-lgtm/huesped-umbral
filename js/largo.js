// El Largo, provisional (F1): rig hecho a mano hasta que llegue el modelo del hub en F3.
// Vive en los umbrales marcados con tiza. Dormido no se ve: solo sale en las fotos. Despierto, se asoma
// siempre en el mismo orden (dedos, ojos, cara, medio cuerpo) y lo tapa el marco real de tu puerta.
// Entre umbral y umbral se mueve por la casa y se le oye: pasos descalzos, roces, una puerta que cruje,
// todo filtrado por las paredes que haya entre él y tú.
import * as THREE from 'three';

const ETAPAS = ['nada', 'dedos', 'ojos', 'cara', 'medio cuerpo'];
// lo que se ve en cada etapa: [dedos, cara, cuerpo]
const OBJETIVO = [[0, 0, 0], [1, 0, 0], [1, 0.38, 0], [1, 1, 0], [1, 1, 1]];
const Y = new THREE.Vector3(0, 1, 0);

export class Largo {
  constructor(scene, sonido, informe) {
    this.scene = scene; this.sonido = sonido; this.informe = informe;
    this.umbrales = []; this.mapa = null;
    this.uPalidez = { value: 0 }; this.uOjos = { value: 0 };
    this.mat = materialPiel(this.uPalidez);
    this.matOjo = new THREE.MeshStandardMaterial({ color: 0x15140f, emissive: 0x9a907a, emissiveIntensity: 0, roughness: 0.3 });
    this.uOjos.mat = this.matOjo;
    this.matUna = new THREE.MeshStandardMaterial({ color: 0x3a3631, roughness: 0.55 });

    // marco del umbral en el que está: x a lo largo de la pared, y arriba, z hacia el jugador
    this.marco = new THREE.Group(); this.marco.matrixAutoUpdate = false;
    scene.add(this.marco);
    this.rig = crearRig(this.mat, this.matOjo, this.matUna);
    this.rig.raiz.visible = false;
    this.marco.add(this.rig.raiz);
    this.figura = crearFigura(this.mat, this.matOjo);
    this.figura.visible = false;
    this.figura.userData.soloEnFoto = true;
    this.marco.add(this.figura);

    this.estado = 'fuera';  // fuera | dormido | asomando | andando | siguiendo | escondido
    this.umbral = null; this.lado = 1; this.etapa = 0; this.tEtapa = 0;
    this.v = { dedos: 0, cara: 0, cuerpo: 0 };
    this.tMirado = 0; this.tNoMirado = 0; this.tEstado = 0;
    this.auto = false; this.tProximo = 20;
    this.ruta = null; this.iRuta = 0; this.tPaso = 0; this.pie = 0;
    this.ojosAbiertos = false;
    this.pos = new THREE.Vector3();
    this.asomos = 0;
    this.huella = []; // por dónde has ido (para seguirte)
  }

  ponerUmbrales(lista) {
    this.umbrales = lista.filter(u => u.tipo === 'puerta' || (u.tipo === 'ventana' && !u.espejo));
    if (this.umbral && !this.umbrales.includes(this.umbral)) this.irseDe();
  }

  // ---------- colocar en un umbral ----------
  colocar(u, ojo) {
    this.umbral = u;
    this.lado = -u.lado(ojo); // al otro lado de donde estás
    const z = u.n.clone().multiplyScalar(-this.lado).normalize();
    const x = new THREE.Vector3().crossVectors(Y, z).normalize();
    const base = u.tipo === 'puerta' ? new THREE.Vector3(u.c.x, 0, u.c.z) : new THREE.Vector3(u.c.x, 0, u.c.z);
    this.marco.matrix.makeBasis(x, Y, z).setPosition(base);
    this.marco.matrixWorldNeedsUpdate = true;
    this.pos.copy(base);
    this.lateral = Math.random() < 0.5 ? -1 : 1; // jamba izquierda o derecha
    this.posarFigura();
  }

  posarFigura() {
    const u = this.umbral; if (!u) return;
    const f = this.figura, alto = u.tipo === 'puerta' ? u.arriba : 2.1;
    f.position.set(0, 0, u.tipo === 'puerta' ? -0.45 : -0.6);
    const s = Math.min(1, (alto - 0.08) / 2.4);
    f.userData.cuerpo.scale.set(1, s, 1);
    f.userData.cabeza.position.y = Math.min(alto - 0.22, 1.98);
    f.userData.ojos.forEach(o => (o.visible = this.ojosAbiertos));
  }

  // ---------- acciones ----------
  dormir(u, ojo) {
    this.colocar(u, ojo);
    this.estado = 'dormido'; this.tEstado = 0;
    this.ojosAbiertos = Math.random() < 0.5;
    this.informe.log(`Duerme en ${u.tipo} #${u.id} (solo sale en las fotos)`);
    this.posarFigura();
    this.rig.raiz.visible = false;
    this.tProximo = 25 + Math.random() * 25;
  }

  asomarse(u, ojo, motivo) {
    this.colocar(u, ojo);
    this.estado = 'asomando'; this.tEstado = 0;
    this.etapa = 1; this.tEtapa = 0; this.tMirado = 0; this.tNoMirado = 0;
    this.rig.raiz.visible = true;
    this.figura.visible = false;
    this.asomos++;
    const hw = u.ancho / 2;
    this.rig.ajustar(u.tipo, hw, u.tipo === 'puerta' ? u.arriba : u.abajo, u.alto, this.lateral);
    this.sonido?.sonar('unas', this.marco.localToWorld(this.rig.puntoMano()), { vol: 0.7, alcance: 1.5 });
    this.informe.log(`Asomo #${this.asomos} en ${u.tipo} #${u.id} (${motivo}), lado ${this.lateral > 0 ? 'derecho' : 'izquierdo'}`);
  }

  retirarse(rapido, motivo) {
    if (this.estado !== 'asomando') return;
    this.estado = 'retirandose'; this.tEstado = 0; this.rapido = rapido;
    this.etapa = 0;
    this.informe.log(`Se retira (${motivo}) tras ${this.tEstadoAsomo?.toFixed(1) ?? '?'} s asomado`);
    if (!rapido) this.sonido?.sonar('roce', this.marco.localToWorld(new THREE.Vector3(this.lateral * 0.7, 1.2, -0.3)), { vol: 0.5 });
  }

  irseDe() {
    this.rig.raiz.visible = false; this.figura.visible = false;
    this.estado = 'fuera'; this.umbral = null; this.tEstado = 0;
  }

  // Andar de donde esté hasta un umbral (o por una ruta dada), con pasos que se oyen.
  andar(ruta, destino, ojo, motivo) {
    this.rig.raiz.visible = false; this.figura.visible = false;
    this.ruta = ruta; this.iRuta = 0; this.tPaso = 0; this.avance = 0; this.destino = destino; this.ojoAlLlegar = ojo;
    this.estado = 'andando'; this.tEstado = 0;
    this.puertasOidas = new Set();
    this.informe.log(`Anda ${(longitud(ruta)).toFixed(1)} m (${motivo})`);
  }

  // Te sigue a unos pasos por detrás: solo pisa cuando tú pisas.
  seguir(segundos = 25) {
    this.irseDe();
    this.estado = 'siguiendo'; this.tEstado = 0; this.durSeguir = segundos;
    this.recorrido = 0; this.ultimoPaso = 0; this.quieto = 0;
    this.informe.log('Pasos que te siguen');
  }

  flash(pos) {
    if (this.estado === 'asomando') {
      this.retirarse(true, 'flash');
      this.estado = 'escondido'; this.tEstado = 0; this.durEscondido = 20;
    }
  }

  // Oye un ruido (el chillido del fax, la carraca de la dinamo, un chapoteo): va al umbral más cercano a ese ruido.
  // Los umbrales sellados con sal no los cruza ni se asoma por ellos.
  oir(pos, fuerza, que, ojo) {
    if (!this.auto || !this.mapa?.listo || !this.umbrales.length) return;
    if (this.estado === 'asomando' || this.estado === 'andando' || this.estado === 'siguiendo') return;
    if (Math.random() > fuerza) return;
    const libres = this.umbrales.filter(u => !this.sellados?.has(u) && u.tipo !== 'cruz');
    if (!libres.length) { this.informe.log(`El Largo oye ${que}, pero todos los umbrales están sellados`); return; }
    let u = libres[0], dm = Infinity;
    for (const v of libres) { const d = v.c.distanceTo(pos); if (d < dm) { dm = d; u = v; } }
    if (u === this.umbral && this.estado === 'dormido') { this.asomarse(u, ojo, `oye ${que}`); return; }
    const desde = this.umbral ? this.umbral.pie() : this.pos.clone();
    const meta = u.pie().addScaledVector(u.n, -u.lado(ojo) * 0.45);
    const ruta = this.mapa.ruta(desde, meta);
    if (!ruta?.length) return;
    this.andar(ruta, u, ojo, `oye ${que} y va a ${u.tipo} #${u.id}`);
  }

  forzarAsomo(ojo, dir) {
    const u = this.umbralMasVisible(ojo, dir);
    if (!u) { this.informe.log('Asomo pedido, pero no hay puertas ni ventanas marcadas'); return; }
    this.asomarse(u, ojo, 'pedido');
  }

  forzarPasos(ojo) {
    const r = this.rutaAlOtroLado(ojo);
    if (!r) { this.informe.log('Pasos pedidos, pero el mapa aún no tiene paredes'); return; }
    this.andar(r.ruta, null, ojo, r.motivo);
  }

  // ---------- percepción ----------
  umbralMasVisible(ojo, dir) {
    let mejor = null, best = -Infinity;
    const d = new THREE.Vector3();
    for (const u of this.umbrales) {
      d.subVectors(u.c, ojo); const dist = d.length(); d.normalize();
      const s = d.dot(dir) * 2 - dist * 0.15 + (u.tipo === 'puerta' ? 0.2 : 0);
      if (dist < 9 && s > best) { best = s; mejor = u; }
    }
    return mejor;
  }

  // Ruta por la habitación de al lado, pegada a la pared que compartís; si solo hay una, por detrás de la pared más cercana.
  rutaAlOtroLado(ojo) {
    const m = this.mapa;
    if (!m?.listo) return null;
    const mia = m.salaEn(ojo);
    const p = new THREE.Vector3();
    const otras = m.salas.filter(s => s !== mia);
    if (otras.length) {
      // las celdas de otra sala más cercanas a ti
      const cand = [];
      // solo donde hay pared de por medio: lo que se ve por una puerta abierta no vale
      for (const s of otras) for (const c of s.celdas) { m.centroK(c, p); const d = Math.hypot(p.x - ojo.x, p.z - ojo.z); if (d < 4.5 && m.paredesEntre(ojo, p) >= 1) cand.push({ p: p.clone(), d, s }); }
      if (cand.length > 8) {
        cand.sort((a, b) => a.d - b.d);
        const sala = cand[0].s, cerca = cand.filter(c => c.s === sala).slice(0, 220);
        // los dos puntos más separados entre los cercanos: un paseo a lo largo de la pared
        let a = cerca[0], b = cerca[0], dm = 0;
        for (const c of cerca) { const dd = c.p.distanceTo(cerca[0].p); if (dd > dm) { dm = dd; b = c; } }
        dm = 0; for (const c of cerca) { const dd = c.p.distanceTo(b.p); if (dd > dm) { dm = dd; a = c; } }
        if (a.p.distanceTo(b.p) > 1) {
          // en línea, a lo largo de la pared, y solo los tramos que quedan tapados
          const n = Math.ceil(a.p.distanceTo(b.p) / 0.3), ruta = [];
          for (let i = 0; i <= n; i++) { const q = a.p.clone().lerp(b.p, i / n); if (m.paredesEntre(ojo, q) >= 1) ruta.push(q); }
          if (ruta.length >= 3) return { ruta, motivo: `pasos en la sala de al lado (${sala.rol})` };
        }
      }
    }
    // una sola habitación: por detrás de tu pared
    const w = m.paredCercana(ojo);
    if (!w) return null;
    const detras = w.punto.clone().addScaledVector(w.n, -0.9);
    const a = w.pared.a.clone().sub(w.pared.b).normalize();
    const ruta = [];
    for (let k = -1.6; k <= 1.6; k += 0.4) ruta.push(detras.clone().addScaledVector(a, k));
    return { ruta, motivo: 'pasos detrás de tu pared' };
  }

  // ---------- fotograma ----------
  // j: { ojo, dir, luzPos, luzDir, cosLuz, carga, t }
  actualizar(dt, j) {
    this.tEstado += dt;
    this.apuntarHuella(j.ojo);
    this.figura.userData.soloEnFoto = this.estado === 'dormido';
    const luzCerca = this.iluminado(j, this.marco.localToWorld(this.rig.puntoCabeza()), 1.2);
    this.uPalidez.value += ((luzCerca && this.estado === 'asomando' ? 1 : 0) - this.uPalidez.value) * Math.min(1, dt * 3);
    this.matOjo.emissiveIntensity = this.estado === 'asomando' ? 0.18 * Math.min(1, this.v.cara * 2) : 0;

    switch (this.estado) {
      case 'asomando': this.actualizarAsomo(dt, j); break;
      case 'retirandose': {
        if (this.v.dedos + this.v.cara + this.v.cuerpo < 0.02) {
          this.rig.raiz.visible = false;
          this.estado = 'fuera'; this.umbral = null; this.tEstado = 0;
          this.tProximo = 12 + Math.random() * 10;
        }
        break;
      }
      case 'escondido': if (this.tEstado > this.durEscondido) { this.irseDe(); this.tProximo = 8; } break;
      case 'andando': this.actualizarAndar(dt, j); break;
      case 'siguiendo': this.actualizarSeguir(dt, j); break;
      case 'dormido': case 'fuera': if (this.auto) this.pensar(j); break;
    }

    // las etapas se alcanzan despacio; al retirarse, deprisa si le da la luz
    const obj = OBJETIVO[this.estado === 'asomando' ? this.etapa : 0];
    const vel = this.estado === 'asomando' ? 0.35 : this.rapido ? 3 : 0.5;
    const k = Math.min(1, dt * vel * 2.2);
    this.v.dedos += (obj[0] - this.v.dedos) * (this.estado === 'asomando' ? Math.min(1, dt * 0.9) : k);
    this.v.cara += (obj[1] - this.v.cara) * k;
    this.v.cuerpo += (obj[2] - this.v.cuerpo) * k * 0.7;
    if (this.rig.raiz.visible) this.rig.posar(this.v, j.t, this.tMirado);
  }

  actualizarAsomo(dt, j) {
    this.tEstadoAsomo = this.tEstado;
    const punto = this.marco.localToWorld(this.v.cara > 0.2 ? this.rig.puntoCabeza() : this.rig.puntoMano());
    const hacia = punto.clone().sub(j.ojo); const dist = hacia.length(); hacia.normalize();
    const mirado = hacia.dot(j.dir) > Math.cos(THREE.MathUtils.degToRad(20)) && dist < 9;
    if (mirado) { this.tMirado += dt; this.tNoMirado = 0; } else { this.tNoMirado += dt; if (this.tNoMirado > 1) this.tMirado = 0; }
    this.tEtapa += dt;

    // la linterna le hace retroceder si le da de lleno un momento (no por rozarle con el borde del haz)
    this.tLuz = this.iluminado(j, punto, 4.5) ? (this.tLuz || 0) + dt : 0;
    if (this.tLuz > 0.5) { this.retirarse(true, 'linterna'); return; }
    if (mirado) {
      // menos de 2 s: se queda quieto. Entre 2 y 6: retrocede despacio, sin desaparecer.
      if (this.tMirado > 2 && this.tMirado < 6 && this.tEtapa > 1.4 && this.etapa > 1) { this.etapa--; this.tEtapa = 0; }
      if (this.tMirado >= 6 && this.etapa === 1 && this.tEtapa > 3) { this.retirarse(false, 'le has aguantado la mirada'); }
    } else if (this.tEtapa > 3.2 + Math.random() * 2 && this.etapa < 4) {
      this.etapa++; this.tEtapa = 0;
      const p = this.marco.localToWorld(this.rig.puntoCabeza());
      if (this.etapa === 2) this.sonido?.sonar('respira', p, { vol: 0.55, alcance: 1 });
      if (this.etapa === 4) this.sonido?.sonar('roce', p, { vol: 0.6 });
      this.informe.log(`Asomo: ${ETAPAS[this.etapa]}`);
    }
    if (this.etapa === 4 && this.tEtapa > 9) this.retirarse(false, 'se cansa');
  }

  iluminado(j, p, maxDist) {
    if (!j.luzPos || j.carga < 0.2) return false;
    const d = p.clone().sub(j.luzPos), dist = d.length();
    return dist < maxDist && d.normalize().dot(j.luzDir) > j.cosLuz;
  }

  actualizarAndar(dt, j) {
    const r = this.ruta;
    if (!r || this.iRuta >= r.length - 1) {
      this.ruta = null;
      if (this.destino) {
        const u = this.destino;
        const mismaSala = this.mapa?.salaEn(j.ojo) && u.salas?.includes(this.mapa.salaEn(j.ojo));
        if (this.auto && mismaSala && Math.random() < 0.6) this.asomarse(u, j.ojo, 'llega a tu puerta');
        else this.dormir(u, j.ojo);
      } else this.irseDe();
      return;
    }
    // avanza a 0,7 m/s
    this.avance = (this.avance || 0) + dt * 0.7;
    // cada tramo con su largo (antes se usaba el del primero y en tramos cortos iba a saltos)
    while (this.iRuta < r.length - 1) { const tramo = r[this.iRuta].distanceTo(r[this.iRuta + 1]); if (this.avance <= tramo) break; this.avance -= tramo; this.iRuta++; }
    const a2 = r[Math.min(this.iRuta, r.length - 1)], b2 = r[Math.min(this.iRuta + 1, r.length - 1)];
    this.pos.copy(a2).lerp(b2, Math.min(1, this.avance / Math.max(1e-3, a2.distanceTo(b2))));
    this.tPaso += dt;
    if (this.tPaso > 0.62 + Math.random() * 0.08) {
      this.tPaso = 0; this.pie = 1 - this.pie;
      const dirp = b2.clone().sub(a2).normalize(), lado = new THREE.Vector3(-dirp.z, 0, dirp.x).multiplyScalar(this.pie ? 0.09 : -0.09);
      this.sonido?.sonar('paso', this.pos.clone().add(lado).setY(0.05), { vol: 0.9, alcance: 1.3 });
      // roce con la pared si va pegado a ella
      const w = this.mapa?.paredCercana(this.pos);
      if (w && w.dist < 0.55 && Math.random() < 0.08) this.sonido?.sonar('roce', w.punto.clone().setY(1.3), { vol: 0.45 });
    }
    // una puerta que cruje al pasar por ella
    for (const u of this.umbrales) {
      if (u.tipo !== 'puerta' || this.puertasOidas.has(u)) continue;
      if (Math.hypot(this.pos.x - u.c.x, this.pos.z - u.c.z) < 0.5) {
        this.puertasOidas.add(u);
        if (Math.random() < 0.7) this.sonido?.sonar('puerta', u.c.clone().addScaledVector(u.x, u.ancho / 2), { vol: 0.8, alcance: 1.6 });
      }
    }
  }

  apuntarHuella(ojo) {
    const ult = this.huella.at(-1), d = ult ? Math.hypot(ult.x - ojo.x, ult.z - ojo.z) : 1;
    if (d > 0.8) this.huella.length = 0; // un salto (se reajustó el suelo): la huella vieja no vale
    if (d > 0.1) { this.huella.push(new THREE.Vector3(ojo.x, 0, ojo.z)); if (this.huella.length > 80) this.huella.shift(); }
  }
  // el punto por el que pasaste hace «metros» de camino
  atras(metros) {
    let acum = 0;
    for (let i = this.huella.length - 1; i > 0; i--) {
      acum += this.huella[i].distanceTo(this.huella[i - 1]);
      if (acum >= metros) return this.huella[i - 1];
    }
    return null;
  }

  // Pisa a unos 2 m detrás de ti, con un pequeño retraso, y para cuando paras.
  actualizarSeguir(dt, j) {
    const v = this.vAnterior ? Math.hypot(j.ojo.x - this.vAnterior.x, j.ojo.z - this.vAnterior.z) / Math.max(dt, 1e-3) : 0;
    this.vAnterior = j.ojo.clone();
    if (v > 0.25) { this.recorrido += v * dt; this.quieto = 0; } else this.quieto += dt;
    if (this.recorrido - this.ultimoPaso > 0.62 && this.quieto < 0.3) {
      this.ultimoPaso = this.recorrido;
      const atras = this.atras(1.9);
      if (atras) setTimeout(() => this.sonido?.sonar('paso', atras.clone().setY(0.05), { vol: 0.85, alcance: 1.2 }), 230);
    }
    if (this.tEstado > this.durSeguir) { this.irseDe(); this.informe.log('Dejan de seguirte'); }
  }

  // IA provisional: duerme en un umbral un rato y luego se va a otro. Al principio nunca entra en tu sala.
  pensar(j) {
    if (this.tEstado < this.tProximo || !this.umbrales.length || !this.mapa?.listo) return;
    const mia = this.mapa.salaEn(j.ojo);
    const candidatos = this.umbrales.filter(u => u !== this.umbral && !this.sellados?.has(u));
    if (!candidatos.length) { this.tEstado = 0; return; }
    // prefiere las puertas de tu sala: lo que da miedo es tenerlo al otro lado
    const tuyos = candidatos.filter(u => mia && u.salas?.includes(mia) && u.tipo === 'puerta');
    const lista = tuyos.length && Math.random() < 0.55 ? tuyos : candidatos;
    const u = lista[Math.floor(Math.random() * lista.length)];
    const desde = this.umbral ? this.umbral.pie() : this.pos.clone();
    // llega por el lado contrario al tuyo
    const meta = u.pie().addScaledVector(u.n, -u.lado(j.ojo) * 0.45);
    this.andar(this.mapa.ruta(desde, meta), u, j.ojo, `se mueve a ${u.tipo} #${u.id}`);
  }

  // La película lo ve: en la foto aparece de pie al otro lado del umbral, pálido por el flash.
  antesFoto(desde) {
    this.palidezPrevia = this.uPalidez.value;
    this.uPalidez.value = 1;
    if (this.estado === 'dormido' && this.umbral) { this.colocar(this.umbral, desde); this.marco.updateMatrixWorld(true); }
    if (this.estado === 'dormido') this.informe.log(`Foto con el Largo dormido en ${this.umbral.tipo} #${this.umbral.id} (${this.ojosAbiertos ? 'ojos abiertos' : 'ojos cerrados'})`);
  }
  despuesFoto() { this.uPalidez.value = this.palidezPrevia ?? 0; }

  texto() {
    const u = this.umbral ? `${this.umbral.tipo} #${this.umbral.id}` : '-';
    const e = this.estado === 'asomando' ? ` · ${ETAPAS[this.etapa]}` : '';
    return `Largo: ${this.estado}${e} · ${u}${this.estado === 'dormido' ? (this.ojosAbiertos ? ' · ojos abiertos' : ' · ojos cerrados') : ''}`;
  }
}

function longitud(r) { let l = 0; for (let i = 1; i < r.length; i++) l += r[i].distanceTo(r[i - 1]); return l; }

// ---------- materiales ----------
// Negro mate que se traga la luz; un filo frío en el contorno; pálido y arrugado si la linterna está a menos de un metro.
function materialPiel(uPalidez) {
  const m = new THREE.MeshStandardMaterial({ color: 0x0c0b0a, roughness: 0.94, metalness: 0 });
  m.onBeforeCompile = sh => {
    sh.uniforms.uPalidez = uPalidez;
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', 'uniform float uPalidez;\nfloat hashP(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }\nvoid main() {')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float arruga = 0.75 + 0.25 * sin(vViewPosition.y * 160.0 + sin(vViewPosition.x * 90.0) * 2.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.33, 0.30, 0.27) * arruga, uPalidez); // pálido, no blanco: piel gris de sótano`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float fres = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 3.0);
        totalEmissiveRadiance += vec3(0.30, 0.38, 0.52) * fres * 0.05;`);
  };
  return m;
}

// ---------- el rig de asomarse ----------
const GEO_SEG = new THREE.CylinderGeometry(0.75, 1, 1, 8, 1);
const GEO_BOLA = new THREE.SphereGeometry(1, 16, 12);

function segmento(mat) { const m = new THREE.Mesh(GEO_SEG, mat); m.castShadow = true; return m; }
function bola(mat) { const m = new THREE.Mesh(GEO_BOLA, mat); m.castShadow = true; return m; }
function ponerSegmento(m, a, b, r) {
  const d = new THREE.Vector3().subVectors(b, a), L = d.length();
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(Y, d.normalize());
  m.scale.set(r, L, r);
}

function crearRig(mat, matOjo, matUna) {
  const raiz = new THREE.Group();
  // dedos: 4 dedos de 3 falanges largas, con uña
  const dedos = [];
  for (let i = 0; i < 4; i++) {
    const segs = [segmento(mat), segmento(mat), segmento(mat)];
    const nudos = [bola(mat), bola(mat), bola(mat)];
    const una = new THREE.Mesh(GEO_BOLA, matUna);
    raiz.add(...segs, ...nudos, una);
    dedos.push({ segs, nudos, una });
  }
  const palma = bola(mat), antebrazo = segmento(mat), brazo = segmento(mat), codo = bola(mat), hombro = bola(mat);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(1, 1, 6, 12), mat); torso.castShadow = true;
  const cuello = segmento(mat);
  // cabeza: alargada, mandíbula caída, cuencas hundidas y dos ojos que apenas brillan
  const cabeza = new THREE.Group();
  const craneo = bola(mat); craneo.scale.set(0.105, 0.185, 0.13);
  const pomulos = bola(mat); pomulos.scale.set(0.118, 0.06, 0.1); pomulos.position.set(0, -0.02, 0.02);
  cabeza.add(pomulos);
  const mandibula = bola(mat); mandibula.scale.set(0.07, 0.13, 0.085); mandibula.position.set(0, -0.16, 0.035); // la boca, abierta de más
  const ojos = [-1, 1].map(s => {
    const cuenca = new THREE.Mesh(GEO_BOLA, new THREE.MeshStandardMaterial({ color: 0x030303, roughness: 1 }));
    cuenca.scale.set(0.03, 0.022, 0.02); cuenca.position.set(s * 0.045, 0.025, 0.125);
    const ojo = new THREE.Mesh(GEO_BOLA, matOjo); ojo.scale.setScalar(0.0085); ojo.position.set(s * 0.045, 0.024, 0.134);
    cabeza.add(cuenca, ojo);
    return ojo;
  });
  cabeza.add(craneo, mandibula);
  raiz.add(palma, antebrazo, brazo, codo, hombro, torso, cuello, cabeza);

  let tipo = 'puerta', hw = 0.45, arriba = 2.03, alto = 2.03, s = 1;
  const P = (x, y, z) => new THREE.Vector3(x, y, z);
  const rig = {
    raiz,
    ajustar(t, mediaAncho, ref, altoHueco, lateral) { tipo = t; hw = mediaAncho; arriba = ref; alto = altoHueco; s = lateral; },
    yMano() { return tipo === 'puerta' ? Math.min(arriba - 0.42, 1.62) : arriba + Math.min(0.35, alto * 0.4); },
    yCabeza() { return tipo === 'puerta' ? Math.min(arriba - 0.17, 2.22) : arriba + 0.15; },
    puntoMano() { return P(s * (hw - 0.02), this.yMano(), 0); },
    puntoCabeza() { return cabezaPos.clone(); },
    // v: { dedos, cara, cuerpo } entre 0 y 1
    posar(v, t, tMirado) {
      const yM = this.yMano(), e = v.dedos;
      // los dedos salen de detrás de la jamba y se doblan sobre tu lado de la pared
      dedos.forEach((d, i) => {
        const y = yM + (i - 1.5) * 0.031 + Math.sin(t * 1.3 + i) * 0.002 * e;
        const largo = [1, 1.08, 1.04, 0.86][i];
        const tamborileo = tMirado > 0 ? 0 : Math.max(0, Math.sin(t * 2.2 - i * 0.7)) * 0.012 * e;
        const quieto = [P(s * (hw + 0.16), y, -0.22), P(s * (hw + 0.13), y, -0.14), P(s * (hw + 0.1), y, -0.1), P(s * (hw + 0.08), y, -0.09)];
        const agarre = [
          P(s * (hw - 0.035), y - 0.01, -0.13),
          P(s * (hw - 0.012), y, -0.012),
          P(s * (hw + 0.016), y, 0.016),
          P(s * (hw + 0.016 + 0.085 * largo), y - 0.004 * i, 0.012 + tamborileo),
        ];
        const pts = quieto.map((q, k) => q.lerp(agarre[k], THREE.MathUtils.smoothstep(e, k * 0.12, 0.6 + k * 0.13)));
        for (let k = 0; k < 3; k++) { ponerSegmento(d.segs[k], pts[k], pts[k + 1], 0.0085 - k * 0.0012); d.nudos[k].position.copy(pts[k + 1]); d.nudos[k].scale.setScalar(0.0092 - k * 0.0012); }
        d.una.position.copy(pts[3]).add(P(s * 0.004, 0, 0.003)); d.una.scale.set(0.007, 0.005, 0.002);
      });
      const base = P(s * (hw - 0.04 + (1 - e) * 0.2), yM, -0.17 - (1 - e) * 0.08);
      palma.position.copy(base); palma.scale.set(0.045, 0.06, 0.035);
      // cabeza: primero solo el borde (un ojo), luego la cara entera ladeada
      const c = v.cara, yC = this.yCabeza();
      if (tipo === 'puerta') cabezaPos.set(s * (hw + 0.2 - 0.36 * c), yC - 0.02 * Math.sin(t * 0.8), -0.12 - 0.08 * (1 - c));
      else cabezaPos.set(s * hw * 0.25, arriba - 0.32 + 0.5 * c, -0.28); // en una ventana sube desde debajo del alféizar
      cabeza.position.copy(cabezaPos);
      cabeza.rotation.set(0.12, -s * 0.38 * (1 - c * 0.4), -s * (0.18 + 0.32 * c) + Math.sin(t * 0.6) * 0.03);
      cabeza.visible = c > 0.01;
      // medio cuerpo: el hombro entra en el hueco y el torso se inclina
      const cu = v.cuerpo;
      const hombroP = P(s * (hw + 0.32 - 0.34 * cu), yC - 0.36, -0.3 + 0.1 * cu);
      hombro.position.copy(hombroP); hombro.scale.setScalar(0.1);
      const cadera = P(s * (hw + 0.45), Math.max(0.9, yC - 1.1), -0.42);
      torso.position.copy(hombroP).lerp(cadera, 0.5);
      torso.quaternion.setFromUnitVectors(Y, hombroP.clone().sub(cadera).normalize());
      torso.scale.set(0.12, hombroP.distanceTo(cadera) / 3, 0.09); // la cápsula de base mide 3 (1 + 2 radios)
      ponerSegmento(cuello, hombroP.clone().add(P(-s * 0.06, 0.06, 0.02)), cabezaPos.clone().add(P(0, -0.15, -0.04)), 0.045);
      const codoP = hombroP.clone().lerp(base, 0.5).add(P(s * 0.14, -0.2, -0.12));
      codo.position.copy(codoP); codo.scale.setScalar(0.042);
      ponerSegmento(brazo, hombroP, codoP, 0.045);
      ponerSegmento(antebrazo, codoP, base, 0.035);
      ojos.forEach(o => (o.visible = c > 0.2));
    },
  };
  const cabezaPos = new THREE.Vector3(0, 1.8, -0.3);
  return rig;
}

// ---------- de pie, dormido en el umbral: solo lo ve la película ----------
function crearFigura(mat, matOjo) {
  const g = new THREE.Group(), cuerpo = new THREE.Group();
  const add = (m) => { m.castShadow = true; cuerpo.add(m); return m; };
  const s = (a, b, r) => { const m = segmento(mat); ponerSegmento(m, a, b, r); return add(m); };
  const P = (x, y, z) => new THREE.Vector3(x, y, z);
  // piernas largas, torso estrecho encorvado, brazos que llegan a las rodillas
  s(P(-0.1, 0, 0.02), P(-0.11, 0.55, 0), 0.05); s(P(-0.11, 0.55, 0), P(-0.1, 1.12, 0.02), 0.065);
  s(P(0.1, 0, 0.02), P(0.11, 0.55, 0), 0.05); s(P(0.11, 0.55, 0), P(0.1, 1.12, 0.02), 0.065);
  const torso = add(new THREE.Mesh(new THREE.CapsuleGeometry(1, 1, 6, 12), mat));
  torso.scale.set(0.12, 0.3, 0.09); torso.position.set(0, 1.5, 0.1); torso.rotation.x = 0.6; // encorvado
  s(P(-0.17, 1.8, 0.28), P(-0.24, 1.2, 0.3), 0.032); s(P(-0.24, 1.2, 0.3), P(-0.2, 0.48, 0.34), 0.024);
  s(P(0.17, 1.8, 0.28), P(0.24, 1.2, 0.3), 0.032); s(P(0.24, 1.2, 0.3), P(0.2, 0.48, 0.34), 0.024);
  const cabeza = new THREE.Group();
  const craneo = bola(mat); craneo.scale.set(0.105, 0.185, 0.13);
  const mand = bola(mat); mand.scale.set(0.07, 0.13, 0.085); mand.position.set(0, -0.16, 0.035);
  const ojos = [-1, 1].map(x => { const o = new THREE.Mesh(GEO_BOLA, new THREE.MeshStandardMaterial({ color: 0x6a6252, emissive: 0x9a907a, emissiveIntensity: 0.6 })); o.scale.setScalar(0.011); o.position.set(x * 0.042, 0.024, 0.128); cabeza.add(o); return o; });
  cabeza.add(craneo, mand);
  cabeza.rotation.x = 0.75; // la cabeza agachada bajo el dintel, mirando hacia ti
  cabeza.position.set(0, 1.98, 0.36);
  g.add(cuerpo, cabeza);
  g.userData = { cuerpo, cabeza, ojos };
  return g;
}
