"""Escucha rápida de voces/ por una réplica de la radio del juego (filtro 300-3000 Hz, saturación, estática,
chasquidos y el reloj detrás de Tomás). Uso: python herramientas/muestra_radio.py . salida.wav"""
import sys, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt
raiz, salida = sys.argv[1], sys.argv[2]
SR = 22050
rng = np.random.default_rng(3)
import librosa

def cargar(k):
    x, _ = librosa.load(f'{raiz}/voces/{k}.wav', sr=SR)
    return x

def clic():
    t = np.arange(int(SR * 0.09)) / SR
    return (rng.standard_normal(len(t)) * np.exp(-t * 90) * 0.9 + np.sin(2 * np.pi * 180 * t) * np.exp(-t * 60) * 0.4) * 0.5

def tic(n):
    y = np.zeros(n)
    for s in range(0, n, SR):
        f = 2600 if (s // SR) % 2 == 0 else 2100
        t = np.arange(min(int(SR * 0.05), n - s)) / SR
        y[s:s + len(t)] += rng.standard_normal(len(t)) * np.exp(-t * 300) * 0.8 + np.sin(2 * np.pi * f * t) * np.exp(-t * 120) * 0.5
    return y * 0.22

def radio(x):
    x = sosfilt(butter(2, 300, 'highpass', fs=SR, output='sos'), x)
    x = sosfilt(butter(2, 3000, 'lowpass', fs=SR, output='sos'), x)
    x = x + 0.6 * sosfilt(butter(2, [1200, 1900], 'bandpass', fs=SR, output='sos'), x)
    x = np.tanh(2.4 * x) / np.tanh(2.4)
    return x

partes = []
for k, quien in [('T01', 'T'), ('T03', 'T'), ('T18', 'T'), ('T23_cocina', 'T'), ('F01', 'F'), ('T31', 'T'), ('C04', 'C')]:
    v = cargar(k)
    pre = clic() if quien in 'TFC' else np.zeros(0)
    cuerpo = v.copy()
    if quien == 'T':
        cuerpo = cuerpo + tic(len(cuerpo))
    post = clic() if quien in 'TC' else np.zeros(0)   # la voz falsa: sin chasquido final
    linea = radio(np.concatenate([pre, cuerpo, post]))
    linea = linea + rng.standard_normal(len(linea)) * 0.012
    partes += [linea, rng.standard_normal(int(SR * 0.9)) * 0.01]
y = np.concatenate(partes)
y = y / np.abs(y).max() * 0.85
sf.write(salida, y, SR, subtype='PCM_16')
print(f'{len(y) / SR:.0f} s -> {salida}')
