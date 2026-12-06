// Página para grabar la voz de Tomás de un tirón (un audio de WhatsApp): el guion en orden de lectura, con las
// acotaciones, y docs/orden-grabacion.json con la clave de cada frase en ese orden (para cortar el audio después).
// Uso: node herramientas/guion_grabar.mjs  → docs/guion-para-grabar.html + docs/orden-grabacion.json
import { GUION, HABITACIONES, HORAS, dicho } from '../js/f4/guion.js';
import { writeFileSync } from 'node:fs';

const B = c => GUION.find(l => l.codigo === c);
const BLOQUES = [
  ['Contacto y tiza', 'Tomás lleva horas solo en la oficina de la harinera. Llama por si alguien le oye. Cuando le contestan, alivio; luego, prisa.',
    ['T01', 'T02', 'T03', 'T04', 'T05a', 'T05b', 'T06', 'T07', 'T08', 'T09', 'T10', 'T11', 'T12', 'T12b']],
  ['Apagón y cámara', 'Ya está a oscuras, como tú. Habla más bajo. Con Pilar se le rompe la voz.',
    ['T13', 'T14', 'T15', 'T16', 'T17', 'T18', 'T19', 'T20', 'R01', 'R02', 'R03', 'R04', 'R05', 'R06', 'N01', 'N03']],
  ['El rastro', 'Concentrado, mandón, cansado. Las preguntas de los clics, secas.',
    ['K01', 'K02', 'K03', 'K04', 'K05', 'K06', 'K07', 'T21', 'T22', 'T23', 'T24', 'T25', 'T26', 'T27', 'T28', 'T29', 'T50', 'T51', 'T52', 'T53', 'T54']],
  ['La caída y el cierre', 'T30 es un grito que se corta. Desde T31, susurra, sin aliento, encerrado.',
    ['T30', 'T31', 'T32', 'T33', 'T34', 'T35']],
  ['Ayudas y frases sueltas', 'Como ayudaría alguien por radio, sin nombrar botones.',
    ['A01', 'A02', 'A03', 'A04', 'A05', 'T40', 'T41', 'T42', 'T43']],
  ['La voz falsa', 'Es el Largo imitando a Tomás. Dilas con la voz de Tomás, igual, solo un pelo demasiado tranquilo, sin prisa, sin miedo. El juego le quita el reloj y el chasquido final: esa es la pista, no tu actuación.',
    ['F00', 'F01', 'F02', 'F03', 'F04', 'F05', 'F06', 'F07', 'F08', 'F09', 'F10', 'F11']],
];

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// el texto, con acotaciones en cursiva y el hueco de la habitación marcado
const pinta = t => esc(t)
  .replace(/\[HABITACIÓN\]/g, '<span class="hueco">— hueco de 1 s —</span>')
  .replace(/\(([^)]*)\)/g, '<i>$1</i>');

const orden = [];
let n = 0;
const fila = (clave, texto, cuando) => { n++; orden.push(clave); return `<li id="f${n}"><label><input type="checkbox" data-k="${clave}"><span class="n">${n}</span><span class="txt">${texto}</span><small>${esc(clave)}${cuando ? ' · ' + esc(cuando) : ''}</small></label></li>`; };

let cuerpo = '';
for (const [titulo, nota, codigos] of BLOQUES) {
  cuerpo += `<section><h2>${titulo}</h2><p class="nota">${nota}</p><ol>`;
  for (const c of codigos) { const l = B(c); cuerpo += fila(c, pinta(l.texto), l.cuando); }
  cuerpo += '</ol></section>';
}
cuerpo += `<section><h2>Las habitaciones</h2><p class="nota">Van en los huecos de las frases de arriba. Dilas sueltas, con el mismo tono de Tomás, como si acabaran una frase.</p><ol>`;
for (const [k, h] of HABITACIONES) cuerpo += fila(`hab_${k}`, esc(h.charAt(0).toUpperCase() + h.slice(1)) + '.', '');
cuerpo += `</ol></section><section><h2>La hora</h2><p class="nota">Va en T05: «Yo tengo… <b>las tres menos cuarto</b>». Tono de leer el reloj, despacio. Tres segundos entre cada una, como siempre.</p><ol>`;
for (const [k, h] of HORAS) cuerpo += fila(`T05h_${k}`, esc(h.charAt(0).toUpperCase() + h.slice(1)) + '.', '');
cuerpo += `</ol></section><section class="opc"><h2>Opcional · otros canales</h2><p class="nota">Si los grabas, mejor con otra voz o con otra persona: un camionero campechano (C01, C04) y una operadora de la central (C02). Si no, se quedan con la voz del ordenador.</p><ol>`;
for (const c of ['C01', 'C02', 'C04']) { const l = B(c); cuerpo += fila(c, pinta(l.texto), l.cuando); }
cuerpo += '</ol></section>';

