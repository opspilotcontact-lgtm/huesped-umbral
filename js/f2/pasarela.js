// Pasarela: la imagen real de las cámaras de las gafas para las fotos (romper la cuarta pared).
// WebXR no deja leer el passthrough del framebuffer y la función 'camera-access' no existe en immersive-ar en el
// navegador de las Quest. Pero el navegador de las Quest (Quest 3/3S, Horizon OS reciente, Browser 40.1+) da las
// cámaras delanteras a la página como cámaras normales de getUserMedia, tras el permiso «cámaras de las gafas».
// Fuentes (6-dic-2026):
//   - https://www.meta.com/help/quest/1406582186767703/ (permiso «Headset cameras»: un sitio cada vez)
//   - https://forum.babylonjs.com/t/webxr-camera-passthrough-support/58274 (getUserMedia/enumerateDevices,
//     etiquetas «camera 1/2, facing back»; pedir el permiso DENTRO de la sesión la cierra para enseñar el aviso)
//   - https://communityforums.atmeta.com/discussions/Questions_Discussions/request-webxr-raw-camera-access-camera-access-feature-in-quest-browser/1367463
//     ('camera-access' rechazado en immersive-ar, v85; getUserMedia funciona como apaño)
// Por eso: el permiso se pide FUERA de la sesión, con un botón de la portada (gesto del usuario). Al entrar en la
// realidad mixta, si el permiso ya está concedido, el vídeo arranca solo (sin aviso que cierre la sesión) y se queda
// corriendo para que la exposición esté asentada en la primera foto. Si no hay permiso, nunca se pide dentro.
// Privacidad: los fotogramas solo se dibujan en un lienzo local y en la textura de la foto. Nada sale del aparato.
import * as THREE from 'three';

const LADO = 512;
const FOTO_FOV = 52;       // grados verticales de la cámara del juego (foto.js)
const VIEJO = 1500;        // ms: si el vídeo no da fotogramas nuevos en este rato, no se usa

export class Pasarela {
  constructor({ cabeza, informe } = {}) {
    this.cabeza = cabeza; this.informe = informe;
    this.stream = null; this.video = null; this.ultimo = 0; this.etiqueta = '';
    this.falso = null;     // pruebas: un lienzo o imagen que hace de vídeo (__f2.pasarela.falso = lienzo)
    // ajustes para afinar en las gafas: campo horizontal de la cámara real, giro extra (rad), espejo y desplazamiento (fracción)
    this.ajuste = { fovH: 82, giro: 0, espejo: false, dx: 0, dy: 0 };
    this.lienzo = document.createElement('canvas'); this.lienzo.width = this.lienzo.height = LADO;
    this.ctx = this.lienzo.getContext('2d');
  }

  get activa() { return !!this.falso || !!(this.stream && this.video && this.video.videoWidth); }

  // Botón en la portada: el aviso de permiso sale en el navegador normal, nunca en la sesión.
  async montarBoton(contenedor) {
    if (!contenedor || !navigator.mediaDevices?.getUserMedia) return;
    try { if (!(await navigator.xr?.isSessionSupported('immersive-ar'))) return; } catch (e) { return; }
    const p = document.createElement('p'); p.className = 'mut';
    const b = document.createElement('button'); b.textContent = 'Fotos con las cámaras de las gafas';
    const s = document.createElement('span');
    p.append(b, s); contenedor.after(p);
    const estado = txt => { s.textContent = ' ' + txt; };
    if ((await this.permiso()) === 'granted') { estado('permitidas: las fotos saldrán con tu casa de verdad.'); b.disabled = true; }
    else estado('Opcional. La imagen no sale de las gafas.');
    b.addEventListener('click', async () => {
      const ok = await this.arrancar();
      estado(ok ? 'permitidas: las fotos saldrán con tu casa de verdad.' : 'sin permiso: las fotos se reconstruyen como siempre.');
      b.disabled = ok;
    });
  }

  async permiso() {
    try { return (await navigator.permissions.query({ name: 'camera' })).state; } catch (e) { return 'desconocido'; }
  }

  // Al entrar en la sesión: solo arranca si ya hay permiso (pedirlo dentro cerraría la sesión).
  async alEntrar() {
    if (this.stream || !navigator.mediaDevices?.getUserMedia) return;
    if ((await this.permiso()) !== 'granted') { this.informe?.log('Cámaras de las gafas: sin permiso, fotos reconstruidas'); return; }
    await this.arrancar();
  }

