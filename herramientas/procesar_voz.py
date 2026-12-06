"""La voz de Tomás, de los audios de WhatsApp al juego.

Uso (desde la raíz del repo; los audios en el orden en que se grabaron):
    python herramientas/procesar_voz.py audio1.ogg [audio2.ogg ...] [--tono -2] [--sala 0.18] [--modelo medium]

Qué hace:
 1. Lee los audios (.ogg/.opus de WhatsApp, .m4a, .mp3, .wav; sin ffmpeg, con PyAV) y los une.
 2. Los transcribe con faster-whisper (palabra a palabra) y corta en trozos donde hay más de --corte s de silencio.
 3. Tira los fallos: un trozo que acaba en «repito» se descarta; si «repito» va solo, se descarta también el anterior.
 4. Alinea los trozos con docs/orden-grabacion.json (el orden de la página del guion), por parecido de texto.
    Si una frase sale dos veces, se queda con la última.
 5. Procesa cada toma: recorte con margen, volumen igualado, tono más grave (--tono semitonos) y una sala corta de
    oficina vieja (--sala, mezcla de reverberación). La radio (filtro, saturación, reloj) la pone el juego.
 6. Frases con hueco (T23, K05, F02, F09, C01): busca el silencio de ~1 s y pega cada habitación → T23_cocina.wav…
 7. Escribe voces/<clave>.wav (16 kHz, mono) y actualiza voces/indice.json.
 8. Deja docs/informe-voz.md: qué trozo fue a cada frase, con su parecido, y las que faltan o están dudosas.
"""
import argparse, json, re, sys, unicodedata
from difflib import SequenceMatcher
from pathlib import Path

import numpy as np

RAIZ = Path(__file__).resolve().parent.parent
for _f in (sys.stdout, sys.stderr):
    try:
        _f.reconfigure(encoding='utf-8')  # la consola de Windows no traga «…»
    except Exception:
        pass
SR = 16000          # la radio corta a 3 kHz: 16 kHz sobra
SR_PROC = 22050     # para el cambio de tono


# ---------- texto ----------
def normal(t):
    t = unicodedata.normalize('NFD', t.lower())
    t = ''.join(c for c in t if unicodedata.category(c) != 'Mn')
    return re.sub(r'[^a-z0-9ñ ]+', ' ', t).split()


def parecido(a, b):
    a, b = normal(a), normal(b)
    if not a or not b:
        return 0.0
    return SequenceMatcher(None, a, b, autojunk=False).ratio()


# ---------- audio ----------
def leer(ruta):
    import av
    with av.open(str(ruta)) as c:
        res = av.AudioResampler(format='flt', layout='mono', rate=SR_PROC)
        trozos = []
        for f in c.decode(audio=0):
            for g in res.resample(f):
                trozos.append(g.to_ndarray().reshape(-1))
        for g in res.resample(None):
            trozos.append(g.to_ndarray().reshape(-1))
    return np.concatenate(trozos).astype(np.float32) if trozos else np.zeros(0, np.float32)


def energia(x, sr, paso=0.02):
    n = int(sr * paso)
    k = len(x) // n
    e = np.sqrt((x[:k * n].reshape(k, n) ** 2).mean(axis=1) + 1e-12)
    return 20 * np.log10(e), n


def recortar(x, sr, umbral_db=-42, margen=0.12):
    """Quita silencio de los bordes, con un margen."""
    if not len(x):
        return x
    e, n = energia(x, sr)
    ref = np.percentile(e, 95)
    voz = np.where(e > ref + umbral_db + 10)[0]
    if not len(voz):
        return x
    a = max(0, voz[0] * n - int(margen * sr))
    b = min(len(x), (voz[-1] + 1) * n + int(margen * 1.6 * sr))
    return x[a:b]


def hueco(x, sr, minimo=0.45):
    """El silencio interior más largo (el hueco de la habitación): (inicio, fin) en muestras, o None."""
    e, n = energia(x, sr)
    ref = np.percentile(e, 95)
    silencio = e < ref - 30
    mejor, ini = None, None
    borde = int(0.15 * sr / n)
    for i, s in enumerate(list(silencio) + [False]):
        if s and ini is None:
            ini = i
        elif not s and ini is not None:
            if ini > borde and i < len(e) - borde and (mejor is None or i - ini > mejor[1] - mejor[0]):
                mejor = (ini, i)
            ini = None
    if mejor is None or (mejor[1] - mejor[0]) * n / sr < minimo:
        return None
    return mejor[0] * n, mejor[1] * n