const html = `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Guion para grabar</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Literata:ital,wght@0,400;0,600;1,400&family=Inter:wght@400;600&display=swap" rel="stylesheet">
<style>
/* VOICE: un apuntador en la oscuridad; nada distrae de la frase siguiente
   IDEA: el cuaderno de guion de un locutor de radio, línea a línea, con lo dicho tachado
   PICTURE: la propia lista de frases, grande, con la siguiente por leer destacada
   COLOUR and TYPE: papel cálido de día, negro de estudio de noche; el rojo del piloto «en el aire»; Literata para leer, Inter para lo técnico
   LAYOUT: una columna estrecha para leer a un palmo del móvil */
:root{color-scheme:light dark;--bg:light-dark(#f4efe4,#0f0d0b);--ink:light-dark(#1d1a16,#ece6d8);--mut:light-dark(#6f675b,#9b9284);--rojo:light-dark(#b3261e,#ff5a4e);--linea:light-dark(#ded5c3,#2a2520);--hecho:light-dark(#a9a090,#5a534a)}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:var(--bg);color:var(--ink);font:19px/1.55 Literata,Georgia,serif;overflow-x:clip}
main{max-width:720px;margin:0 auto;padding:clamp(20px,4vw,48px) max(5vw,16px) 120px}
h1{font-size:clamp(32px,7vw,46px);line-height:1.05;margin:0 0 8px;text-wrap:balance}
h2{font:600 26px/1.1 Literata,Georgia,serif;margin:48px 0 6px;padding-top:12px;border-top:1px solid var(--linea)}
.sub,.nota,small,.reglas,.barra{font-family:Inter,system-ui,sans-serif}
.sub{color:var(--mut);margin:0 0 20px;font-size:16px}
.reglas{font-size:16px;line-height:1.5;padding:0;margin:0 0 8px;list-style:none;display:grid;gap:8px}
.reglas li{padding-left:18px;position:relative}.reglas li::before{content:"";position:absolute;left:0;top:.6em;width:8px;height:8px;border-radius:50%;background:var(--rojo)}
.nota{color:var(--mut);font-size:16px;margin:0 0 14px;font-style:italic}
ol{list-style:none;padding:0;margin:0}
li label{display:grid;grid-template-columns:44px 1fr;gap:2px 10px;padding:14px 0;border-bottom:1px solid var(--linea);cursor:pointer}
li input{position:absolute;opacity:0;pointer-events:none}
.n{grid-row:span 2;font:600 15px/1 Inter,system-ui,sans-serif;color:var(--mut);width:36px;height:36px;border:1.5px solid var(--linea);border-radius:50%;display:grid;place-items:center;margin-top:2px}
.txt{font-size:21px;line-height:1.45}
.txt i{color:var(--mut);font-size:.82em}
.hueco{font:600 13px Inter,system-ui,sans-serif;color:var(--rojo);border:1px dashed var(--rojo);border-radius:4px;padding:1px 6px;white-space:nowrap}
small{color:var(--mut);font-size:13px}
li input:checked~.txt{color:var(--hecho);text-decoration:line-through;text-decoration-thickness:1px}
li input:checked~.n{background:var(--hecho);color:var(--bg);border-color:var(--hecho)}
li.sig label{background:linear-gradient(90deg,color-mix(in srgb,var(--rojo) 12%,transparent),transparent 70%)}
li.sig .n{border-color:var(--rojo);color:var(--rojo)}
li label:focus-within{outline:2px solid var(--rojo);outline-offset:2px}
.opc h2{color:var(--mut)}
.barra{position:fixed;left:0;right:0;bottom:0;background:color-mix(in srgb,var(--bg) 92%,transparent);backdrop-filter:blur(6px);border-top:1px solid var(--linea);padding:10px max(5vw,16px) calc(10px + env(safe-area-inset-bottom));display:flex;gap:12px;align-items:center;justify-content:space-between;font-size:15px}
.barra b{color:var(--rojo)}
.barra button{font:600 15px Inter,system-ui,sans-serif;min-height:44px;padding:0 16px;border-radius:22px;border:1.5px solid var(--linea);background:transparent;color:var(--ink);cursor:pointer}
.barra button:focus-visible{outline:2px solid var(--rojo)}
@media(max-width:600px){body{font-size:18px}.txt{font-size:20px}li label{grid-template-columns:38px 1fr}}
</style></head><body><main>
<h1>Tomás, canal siete</h1>
<p class="sub">${n} frases en orden de grabación · unos 15 minutos de voz</p>
<ul class="reglas">
<li>Lee de arriba abajo, sin saltarte ninguna. El orden es el que uso para cortar el audio.</li>
<li>Entre frase y frase, <b>3 segundos de silencio</b>. Dentro de una frase, ninguna pausa de más de 2 segundos.</li>
<li>No digas los números, los códigos ni lo que va en cursiva: eso es cómo decirlo.</li>
<li>Donde pone «hueco», calla 1 segundo y sigue. Ahí meto la habitación.</li>
<li>Si te equivocas, di «repito», respira y di la frase entera otra vez. Me quedo con la última.</li>
<li>Habitación pequeña con ropa o cortinas, el móvil a un palmo de la boca, como un walkie. Si WhatsApp corta, sigue en otro audio desde donde ibas.</li>
<li>Tomás: 58 años, de pueblo, 1986. Frases cortas, cerca del micro, cansado y con miedo. Yo bajo un poco el tono y pongo la radio y la sala.</li>
</ul>
${cuerpo}
</main>
<div class="barra"><span>Vas por la <b id="va">1</b> de ${n}</span><button id="reset" type="button">Desmarcar todo</button></div>
<script>{
const cajas=[...document.querySelectorAll('li input')];
const guardar=()=>{try{localStorage.setItem('guion-grabar',JSON.stringify(cajas.filter(c=>c.checked).map(c=>c.dataset.k)))}catch(e){}};
try{const h=new Set(JSON.parse(localStorage.getItem('guion-grabar')||'[]'));cajas.forEach(c=>c.checked=h.has(c.dataset.k))}catch(e){}
const marcar=()=>{document.querySelectorAll('li.sig').forEach(l=>l.classList.remove('sig'));const i=cajas.findIndex(c=>!c.checked);document.getElementById('va').textContent=i<0?${n}:i+1;if(i>=0)cajas[i].closest('li').classList.add('sig');return i};
cajas.forEach(c=>c.addEventListener('change',()=>{guardar();const i=marcar();if(c.checked&&i>=0)cajas[i].closest('li').scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})}));
let armado=false;const r=document.getElementById('reset');
r.addEventListener('click',()=>{if(!armado){armado=true;r.textContent='¿Seguro? Pulsa otra vez';setTimeout(()=>{armado=false;r.textContent='Desmarcar todo'},3000);return}cajas.forEach(c=>c.checked=false);guardar();marcar();armado=false;r.textContent='Desmarcar todo';scrollTo(0,0)});
marcar();
}</script></body></html>`;

writeFileSync(new URL('../docs/guion-para-grabar.html', import.meta.url), html);
// con el texto esperado y el tipo de cada trozo, para alinear la transcripción (herramientas/procesar_voz.py)
const tx = k => {
  if (k.startsWith('hab_')) return { texto: HABITACIONES.find(h => 'hab_' + h[0] === k)[1], tipo: 'hab' };
  if (k.startsWith('T05h_')) return { texto: HORAS.find(h => 'T05h_' + h[0] === k)[1], tipo: 'hora' };
  const l = B(k);
  return { texto: dicho(l.texto.replace('[HABITACIÓN]', '')), tipo: l.var === 'hab' ? 'conHueco' : 'frase' };
};
writeFileSync(new URL('../docs/orden-grabacion.json', import.meta.url), JSON.stringify(orden.map(k => ({ clave: k, ...tx(k) })), null, 1));
console.log(`${n} frases → docs/guion-para-grabar.html y docs/orden-grabacion.json`);
