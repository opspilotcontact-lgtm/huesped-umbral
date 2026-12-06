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

## Probar

- En el PC: `python servir_lan.py --local` → http://127.0.0.1:18765 → «Probar en el ordenador».
- En las Quest: `python servir_lan.py` → https://IP-del-PC:18764 (aceptar el aviso del certificado).
- Al salir de la sesión, la portada muestra el **informe** (planos, etiquetas, espacios disponibles, distancia, visibilidad). Copiarlo y pegarlo en el chat.

## Piezas

- `js/velo.js`: velo de oscuridad. Se dibuja sobre los planos y mallas escaneados (el cono se deforma como una linterna real) y, donde no hay geometría, en una esfera a 2,6 m. Se abre cerca de la cabeza (seguridad).
- `js/planos.js`: casa escaneada. Cada trozo: sombra (ShadowMaterial), velo y material gris para las fotos.
- `js/foto.js`: cámara instantánea. Render a 512 px desde el mando, película (grano, viñeteado, borde químico, revelado en 20 s). La foto solo se ve si la ilumina la linterna.
- `js/walkie.js`: walkie y linterna provisionales.
- `js/escritorio.js`: casa falsa (2 habitaciones + pasillo) para probar sin gafas.
- `js/hud.js`: panel de la muñeca izquierda (botón B) e informe.

## Trampas encontradas

- Render a textura con `isXRRenderTarget = true` **y** MSAA (`samples`) sale vacío: sin MSAA.
- `ShapeUtils.triangulateShape` puede devolver triángulos mirando a -Y: se corrige el orden para que coincidan con la normal, si no la luz los deja negros.
- `ShadowMaterial` con `depthWrite` tapaba el velo en bordes y dinteles: va sin escribir profundidad.
- Pestaña en segundo plano: Chrome frena el bucle, no es un fallo.

## Regla

Nunca dejar el juego roto: prueba en el ordenador sin errores de consola antes de cada commit.
