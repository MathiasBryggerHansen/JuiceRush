"""Prepare the cue sheet once per distinct MP3. Never imported by the game."""
import hashlib
import json
import subprocess
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
SOURCES = ROOT / "src/assets/jackpot"
SHEET = ROOT / "src/audio/cues.json"
RATE = 12000


def tempo(samples):
    # Compare energy attacks at 5 ms intervals. Include high frequencies
    # so a sustained bass note doesn't obscure a snare or closed hi-hat.
    frames = samples[: len(samples) // 60 * 60]
    bands = np.stack((frames, np.diff(frames, prepend=0))).reshape(2, -1, 60)
    envelope = np.sqrt((bands ** 2).mean(axis=-1))
    attacks = np.maximum(0, envelope[:, 2:] - envelope[:, :-2])
    attacks /= attacks.mean(axis=1, keepdims=True) + 1e-6
    pulse = np.convolve(attacks.mean(axis=0), np.hanning(8))
    pulse -= np.convolve(pulse, np.ones(24) / 24, mode="same")
    # Score the pulse and its next three repeats. A mild tempo preference
    # resolves close half-time and double-time candidates for this soundtrack.
    lags = np.arange(min(len(pulse), 650))
    corr = np.array([pulse[i:] @ pulse[:len(pulse)-i] for i in lags])
    bpm = np.arange(76, 181, 0.125)
    score = sum(np.interp(12000 * n / bpm, lags, corr, right=0) for n in range(1, 5))
    score *= 1 - 0.2 * abs(bpm - 132) / 50
    best = score.argmax()
    runner_up = score[abs(bpm - bpm[best]) > 4].max()
    uncertain = score[best] < 0.65 * corr[0] or runner_up >= 0.94 * score[best]
    return float(bpm[best]), uncertain


def accents(samples, data):
    # Compare energy attacks across bass, low mids, presence and high percussion.
    # A half-beat grid includes syncopated hits that a BPM alone would miss.
    frames = np.lib.stride_tricks.sliding_window_view(samples, 480)[::36]
    spectrum = np.abs(np.fft.rfft(frames * np.hanning(480)))
    bands = [(1, 6), (6, 26), (26, 88), (88, 240)]
    energy = np.stack([np.linalg.norm(spectrum[:, a:b], axis=1) for a, b in bands], axis=1)
    attacks = np.maximum(0, energy[8:] - energy[:-8])
    weight = (attacks / (energy.max(axis=0) + 1e-6)) @ [1, 1, .55, .4]
    # Subtract half the difference window so the marker is at the attack.
    times = (np.arange(len(weight)) * 36 + 240 + 4 * 36) / RATE
    scale = np.percentile(weight, 99) + 1e-6
    marks = []
    step = 30 / data["bpm"]
    for i in range(1, data["handoff"] * 2):
        window = np.flatnonzero(abs(times - data["firstBeat"] - i * step) < min(.055, step * .25))
        if not len(window):
            continue
        k = window[weight[window].argmax()]
        strength = round(min(1.0, float(weight[k] / scale)), 2)
        if strength >= .36:
            marks.append([round(float(times[k]), 3), strength])
    return marks


def decode(path):
    raw = subprocess.check_output([
        "ffmpeg", "-v", "error", "-i", str(path), "-ac", "1",
        "-ar", str(RATE), "-f", "f32le", "pipe:1",
    ])
    samples = np.frombuffer(raw, dtype="<f4")
    if len(samples) < RATE or abs(samples).max() < 1e-5:
        raise ValueError(f"{path} has too little signal for a beat estimate")
    return samples


def measure(path, samples):
    bpm, review = tempo(samples[:32 * RATE])
    seconds = len(samples) / RATE
    data = {"bpm": bpm}
    if path.stem in ("waiting", "legendary"):
        # These edits are whole bars. Use the exact decoded duration.
        bars = max(1, round(seconds * bpm / 240))
        data.update(beats=4 * bars, bpm=round(240 * bars / seconds, 6))
    if path.stem == "bonus":
        # Estimate the downbeat after any leading silence and the beginning
        # of the recorded tail. These editable markers are in seconds and beats.
        energy = (samples[:len(samples)//240*240].reshape(-1, 240) ** 2).mean(axis=1)
        active = np.flatnonzero(energy > np.percentile(energy, 85) * 0.15)
        first = int(active[0])
        data["firstBeat"] = first / 50
        # Enter on the last strong beat before the level drops.
        data["handoff"] = max(2, 2 * int((int(active[-1]) + 1 - first) * bpm / 6000))
    if review:
        data["review"] = True
    return data


def main():
    old = json.loads(SHEET.read_text(encoding="utf-8")) if SHEET.exists() else {}
    cache = {item["id"]: item.copy() for item in old.values()}
    sheet = {}
    measured = 0
    for path in sorted(SOURCES.rglob("*.mp3")):
        key = path.relative_to(SOURCES).as_posix()
        identity = hashlib.sha256(path.read_bytes()).hexdigest()[:20]
        item = cache.get(identity)
        if item is None or (path.stem == "bonus" and "accents" not in item):
            samples = decode(path)
            if item is None:
                item = {"id": identity, **measure(path, samples)}
            if path.stem == "bonus":
                item["accents"] = accents(samples, item)
            cache[identity] = item
            measured += 1
        sheet[key] = item
        if item.get("review"):
            print(f"Check estimated tempo for {key} ({item['bpm']} BPM)")
    if sheet != old:
        rows = [f"  {json.dumps(key)}: {json.dumps(item)}" for key, item in sheet.items()]
        SHEET.write_text("{\n" + ",\n".join(rows) + "\n}\n", encoding="utf-8")
    print(f"{measured} measured, {len(sheet) - measured} reused")


if __name__ == "__main__":
    main()
