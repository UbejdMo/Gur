"""
Makes Pishpirik's sound effects (assets/sounds/*.wav) from scratch: noise and sine waves, no
recordings, so nobody else's audio is in the game. Run it again after changing a sound:

    python3 apps/client/scripts/make-sounds.py

Needs numpy and scipy. The same seed gives the same files every time.
"""

from pathlib import Path

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

RATE = 22_050
OUT = Path(__file__).resolve().parent.parent / "assets" / "sounds"
rng = np.random.default_rng(7)


def silence(seconds: float) -> np.ndarray:
    return np.zeros(int(RATE * seconds))


def band(signal: np.ndarray, low: float, high: float) -> np.ndarray:
    return sosfilt(butter(4, [low, high], btype="band", fs=RATE, output="sos"), signal)


def envelope(n: int, attack: float, decay: float) -> np.ndarray:
    """Rises over `attack` seconds, then dies away with time constant `decay`."""
    t = np.arange(n) / RATE
    rise = np.clip(t / max(attack, 1e-4), 0, 1)
    return rise * np.exp(-np.maximum(t - attack, 0) / decay)


def snap(length=0.09, low=1_800, high=6_500, decay=0.016, thud=0.35) -> np.ndarray:
    """A card hitting the cloth: a short bright crack and a soft low knock."""
    n = int(RATE * length)
    crack = band(rng.standard_normal(n), low, high) * envelope(n, 0.0015, decay)
    t = np.arange(n) / RATE
    knock = np.sin(2 * np.pi * 170 * t) * envelope(n, 0.002, 0.022) * thud
    return crack / (np.abs(crack).max() + 1e-9) + knock


def swish(length=0.32) -> np.ndarray:
    """Cards slid together across the cloth: filtered noise that swells and fades."""
    n = int(RATE * length)
    noise = rng.standard_normal(n)
    # two bands crossfaded, so the sweep brightens as the pile is pulled in
    fade = np.linspace(0, 1, n)
    sweep = band(noise, 900, 2_600) * (1 - fade) + band(noise, 2_200, 5_500) * fade
    t = np.arange(n) / RATE
    shape = np.sin(np.pi * np.clip(t / length, 0, 1)) ** 1.5
    return sweep / (np.abs(sweep).max() + 1e-9) * shape


def bell(freq: float, length: float, decay: float) -> np.ndarray:
    """A small bell: a few inharmonic partials, each dying away."""
    n = int(RATE * length)
    t = np.arange(n) / RATE
    tone = np.zeros(n)
    for ratio, gain, speed in ((1.0, 1.0, 1.0), (2.0, 0.45, 1.6), (3.01, 0.22, 2.3), (4.17, 0.1, 3.0)):
        tone += gain * np.sin(2 * np.pi * freq * ratio * t) * np.exp(-t * speed / decay)
    return tone * np.clip(t / 0.003, 0, 1)


def mix(length: float, parts: list[tuple[float, np.ndarray, float]]) -> np.ndarray:
    """Lays (start, sound, gain) parts on one track."""
    track = silence(length)
    for start, sound, gain in parts:
        i = int(RATE * start)
        j = min(len(track), i + len(sound))
        track[i:j] += sound[: j - i] * gain
    return track


def save(name: str, track: np.ndarray, peak: float) -> None:
    track = track / (np.abs(track).max() + 1e-9) * peak
    fade = min(len(track), int(RATE * 0.01))
    track[-fade:] *= np.linspace(1, 0, fade)
    wavfile.write(OUT / f"{name}.wav", RATE, (track * 32_767).astype(np.int16))


OUT.mkdir(parents=True, exist_ok=True)

# a card thrown onto the table
save("card", mix(0.12, [(0, snap(), 1.0)]), 0.55)

# a pile taken: the sweep, then the cards landing on your pile
save(
    "take",
    mix(0.5, [(0, swish(), 0.8), (0.26, snap(0.08, decay=0.012, thud=0.5), 0.6), (0.31, snap(0.08, 2_000, 6_000, 0.01, 0.4), 0.45)]),
    0.6,
)

# a pishpirik: the card's crack, then two bright bells
save(
    "pishpirik",
    mix(1.0, [(0, snap(), 0.7), (0.05, bell(1_318.5, 0.9, 0.32), 0.55), (0.16, bell(1_975.5, 0.8, 0.3), 0.5)]),
    0.7,
)

# a deal: four cards in quick succession
save(
    "deal",
    mix(0.42, [(0.075 * i, snap(0.07, 2_000 + 250 * i, 6_500, 0.011, 0.25), 0.8 - 0.08 * i) for i in range(4)]),
    0.4,
)

# a game won: a short rising arpeggio
save(
    "win",
    mix(1.5, [(0.11 * i, bell(f, 1.2, 0.45), 0.5) for i, f in enumerate((1_046.5, 1_318.5, 1_568.0, 2_093.0))]),
    0.6,
)
print("made", sorted(p.name for p in OUT.glob("*.wav")))
