"""Rebuild the level-specific percussion and challenge cues with NumPy, SciPy and FFmpeg.
Run from the repo root with the folder containing Jackpot 80s 2.mp3 through 5.mp3.
"""
import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy import ndimage, signal

RATE = 44100
# Track, opening percussion landing, victory downbeat, next phrase (four bars later).
MARKERS = [
    (2, 82.465, 191.550, 198.804),
    (3, 81.877, 176.457, 183.712),
    (4, 81.017, 176.056, 183.342),
    (5, 82.725, 184.550, 191.538),
]


def percussion(audio):
    # Mask sustained notes in both channels together so the opening's melody stays clear.
    window = dict(fs=RATE, nperseg=2048, noverlap=1792)
    _, _, spectrum = signal.stft(audio.T, **window)
    magnitude = np.abs(spectrum).mean(axis=0)
    notes = ndimage.median_filter(magnitude, size=(1, 35))
    hits = ndimage.median_filter(magnitude, size=(19, 1))
    mask = hits**2 / ((1.8 * notes)**2 + hits**2 + 1e-10)
    _, isolated = signal.istft(spectrum * mask, **window)
    return isolated.T[:len(audio)]


def write(path, samples, fade):
    data = samples.copy()
    n = round(RATE * fade)
    data[:130] *= np.linspace(0, 1, 130)[:, None]
    data[-n:] *= (0.5 + 0.5 * np.cos(np.linspace(0, np.pi, n)))[:, None]
    subprocess.run([
        'ffmpeg', '-loglevel', 'error', '-y', '-f', 'f32le', '-ar', str(RATE),
        '-ac', '2', '-i', '-', '-codec:a', 'libmp3lame', '-b:a', '192k', str(path),
    ], input=data.astype('float32').tobytes(), check=True)


def extract(directory, track, rhythm, downbeat, phrase):
    source = directory / f'Jackpot 80s {track}.mp3'
    target = Path('src/assets/jackpot') / str(track)
    raw = subprocess.check_output([
        'ffmpeg', '-loglevel', 'error', '-i', str(source), '-f', 'f32le',
        '-ar', str(RATE), '-ac', '2', '-',
    ])
    audio = np.frombuffer(raw, dtype='float32').reshape(-1, 2)
    # Pad the analysis window so a transient at either edge has full context.
    a, b = round((rhythm - 3.614) * RATE), round((rhythm + 0.392) * RATE)
    pad = RATE // 4
    hits = percussion(audio[a-pad:b+pad])[pad:-pad]
    write(target / 'rhythm.mp3', np.tanh(hits * 0.112 / np.sqrt(np.mean(hits**2))), 0.29)

    # Keep the same samples on both sides of the reveal, including the attack and decay.
    hit = round(downbeat * RATE)
    end = round(phrase * RATE)
    take = audio[hit-203168:end+round(0.40 * RATE)]
    gain = min(0.134 / np.sqrt(np.mean(take**2)), 0.96 / np.max(np.abs(take)))
    write(target / 'drums.mp3', take[:203168+round(0.357 * RATE)] * gain, 0.29)
    write(target / 'victory.mp3', take[203168:] * gain, 0.40)


if __name__ == '__main__':
    for markers in MARKERS:
        extract(Path(sys.argv[1]), *markers)