def sala(sr, rt60=0.42, seed=7):
    """Respuesta de una oficina vieja: reflexiones tempranas y una cola corta y apagada."""
    rng = np.random.default_rng(seed)
    n = int(sr * rt60 * 1.2)
    t = np.arange(n) / sr
    cola = rng.standard_normal(n) * np.exp(-6.9 * t / rt60)
    # apagada: paso bajo de un polo (madera, papel, persianas)
    from scipy.signal import lfilter
    a = np.exp(-2 * np.pi * 2500 / sr)
    cola = lfilter([1 - a], [1, -a], cola)
    ir = cola * 0.35
    for ms, g in [(9, 0.5), (17, 0.35), (26, 0.3), (41, 0.22), (58, 0.15)]:
        ir[int(sr * ms / 1000)] += g
    ir[0] = 1.0
    return ir / np.sqrt((ir ** 2).sum())


def procesar(x, tono, mezcla, ir):
    import librosa
    from scipy.signal import fftconvolve
    if not len(x):
        return x
    x = x - x.mean()
    if tono:
        x = librosa.effects.pitch_shift(x, sr=SR_PROC, n_steps=tono)
    if mezcla > 0:
        h = fftconvolve(x, ir)[:len(x) + len(ir) // 2]
        seco = np.pad(x, (0, len(h) - len(x)))
        x = (1 - mezcla) * seco + mezcla * h * 0.9
    # volumen igual en todas: RMS de la parte con voz a -20 dBFS, pico a -1 dB
    e, n = energia(x, SR_PROC)
    voz = e > np.percentile(e, 95) - 25
    rms = np.sqrt(np.mean(x[:len(voz) * n].reshape(-1, n)[voz] ** 2)) if voz.any() else np.sqrt(np.mean(x ** 2))
    x = x * (0.1 / max(rms, 1e-6))
    pico = np.abs(x).max()
    if pico > 0.89:
        x = x * (0.89 / pico)
    # 50 ms de entrada y salida suaves
    f = int(0.05 * SR_PROC)
    if len(x) > 2 * f:
        x[:f] *= np.linspace(0, 1, f)
        x[-f:] *= np.linspace(1, 0, f)
    return x


def guardar(x, ruta):
    import soundfile as sf
    import librosa
    y = librosa.resample(x, orig_sr=SR_PROC, target_sr=SR)
    sf.write(str(ruta), np.clip(y, -1, 1), SR, subtype='PCM_16')


# ---------- transcribir y cortar ----------
def transcribir(x, modelo):
    from faster_whisper import WhisperModel
    import librosa
    m = WhisperModel(modelo, device='cpu', compute_type='int8')
    x16 = librosa.resample(x, orig_sr=SR_PROC, target_sr=16000)
    segs, _ = m.transcribe(x16, language='es', word_timestamps=True, vad_filter=False, beam_size=5,
                           condition_on_previous_text=False,
                           initial_prompt='Aquí Lechuza, canal siete. Umbral. Cambio. Repito.')
    palabras = []
    for s in segs:
        for w in s.words or []:
            palabras.append((w.start, w.end, w.word.strip()))
        print(f'  {s.end:7.1f} s transcritos', end='\r', file=sys.stderr)
    print(file=sys.stderr)
    return palabras


def cortar(palabras, corte):
    trozos, act = [], []
    for w in palabras:
        if act and w[0] - act[-1][1] >= corte:
            trozos.append(act)
            act = []
        act.append(w)
    if act:
        trozos.append(act)
    return [{'ini': t[0][0], 'fin': t[-1][1], 'texto': ' '.join(w[2] for w in t)} for t in trozos]


def quitar_repitos(trozos):
    out = []
    for t in trozos:
        pal = normal(t['texto'])
        if pal and pal[-1] == 'repito':
            t['descartado'] = 'acaba en «repito»'
            if len(pal) <= 2 and out:
                out[-1]['descartado'] = 'antes de «repito»'
        out.append(t)
    return out


def alinear(lineas, trozos):
    """Alineación en orden (como una diferencia de textos): cada frase con un trozo o con ninguno."""
    vivos = [t for t in trozos if not t.get('descartado')]
    L, T = len(lineas), len(vivos)
    sim = np.zeros((L, T))
    for i, l in enumerate(lineas):
        for j, t in enumerate(vivos):
            sim[i, j] = parecido(l['texto'], t['texto'])
    # ganar emparejando por encima de 0,35; saltar frase o trozo no cuesta. A igualdad, el trozo más tardío.
    D = np.zeros((L + 1, T + 1))
    P = np.zeros((L + 1, T + 1), dtype=np.int8)
    for i in range(1, L + 1):
        for j in range(1, T + 1):
            op = [D[i - 1, j], D[i, j - 1] + 1e-6, D[i - 1, j - 1] + (sim[i - 1, j - 1] - 0.35)]
            k = int(np.argmax(op))
            D[i, j], P[i, j] = op[k], k
    i, j, par = L, T, {}
    while i > 0 and j > 0:
        k = P[i, j]
        if k == 2:
            if sim[i - 1, j - 1] > 0.35:
                par[i - 1] = (vivos[j - 1], sim[i - 1, j - 1])
            i, j = i - 1, j - 1
        elif k == 1:
            j -= 1
        else:
            i -= 1
    return par


# ---------- todo ----------
def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('audios', nargs='+')
    ap.add_argument('--tono', type=float, default=-2.0, help='semitonos (negativo = más grave)')
    ap.add_argument('--sala', type=float, default=0.18, help='mezcla de reverberación 0-1')
    ap.add_argument('--corte', type=float, default=1.9, help='silencio mínimo entre frases, en s')
    ap.add_argument('--modelo', default='medium')
    ap.add_argument('--salida', default=str(RAIZ / 'voces'))
    a = ap.parse_args()

    lineas = json.loads((RAIZ / 'docs/orden-grabacion.json').read_text(encoding='utf-8'))
    print(f'Leyendo {len(a.audios)} audio(s)…', file=sys.stderr)
    partes = [leer(p) for p in a.audios]
    pausa = np.zeros(int(SR_PROC * 3), np.float32)
    x = np.concatenate([q for p in partes for q in (p, pausa)])
    print(f'{len(x) / SR_PROC / 60:.1f} min de audio. Transcribiendo con whisper {a.modelo} (tarda)…', file=sys.stderr)
    palabras = transcribir(x, a.modelo)
    trozos = quitar_repitos(cortar(palabras, a.corte))
    par = alinear(lineas, trozos)

    ir = sala(SR_PROC)
    sal = Path(a.salida)
    sal.mkdir(parents=True, exist_ok=True)
    rindice = sal / 'indice.json'
    indice = json.loads(rindice.read_text(encoding='utf-8')) if rindice.exists() else {}
    clip = {}
    for i, l in enumerate(lineas):
        if i not in par:
            continue
        t, _ = par[i]
        a0, b0 = int(max(0, t['ini'] - 0.25) * SR_PROC), int((t['fin'] + 0.45) * SR_PROC)
        clip[l['clave']] = recortar(x[a0:b0], SR_PROC)

    escritas, avisos = 0, []
    habs = {l['clave'][4:]: clip.get(l['clave']) for l in lineas if l['tipo'] == 'hab'}
    for l in lineas:
        k, c = l['clave'], clip.get(l['clave'])
        if c is None or l['tipo'] == 'hab':
            continue
        if l['tipo'] == 'conHueco':
            h = hueco(c, SR_PROC)
            if not h:
                avisos.append(f'{k}: no encuentro el hueco de la habitación')
                continue
            pre, post = c[:h[0] + int(0.12 * SR_PROC)], c[h[1] - int(0.1 * SR_PROC):]
            for nombre, hv in habs.items():
                if hv is None:
                    continue
                junto = np.concatenate([pre, hv, np.zeros(int(0.06 * SR_PROC), np.float32), post])
                guardar(procesar(junto, a.tono, a.sala, ir), sal / f'{k}_{nombre}.wav')
                indice[f'{k}_{nombre}'] = f'{k}_{nombre}.wav'
                escritas += 1
            continue
        guardar(procesar(c, a.tono, a.sala, ir), sal / f'{k}.wav')
        indice[k] = f'{k}.wav'
        escritas += 1
    rindice.write_text(json.dumps(indice, ensure_ascii=False, indent=1), encoding='utf-8')

    # informe
    filas = ['# Informe de la voz de Tomás', '',
             f'{len(trozos)} trozos, {sum(1 for t in trozos if t.get("descartado"))} descartados por «repito». '
             f'{len(par)} de {len(lineas)} frases encontradas, {escritas} archivos escritos en voces/. '
             f'Tono {a.tono:+g} semitonos, sala {a.sala:g}.', '',
             '| # | Clave | Parecido | Lo que oyó whisper |', '|---|---|---|---|']
    for i, l in enumerate(lineas):
        if i in par:
            t, s = par[i]
            marca = ' ⚠' if s < 0.6 else ''
            filas.append(f'| {i + 1} | {l["clave"]} | {s:.2f}{marca} | {t["texto"]} |')
        else:
            filas.append(f'| {i + 1} | {l["clave"]} | FALTA | — |')
    sobran = [t for t in trozos if not t.get('descartado') and all(t is not p[0] for p in par.values())]
    if avisos or sobran:
        filas += ['', '## Avisos', ''] + [f'- {x}' for x in avisos]
        filas += [f'- Trozo sin frase ({t["ini"]:.0f} s): {t["texto"]}' for t in sobran]
    filas += ['', '## Descartados', ''] + [f'- {t["ini"]:.0f} s ({t["descartado"]}): {t["texto"]}' for t in trozos if t.get('descartado')]
    (RAIZ / 'docs/informe-voz.md').write_text('\n'.join(filas) + '\n', encoding='utf-8')
    faltan = len(lineas) - len(par)
    print(f'Listo: {escritas} archivos en voces/, {faltan} frases sin encontrar. Informe en docs/informe-voz.md')


if __name__ == '__main__':
    main()