  async arrancar() {
    if (this.stream) return true;
    try {
      const pedir = deviceId => navigator.mediaDevices.getUserMedia({ audio: false, video: deviceId
        ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 960 } }
        : { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } } });
      let stream = await pedir();
      // en las Quest hay una cámara «front» (la del avatar) y dos «back» (las del passthrough): queremos una trasera
      const label = stream.getVideoTracks()[0]?.label || '';
      if (!/back|environment|trasera/i.test(label)) {
        const devs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput' && /back|environment|trasera/i.test(d.label));
        if (devs.length) { stream.getTracks().forEach(t => t.stop()); stream = await pedir(devs[0].deviceId); }
      }
      this.stream = stream;
      this.etiqueta = stream.getVideoTracks()[0]?.label || '?';
      const v = this.video || document.createElement('video');
      v.muted = true; v.playsInline = true; v.autoplay = true;
      // oculto pero «en pantalla»: con display:none algunos navegadores dejan de decodificar
      Object.assign(v.style, { position: 'fixed', left: '0', top: '0', width: '2px', height: '2px', opacity: '0', pointerEvents: 'none' });
      if (!v.parentNode) document.body.appendChild(v);
      v.srcObject = stream; this.video = v;
      await v.play().catch(() => {});
      const marcar = () => { this.ultimo = performance.now(); if (this.stream) v.requestVideoFrameCallback?.(marcar); };
      if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(marcar); else this.ultimo = Infinity;
      stream.getVideoTracks()[0]?.addEventListener('ended', () => this.detener());
      this.informe?.log(`Cámaras de las gafas: ${this.etiqueta} · ${v.videoWidth}×${v.videoHeight}`);
      return true;
    } catch (e) {
      this.informe?.log('Cámaras de las gafas: no disponibles (' + (e.name || e.message) + '), fotos reconstruidas');
      this.detener();
      return false;
    }
  }

  detener() {
    this.stream?.getTracks().forEach(t => t.stop());
    this.stream = null;
    if (this.video) this.video.srcObject = null;
  }

  // El último fotograma recortado como la foto: cuadrado, centrado donde apunta el objetivo visto desde la cabeza,
  // con el giro del objetivo. Devuelve un lienzo de 512 o null (sin vídeo, vídeo parado o el objetivo apunta fuera).
  fotograma(origen) {
    let src = null, w = 0, h = 0;
    if (this.falso) { src = this.falso; w = src.width; h = src.height; }
    else if (this.stream && this.video && this.video.readyState >= 2 && this.video.videoWidth) {
      if (performance.now() - this.ultimo > VIEJO) return null;
      src = this.video; w = src.videoWidth; h = src.videoHeight;
    }
    if (!src || !w || !h || !this.cabeza || !origen) return null;
    // dirección y «derecha» del objetivo en el espacio de la cabeza (la cámara real va pegada a la cabeza)
    origen.updateMatrixWorld(); this.cabeza.updateMatrixWorld();
    const qo = origen.getWorldQuaternion(_q1), qc = this.cabeza.getWorldQuaternion(_q2).invert();
    const f = _v1.set(0, 0, -1).applyQuaternion(qo).applyQuaternion(qc);
    const der = _v2.set(1, 0, 0).applyQuaternion(qo).applyQuaternion(qc);
    if (f.z > -0.35) return null; // más de ~70° fuera de la vista: la cámara real no ve eso
    const a = this.ajuste;
    const tanH = Math.tan((a.fovH * Math.PI) / 360), tanV = tanH * h / w;
    const cx = w * 0.5 * (1 + (f.x / -f.z) / tanH) + a.dx * w;
    const cy = h * 0.5 * (1 - (f.y / -f.z) / tanV) + a.dy * h;
    const lado = (Math.tan((FOTO_FOV * Math.PI) / 360) / tanH) * w; // píxeles del vídeo que caben en la foto
    const giro = Math.atan2(der.y, der.x) + a.giro;
    const x = this.ctx;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.fillStyle = '#000'; x.fillRect(0, 0, LADO, LADO);
    x.translate(LADO / 2, LADO / 2);
    if (a.espejo) x.scale(-1, 1);
    x.rotate(giro);
    x.scale(LADO / lado, LADO / lado);
    x.drawImage(src, -cx, -cy);
    x.setTransform(1, 0, 0, 1, 0, 0);
    return this.lienzo;
  }
}

const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3();
