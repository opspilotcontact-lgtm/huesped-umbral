# El Huésped del Umbral · cómo retomar

Juego de terror en realidad mixta para Quest 3S. Plan completo y guion: doc «El Huésped del Umbral · plan del v0 en realidad mixta»
(https://claude.ai/artifact/S3tzcZvnLkHgShC65BBNSh). Monstruo y modelo v3: hub https://claude.ai/artifact/Kni3Ng7xAhke8EGurp3d7T.

## Estado (6-dic-2026)

F0 · prueba de realidad, en el navegador. Hecha y probada en el ordenador (sin errores). **Falta probarla en las gafas.**

Qué responde F0:

1. ¿El velo de oscuridad parece oscuridad o un filtro gris? (botón A cambia 60/80/88/95 %)
2. ¿La sombra del walkie se pega a la mesa real?
3. ¿Se puede cruzar a otra habitación escaneada sin que se corte la realidad mixta?
4. ¿La foto reconstruida con flash da el pego? (gatillo derecho)

Si 3 o 4 fallan, el motor pasa a app nativa con el Spatial SDK de Meta (ver doc, «Técnica»).

Nota: en F0 la foto se revela sola en la mano (solo se prueba si se ve real). En el diseño final se revela en una cubeta con agua y sal sobre el lavabo, se seca sacudiéndola o tendiéndola y se manda por fax marcando el número (doc, sección «Mecánicas»; frases R/N/K en la pestaña Guion).

## F1 · La casa (hecha en el ordenador, falta probar en las gafas)

Página `f1.html` (enlace desde la portada de F0). Qué hace:

- **Tiza** (`js/tiza.js`): gatillo izquierdo tocando la pared real. El trazo se pega al plano escaneado, suelta polvo, rasca y vibra. Al apartar la mano la marca se lee: puerta (llega al suelo y mide más de 1,3 m), ventana o cruz (menos de 45 cm).
- **Huecos** (`js/puertas.js`): cada puerta o ventana marcada abre un hueco en el velo y en los oclusores de la pared. Sin marcar, las paredes tapan; marcada, se ve la oscuridad de la sala de al lado y lo que haya en ella.
- **Oclusores** (`js/planos.js`, `Casa(scene, { ocluir: true })`): las paredes escaneadas solo escriben profundidad. Lo virtual detrás de una pared real no se ve.
- **Mapa** (`js/mapa.js`): rejilla de 15 cm. Las paredes bloquean salvo en las puertas marcadas, y las puertas separan habitaciones. Roles: puesto (donde está el walkie), fax (la más lejana andando), agua (la de la cruz) y pasillo (estrecha, con 2 puertas o más). Rutas andando y cuántas paredes hay entre dos puntos.
- **Sonido** (`js/sonido.js`): todo sintetizado y con HRTF: pasos descalzos, roce, puerta que cruje, respiración, uñas, golpe y tiza. Con una pared de por medio se filtra a 720 Hz; con dos, a 380 Hz. El eco depende del área de tu sala y el zumbido de la casa se corta en el apagón.
- **El Largo provisional** (`js/largo.js`):
  - Asomo en orden: dedos que rodean la jamba y quedan sobre tu pared, ojos, cara ladeada y medio cuerpo. Avanza cuando no miras. Si lo miras menos de 2 s, se queda quieto; entre 2 y 6 s, retrocede. La linterna medio segundo o el flash lo esconden.
  - Duerme en un umbral y solo sale en las fotos, de pie al otro lado y con los ojos abiertos o cerrados.
  - Pasos en la sala de al lado, solo donde hay pared de por medio, y pasos que te siguen 1,9 m por detrás y paran cuando paras.
  - IA provisional: duerme entre 25 y 50 s y se cambia de umbral; si llega a una puerta de tu sala, a veces se asoma.
- **Reparto** (`js/reparto.js`, semilla en `?semilla=`):
  - Fijos: el fax contra la pared más lejana de su sala, la cubeta sobre el lavabo junto a la cruz y la cuerda con pinzas cruzando el pasillo.
  - Repartidos: cámara, sal, cargadores, pilas, rollo y las 6 páginas del cuaderno. Aparecen tras el apagón y solo cuando no los miras.
- Controles en las gafas:
  - Mano izquierda: gatillo = tiza; X = empezar la noche (después, forzar un asomo); Y = pasos tras la pared; grip = te siguen.
  - Mano derecha: gatillo = foto; A = oscuridad; B = panel.
- En el ordenador:
  - Botón derecho = tiza, M = marcas automáticas, N = noche, P/O/I = asomo, pasos y te siguen.
  - `__f1.avanzar(seg)` avanza el bucle a mano; Chrome frena la pestaña en las pruebas automáticas.

Puerta de F1: un asomo convincente en tu puerta y pasos creíbles al otro lado de una pared. El informe se guarda en `huesped-f1-informe`.

## F2 · Los objetos (hecha en el ordenador, falta probar en las gafas)

Página `f2.html`. Todo se coge con la mano y se usa con el cuerpo.

- **Manos** (`js/manos.js`): grip coge lo que tocas y, pulsando otra vez, lo suelta. Al soltarlo cae a la mesa, al lavabo o al suelo, o se queda en su sitio especial (la cubeta, una pinza, la ranura del fax). El borde de la cubeta y la manivela se agarran mientras aprietas. Las teclas del fax y la llave del grifo se pulsan tocándolas con la punta. Cada mano guarda su último segundo de recorrido para leer sacudidas y giros.
- **Cámara** (`js/f2/camara.js`): pegada a la cara abre el visor, en negativo naranja; la película ve al Largo dormido. El flash tarda 4 s en cargar y pita mientras tanto. Al disparar, la foto sale por la ranura de delante y hay que tirar de ella.
- **Foto de dos capas** (`js/foto.js`): la habitación normal se revela sola en 20 s. El Largo (`uImgSal`) solo sube en agua con sal, y las manchas de mecer a lo bruto se lo comen. Cada foto guarda `estado = { sal, manchas, mojada }`.
- **Cubeta** (`js/f2/cubeta.js`): grifo que se abre tocando la llave y rebosa si te pasas. Agua con ondas y brillo de la linterna. Sin sal no sube nada. Meciendo con ritmo (0,3-1,8 Hz) se revela en unos 20 s; sin mecer, muy despacio; a lo bruto, se derrama y mancha.
- **Sal** (`js/f2/sal.js`): un solo bote para revelar y para sellar. Los granos caen de verdad: en la cubeta la salan; en el suelo de una puerta, 8 de 10 franjas cubiertas sellan el umbral y el Largo ya no lo usa. La ventanita del bote enseña lo que queda, y el saco de sal gorda lo rellena.
- **Cuerda** (`js/f2/cuerda.js`): cinco pinzas. Colgada, la foto se seca en 60 s sin ruido; sacudiéndola en la mano tarda 10 s y suena a papel.
- **Fax** (`js/f2/fax.js`): teclado con tonos DTMF, pantalla LCD y foto en la ranura de arriba. El número está en la tarjeta QSL de Tomás junto al walkie, `957 41 2· 68`, y la página 4 del cuaderno dice que la cifra borrada es un 3. `#` llama y vuelve a marcar el último. Al conectar chilla 15 s y el Largo lo oye. Una foto mojada atasca el fax hasta que la sacas; si la sacas a mitad de envío, se corta. Tomás contesta según la foto (en blanco, manchada, con el Largo o limpia) en una hoja térmica que se imprime y se arranca.
- **Linterna de dinamo** (`js/f2/dinamo.js`): la carga dura 75 s desde la noche. Cuando baja, la luz amarillea y parpadea. Se carga agarrando la manivela con la otra mano y girando; la carraca se oye y a veces atrae al Largo (`largo.oir`).
- **Papeles** (páginas, QSL y hoja del fax): se iluminan con la misma cuenta que las fotos (`luzEn`), así se leen si la linterna apunta hacia ellos.
- En el ordenador:
  - Q/E cogen o sueltan con la mano izquierda o derecha lo que miras, y lo sueltan donde miras.
  - Clic izquierdo y derecho son los gatillos.
  - Teclas mantenidas: V visor, R mecer (Mayús: a lo bruto), F sacudir, C manivela, T verter sal, Z tiza.
  - Cerca del fax, 0-9, * y # marcan. B enseña todos los objetos.
  - `__f2` tiene `avanzar`, `agarrar`, `soltar`, `soltarMirando` y `usar` para pruebas automáticas.

Puerta de F2: revelar en la cubeta se siente físico y da miedo, y la foto y el fax se leen bien en la mano. El informe se guarda en `huesped-f2-informe`.

F2b (en la misma página, hecha en el ordenador):

- **Cuaderno de Pilar** (`js/f2/cuaderno.js`): está junto al walkie. Al cogerlo se abre y el gatillo pasa la hoja con animación. Empieza con la guarda escrita y los huecos de las páginas arrancadas. Las 6 páginas sueltas (`crearPaginaSuelta`, con el borde roto) se guardan soltándolas encima o cogiéndolas con la otra mano mientras lo sostienes, y quedan en su sitio por número.
- **Walkie** (`js/f2/radio.js`): se coge y el gatillo es pulsar para hablar (la voz llega en F4). Empieza con la pila al 30 %, que dura 300 s llena y se gasta el triple mientras hablas. Con poca carga, el LED tiembla y suenan chasquidos; a cero se calla. La petaca de 4,5 V se cambia soltándola junto al walkie, y la vieja cae al lado.
- **Papel del fax**: queda para una sola hoja. Sin papel, la respuesta se queda en memoria («SIN PAPEL»). Al soltar el rollo térmico encima del fax caben 12 hojas más y se imprime lo pendiente.

## F3 · El Largo (hecha en el ordenador, falta probar en las gafas)

Página `f3.html`: la misma noche que F2 (usa `js/f2.js` con `data-fase="3"`) pero con el Largo de verdad.

- **Modelo** (`assets/largo.bin` + `assets/largo.json`, 1 MB): el esculpido v3 del hub, horneado a ~32.000 triángulos con 58 huesos. Se rehace con `cd herramientas && npm i && node hornear_largo.mjs [paso_cuerpo] [paso_manos]`; el script lee `herramientas/hub-v3.html` (copia del hub) y usa sus mismas funciones de campos de distancia. No hace falta para jugar.
- **Cuerpo y animaciones** (`js/f3/cuerpo.js`): las posturas del hub mezcladas cada fotograma más cinemática inversa, para que la mano se agarre al canto REAL de tu puerta y la cabeza se encorve bajo tu dintel. Hay siete animaciones: asomar dedos, asomar cara, retirarse despacio, empujar el marco, quieto mirando, ladear la cabeza y caminar encorvado. La octava, dormido de pie, solo la ven el visor y las fotos; caminando también sale en el visor y en las fotos. La piel es negro mate con poros y sudor en el sombreado, y se vuelve pálida con la linterna cerca.
- **IA** (`js/f3/largo3.js`, hereda rutas y pasos de `js/largo.js`):
  - Ciclo de acecho, presión, asedio y retirada (3-4 min). Como mucho, un asomo fuerte (cara o más, o empujar) cada 90 s.
  - Oído: el fax lo lleva a su umbral, la manivela y el pitido del flash lo acercan un umbral, y quieto y a oscuras 25 s en asedio pierde el rastro.
  - Mirada: menos de 2 s, quieto y ladea la cabeza; entre 2 y 6 s, retrocede; la linterna lo echa (y gasta el doble, `dinamo.gastoExtra`); el flash lo esconde 20 s.
  - Si vigilas un umbral 14 s, se cambia en silencio al de tu espalda y se asoma ahí.
  - Una puerta sellada con sal la empuja: al tercer golpe `sal.romper(u)` y hay que reponerla.
  - Nunca a menos de 1 m. Al retirarse deja arañazos en el marco.
- **Avisos sin pantalla**: la estática del walkie sube con `largo.peligro` (`radio.peligro`) y los mandos laten si miras el umbral donde está.
- En el ordenador, J recorre las animaciones en la puerta que miras y K para. `__f2.largo.demo('cara', ojo)` hace lo mismo desde la consola.

Puerta de F3: tres personas lo prueban y pasan miedo sin un solo susto barato. El informe se guarda en `huesped-f3-informe`.

## F4 · Historia, voces y radio (hecha en el ordenador, falta probar en las gafas y grabar la voz)

Página `f4.html`: la misma noche (`js/f2.js` con `data-fase="4"`), con el Largo de F3 y el guion entero del doc (pestaña «Guion»).

- **Guion como datos** (`js/f4/guion.js`): cada frase con código, quién (T, I, F, U, C), canal y cuándo; variantes por habitación y por hora; textos de FX1, FX3, FX4, FX5 y la hoja húmeda.
- **Voz** (`js/f4/voces.js` + `estudio.html`): las tomas se graban en el estudio del navegador (IndexedDB «huesped-voces»), se oyen «por la radio» y se exportan con un `indice.json`. El juego busca primero en IndexedDB y luego en `voces/` (solo lo que liste `voces/indice.json`, para no sembrar 404). **Sin grabación, suena un murmullo de radio con subtítulo**: el juego se puede jugar entero sin voz.
- **Emisora** (`js/f4/emisora.js`): canales 1-40 en el altavoz del walkie (HRTF). Cadena 300-3.000 Hz con saturación y estática. T lleva chasquidos y el tictac del reloj; I es un montaje de trozos de Tomás con eco; F dice «cambio», pero sin reloj y sin chasquido final; U es tu indicativo (lo primero que dices, grabado 3 s). Pulsar para hablar: con micro detecta voz; sin micro, más de 0,5 s cuenta como hablar. Pulsaciones cortas son clics (1 sí, 2 no, 3 repite). Hablar alto sin pulsar lo oye el Largo (T41).
- **Director** (`js/f4/historia.js`): fases espera → contacto → indicativo → tiza → apagón → rastro → (pila en el min 17) → caída (min 20) → cierre → amanecer o línea abierta. Todo va por eventos del juego con tiempos de respaldo. El cierre sigue el orden del FX4 (ventanas, puertas de la más lejana a la tuya, espejo); sellar fuera de orden hace que la sal salte (T33). Contestar 3 veces a la voz falsa (hablar o hacer clic en menos de 12 s tras una frase F) da línea abierta.
- **Imágenes**: foto de Pilar (cocina, con la mano al revelarla), FX2 (tu foto tramada con círculo y palabra), FL1/FL2 (render desde tu umbral, tú de espaldas, la mano en el hombro) y el cabo suelto. Todo se dibuja en lienzos; las fotos se leen del render target con `readRenderTargetPixels`.
- **Mandos**: con el walkie en la mano, el stick cambia de canal y apretar el stick lo apaga o enciende. En el ordenador: Q coge el walkie, el botón derecho habla, coma y punto cambian de canal, X apaga, U fuerza voz. `__f2.historia.saltar('caida')` salta a contacto, tiza, apagon, rastro, pila, caida, cierre, amanecer o linea.

- **Otros canales**: solo suenan si estás en ellos. El 19 alterna los camioneros (C04 da el 6 del fax), el 9 la central (antes de la caída), el 13 respira. Tomás espera hasta 15 s si estás en otro canal antes de hablar «al aire».
- **Fax en F4**: el acertijo del doc. La QSL pone «957 5· ·3 41», el camionero dice que empieza por 56 y la página 4 de Pilar que «el 0 se lo come la tarjeta» → 957 56 03 41. F2 y F3 siguen con el número viejo (no tienen radio).
- **Sin atascos**: todo sellado y sin foto del último → A04 a los 90 s y Tomás cierra solo a los 4 min. Sin apagar el walkie → se queda sin pila a los 5 min y amanece igual.

### La voz de Tomás (la dobla el fundador)

1. Lee `docs/guion-para-grabar.html` (también publicado como artifact P8si6gRTgHoTvEZ5VU4idj): 123 frases en orden, 3 s entre frases, «repito» si se equivoca, 1 s de hueco donde va la habitación. Se genera con `node herramientas/guion_grabar.mjs`, que también escribe `docs/orden-grabacion.json`. **No cambiar el texto ni el orden mientras haya audios grabados con esa versión.**
2. `python herramientas/procesar_voz.py audio1.ogg [audio2.ogg …] [--tono -2] [--sala 0.18] [--modelo medium]`: whisper (faster-whisper, local) con palabras, corte por silencios, descarta los «repito», alinea con el orden, baja el tono, sala de oficina, pega las habitaciones en los huecos y escribe `voces/*.wav` (16 kHz) + `voces/indice.json`. Deja `docs/informe-voz.md` con lo dudoso (⚠ parecido < 0,6) y lo que falta.
   - **Hecho el 6-dic:** audio de 13,8 min → 123/123 frases, 142 wav (8 kHz, 14 MB). El fundador no deja pausas largas y corrige diciendo «repito N» + la frase: por eso el alineado es palabra a palabra (no por silencios), se queda con lo que va detrás del último «repito» y, si una frase sale dos veces seguidas, con la última. La transcripción se cachea en `herramientas/tts/` (ajustar `--tono`/`--sala` tarda < 1 min). Las imitaciones I01-I05 se montan en el juego con trozos de sus tomas; C03 es respiración sintética.
   - Para oír cómo queda sin abrir el juego: `python herramientas/muestra_radio.py . muestra.wav`.
   - Revisar a oído: A03 (whisper no oyó «La foto, boca abajo,») y T10 (tropiezo a mitad).
3. Lo que falte se graba suelto en `estudio.html` o se rellena con la voz de Windows: `powershell -NoProfile -ExecutionPolicy Bypass -File herramientasoz_tomas.ps1` (Microsoft Pablo; respeta lo grabado a mano).

Puerta de F4: una partida de 30 min sin atascos, y nadie nota la voz falsa la primera vez pero duda a la tercera. El informe se guarda en `huesped-f4-informe`.

### Fotos con la imagen real de las gafas (hecho en el ordenador, falta probar en las gafas)

La foto rompe la cuarta pared: tu casa de verdad con la oscuridad del juego y, encima, el Largo, la tiza o la sal.

- **De dónde sale la imagen** (`js/f2/pasarela.js`): WebXR no deja leer el passthrough y `camera-access` no existe en immersive-ar en el navegador de las Quest ([foro de Meta, v85](https://communityforums.atmeta.com/discussions/Questions_Discussions/request-webxr-raw-camera-access-camera-access-feature-in-quest-browser/1367463)). El navegador sí da las cámaras delanteras por `getUserMedia` con el permiso «cámaras de las gafas» ([ayuda de Meta](https://www.meta.com/help/quest/1406582186767703/), un sitio cada vez; Browser 40.1+ según [el foro de Babylon](https://forum.babylonjs.com/t/webxr-camera-passthrough-support/58274), con etiquetas «camera 1/2, facing back»).
- **Cuándo se pide**: según el foro de Babylon, pedir el permiso dentro de la sesión la cierra para enseñar el aviso. Por eso hay un botón en la portada, «Fotos con las cámaras de las gafas», que solo sale si el navegador abre immersive-ar. Al entrar en la sesión, si el permiso ya está concedido (`permissions.query`), el vídeo arranca solo y sigue corriendo para que la exposición esté asentada en la primera foto. Sin permiso no se pide nunca dentro y las fotos se reconstruyen como siempre. Al cerrar la sesión se para.
- **Recorte**: el cuadrado de la foto se recorta alrededor de donde apunta el objetivo visto desde la cabeza, con su giro. Si apunta a más de ~70° fuera de la vista, esa foto se reconstruye. Ajustes en `__f2.pasarela.ajuste` (`fovH` 82°, `giro`, `espejo`, `dx`, `dy`).
- **Composición** (`Camara.disparar` en `js/foto.js`): una pasada de luz (la casa gris de siempre con la linterna y el flash; donde no hay geometría, la cuenta del velo a 2,6 m) y una capa del juego con fondo transparente (la casa solo escribe profundidad, así las paredes tapan). La imagen real se oscurece como la ves por el velo, `1 − uOscuridad·(1 − luz)`, se calienta en el haz y se quema con el flash muy cerca. Encima va la capa del juego y luego la película de siempre (grano, viñeteado, revelado y las dos capas de la sal). La foto de Pilar, la de los lienzos, las del umbral y el visor no la usan. F0 y F1 no la tienen.
- **Privacidad**: el fotograma solo pasa por un lienzo y una textura locales; el fax del juego es local.
- **Probar en el ordenador**: no hay botón (no hay immersive-ar). `__f2.pasarela.falso = lienzo` hace de vídeo para probar la composición (`foto.userData.real` dice si salió de la imagen real).
- **Falta en las Quest**: que salga el aviso de permiso y se conceda, que el vídeo siga vivo dentro de la sesión (si no da fotogramas en 1,5 s no se usa), cuál de las cámaras coge, si la imagen sale girada o en espejo, el alineado (`fovH`, `dx`, `dy`) y si `uAlbedo` (0,62) deja la oscuridad parecida a la que se ve en las gafas.

## Probar

- En el PC: `python servir_lan.py --local` → http://127.0.0.1:18765 → «Probar en el ordenador».
- En las Quest: `python servir_lan.py` → https://IP-del-PC:18764 (aceptar el aviso del certificado).
- Al salir de la sesión, la portada muestra el **informe** (planos, etiquetas, espacios disponibles, distancia, visibilidad). Copiarlo y pegarlo en el chat.

## Piezas

- `js/velo.js`: velo de oscuridad. Se dibuja sobre los planos y mallas escaneados (el cono se deforma como una linterna real) y, donde no hay geometría, en una esfera a 2,6 m. Se abre cerca de la cabeza (seguridad).
- `js/planos.js`: casa escaneada. Cada trozo: sombra (ShadowMaterial), velo y material gris para las fotos.
- `js/foto.js`: cámara instantánea. Render a 512 px desde el mando, película (grano, viñeteado, borde químico, revelado en 20 s). La foto solo se ve si la ilumina la linterna.
- `js/walkie.js`: walkie y linterna provisionales.
- `js/escritorio.js`: casa falsa (puesto, pasillo, baño y la del fax) para probar sin gafas. Las paredes con puerta son un solo plano, como en las gafas.
- `js/hud.js`: panel de la muñeca izquierda (botón B) e informe.

## Trampas encontradas

- Render a textura con `isXRRenderTarget = true` **y** MSAA (`samples`) sale vacío: sin MSAA.
- `ShapeUtils.triangulateShape` puede devolver triángulos mirando a -Y: se corrige el orden para que coincidan con la normal, si no la luz los deja negros.
- `ShadowMaterial` con `depthWrite` tapaba el velo en bordes y dinteles: va sin escribir profundidad.
- Pestaña en segundo plano: Chrome frena el bucle, no es un fallo.
- Cadenas GLSL con saltos de línea: escribirlas con plantillas de texto (backticks). Un salto de línea dentro de comillas simples rompe el módulo entero.
- `visible = undefined` se pinta (three solo oculta con `false`): forzar booleanos con `!!`.
- `python -m http.server` deja que Chrome cachee los módulos: al probar cambios, servir con `Cache-Control: no-store` o cambiar de puerto.
- El fax y todo lo temporizado usan el reloj del juego, no `setTimeout`: así `avanzar()` lo prueba entero.
- Objetos planos al caer: el giro sobre el suelo se calcula en orden YXZ; con XYZ, un papel girado quedaba inclinado.
- Las posturas base del Largo nunca se devuelven tal cual: `mezclar` siempre copia. Si no, sumar la respiración cada fotograma las va doblando (la espalda acabó a 11 radianes).
- Al andar, cada tramo de la ruta usa su propio largo y `avance` vuelve a 0 en cada ruta. Antes iba a saltos por tramos cortos.
- `avanzar()` es síncrono: lo que carga con promesas (las voces) no arranca hasta soltar el hilo. Para probar la historia, avanzar a trocitos con una espera entre medias.
- Al editar desde Python, los archivos tienen CRLF: un `'\n'` mal escapado acaba como salto de línea real dentro de comillas y rompe el módulo (le pasó al fax).
- Distancias de la rejilla en Float64: con Float32 el redondeo vuelve a encolar celdas y la cola se desborda (salas «inalcanzables»).

## Regla

Nunca dejar el juego roto: prueba en el ordenador sin errores de consola antes de cada commit.
