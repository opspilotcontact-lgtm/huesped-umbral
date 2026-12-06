// Panel de datos en la muñeca izquierda y registro de la prueba (se guarda para el informe).
import * as THREE from 'three';

export class Informe {
  constructor(clave = 'huesped-f0-informe', etiqueta = 'F0') { this.clave = clave; this.etiqueta = etiqueta; this.lineas = []; this.t0 = performance.now(); }
  log(txt) {
    const s = ((performance.now() - this.t0) / 1000).toFixed(1).padStart(6) + ' s  ' + txt;
    this.lineas.push(s); console.log(`[${this.etiqueta}]`, txt);
    try { localStorage.setItem(this.clave, this.lineas.join('\n')); } catch (e) { /* sin almacenamiento */ }
  }
}

export class Panel {
  constructor() {
    this.c = document.createElement('canvas'); this.c.width = 512; this.c.height = 300;
    this.g = this.c.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.c); this.tex.colorSpace = THREE.SRGBColorSpace;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.088), new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthTest: false }));
    this.mesh.renderOrder = 50;
    this.mesh.userData.noEnFoto = true;
  }
  pintar(lineas) {
    const g = this.g;
    g.clearRect(0, 0, 512, 300);
    g.fillStyle = 'rgba(10,10,10,0.82)'; g.fillRect(0, 0, 512, 300);
    g.fillStyle = '#e6e1d6'; g.font = '22px monospace';
    g.font = (lineas.length > 11 ? 18 : 22) + 'px monospace';
    const paso = lineas.length > 11 ? 20 : 25;
    lineas.slice(0, 14).forEach((l, i) => g.fillText(l, 14, 28 + i * paso));
    this.tex.needsUpdate = true;
  }
}
