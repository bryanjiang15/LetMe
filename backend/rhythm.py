"""Track local beat and downbeat positions, independently of the chord clock."""

from functools import lru_cache

import numpy as np
from beat_this.inference import Audio2Beats
from models import checkpoint


@lru_cache(maxsize=1)
def load_beats():
    path = checkpoint(
        "https://cloud.cp.jku.at/public.php/dav/files/7ik4RrBKTS273gp/final0.ckpt",
        "8c328b45f59d8dd3dff219253ff6a8d6482be57d0133a29140e2febbf8eb8331",
        "beat-this-final0.ckpt",
    )
    return Audio2Beats(str(path))


def grid(beats, downbeats, duration):
    # Merge double triggers (e.g. two attacks 100 ms apart on the same beat).
    times, starts = [], []
    downbeats = set(downbeats)
    for t in beats:
        if not 0 <= t < duration:
            continue
        if not times or t - times[-1] >= 0.15:
            times.append(float(t))
        if t in downbeats and (not starts or starts[-1] != len(times) - 1):
            starts.append(len(times) - 1)
    if len(times) < 6 or len(starts) < 2:
        return None
    gaps = np.diff(times)
    period = np.median(gaps)
    if not 0.18 <= period <= 1.5 or np.mean(abs(gaps - period) < period * 0.25) < 0.75:
        return None
    counts = np.diff(starts)
    if np.mean((counts >= 2) & (counts <= 8)) < 0.8:
        return None
    # Reject partial beat runs. Don't stretch the last beat over a long break.
    if max(times[0], duration - times[-1], max(gaps)) > 4 * period:
        return None
    if times[0] < 0.05:
        times[0] = 0.0
    down = [times[i] for i in starts if duration - times[i] > period / 2]
    if len(down) < 2:
        return None
    return {
        "bpm": round(60 * (len(times) - 1) / (times[-1] - times[0]), 2),
        "offset": down[0],
        "beats": times,
        "downbeats": down,
    }


def track(x):
    if len(x) < 4 * 44100:
        return None
    beats, downbeats = load_beats()(x, 44100)
    return grid(beats, downbeats, len(x) / 44100)
