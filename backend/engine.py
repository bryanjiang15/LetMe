"""Local audio analysis. The input contains audio samples only, never reference labels."""

import hashlib
import io
import itertools
from pathlib import Path

import numpy as np
import soundfile as sf
import torch
import torchaudio
from scipy import ndimage, signal

RATE = 44100
MODEL = "hdemucs_high_trained.pt"
DIGEST = "a004b2790d73ffeaa535db458a1a79b539dfdbafbccc31f275d07e632ebd7816"


def load_model():
    torch.set_num_threads(min(4, torch.get_num_threads()))
    path = Path(torch.hub.get_dir()) / "checkpoints" / MODEL
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        torch.hub.download_url_to_file(
            "https://download.pytorch.org/torchaudio/models/" + MODEL,
            str(path),
            hash_prefix=DIGEST,
        )
    if hashlib.sha256(path.read_bytes()).hexdigest() != DIGEST:
        raise RuntimeError(f"Invalid model. Remove {path} and restart.")
    model = torchaudio.models.hdemucs_high(sources=["drums", "bass", "other", "vocals"])
    model.load_state_dict(torch.load(path, map_location="cpu", weights_only=True))
    return model.eval()


def decode(data):
    with sf.SoundFile(io.BytesIO(data)) as source:
        if source.format not in ("WAV", "WAVEX", "MP3") or source.channels not in (
            1,
            2,
        ):
            raise ValueError("Use mono or stereo MP3 or WAV.")
        if (
            not 8000 <= source.samplerate <= 96000
            or not 1 <= source.frames / source.samplerate <= 600
        ):
            raise ValueError("Choose 1 second to 10 minutes at 8–96 kHz.")
        x = source.read(dtype="float32", always_2d=True).T
        if source.samplerate != RATE:
            x = signal.resample_poly(x, RATE, source.samplerate, axis=1)
    if not np.isfinite(x).all() or np.max(abs(x)) > 10:
        raise ValueError("Invalid audio samples.")
    return np.broadcast_to(x, (2, x.shape[-1])).copy()


@torch.inference_mode()
def separate(model, audio, check=lambda msg: None):
    # Overlap adjacent chunks and crossfade the estimated sources at each seam.
    length = audio.shape[1]
    width, overlap = 8 * RATE, RATE
    output = np.zeros((4, length), dtype=np.float32)
    fade = np.linspace(0, 1, overlap, dtype=np.float32)
    for start in range(0, length, width - overlap):
        check(f"Separating audio · {round(100 * start / length)}%")
        end = min(start + width, length)
        chunk = torch.from_numpy(audio[:, start:end])
        ref = chunk.mean(0)
        scale = ref.std().clamp(min=1e-5)
        if scale > 1e-5:
            normalized = (chunk - ref.mean()) / scale
            padded = torch.nn.functional.pad(normalized, (0, width - chunk.size(1)))
            stems = (
                model(padded[None])[0].mean(1).numpy()[:, : end - start] * scale.item()
            )
            if start:
                stems[:, :overlap] *= fade
            if end < length:
                stems[:, -overlap:] *= 1 - fade
            output[:, start:end] += stems
        if end == length:
            break
    return output


def spectrum(x, low, high, hop, seconds):
    """Aggregate interpolated spectral peaks in equal-tempered semitone bins."""
    fs = RATE // 5
    y = signal.resample_poly(x, 1, 5)
    size = round(fs * seconds)
    frames = np.lib.stride_tricks.sliding_window_view(np.pad(y, size // 2), size)[::hop]
    window = np.hanning(size).astype("f")
    out = np.zeros((len(frames), high - low + 1))
    for start in range(0, len(frames), 256):
        part = frames[start : start + 256]
        amp = np.abs(np.fft.rfft(part * window, 4096))[:, :950]
        i, k = np.where(
            (amp[:, 1:-1] > amp[:, :-2])
            & (amp[:, 1:-1] >= amp[:, 2:])
            & (amp[:, 1:-1] > 0.045 * amp.max(1, keepdims=True))
        )
        k += 1
        a, b, c = amp[i, k - 1], amp[i, k], amp[i, k + 1]
        freq = (k + 0.5 * (a - c) / (a - 2 * b + c)) * fs / 4096
        note = np.rint(69 + 12 * np.log2(freq / 440)).astype(int)
        take = (note >= low) & (note <= high)
        np.add.at(out, (start + i[take], note[take] - low), b[take])
    return out


def runs(labels, step, minimum, end):
    bounds = np.r_[0, np.flatnonzero(np.diff(labels)) + 1, len(labels)]
    for i, j in itertools.pairwise(bounds):
        stop = min(j * step, end)
        if labels[i] >= 0 and stop - i * step >= minimum:
            yield round(i * step, 4), round(stop, 4), int(labels[i])


def line(x, bass=False):
    # Normalized autocorrelation. Prefer the shortest strong period to avoid
    # octave errors from overtones. Reject noisy frames and isolated blips.
    fs, hop = 8820, 176
    y = signal.resample_poly(x, 1, 5)
    low, high = (29, 280) if bass else (78, 1050)
    y = signal.sosfilt(
        signal.butter(3, [low * 0.8, high * 2], fs=fs, btype="bandpass", output="sos"),
        y,
    )
    size = 1200 if bass else 704
    frames = np.lib.stride_tricks.sliding_window_view(np.pad(y, size // 2), size)[::hop]
    energy = np.concatenate(
        [np.std(frames[i : i + 256], axis=1) for i in range(0, len(frames), 256)]
    )
    gate = max(1e-5, np.percentile(energy, 98) * 0.09)
    labels = np.full(len(frames), -1)
    for offset in range(0, len(frames), 256):
        block = frames[offset : offset + 256]
        ac = np.fft.irfft(abs(np.fft.rfft(block, size * 2)) ** 2)[
            :, : int(fs / low) + 2
        ]
        power = np.cumsum(np.pad(block**2, ((0, 0), (1, 0))), axis=1)
        k = np.arange(ac.shape[1])
        ac *= 2 / (power[:, -1:] - power[:, k] + power[:, size - k] + 1e-12)
        peaks = (ac[:, 1:-1] > ac[:, :-2]) & (ac[:, 1:-1] >= ac[:, 2:])
        peaks[:, : int(fs / high) - 1] = False
        vals = ac[:, 1:-1] * peaks
        cutoff = np.maximum(vals.max(axis=1, keepdims=True) * 0.91, 0.66)
        valid = vals >= cutoff
        i = np.where(valid.any(1) & (energy[offset : offset + len(block)] > gate))[0]
        lag = valid[i].argmax(1) + 1
        l, c, r = ac[i, lag - 1], ac[i, lag], ac[i, lag + 1]
        period = lag + 0.5 * (l - r) / (l - 2 * c + r)
        labels[offset + i] = np.rint(69 + 12 * np.log2(fs / period / 440))
    labels = ndimage.median_filter(labels, size=5)
    return [
        {"start": a, "end": b, "notes": [n]}
        for a, b, n in runs(labels, hop / fs, 0.095, len(x) / RATE)
    ]


NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
TRIADS = [[r, (r + t) % 12, (r + 7) % 12] for t in (4, 3) for r in range(12)]


def chords(x):
    peaks = spectrum(x, 24, 95, 441, 0.22)
    peaks[:, :12] *= 0.65
    chroma = np.sqrt(peaks.reshape(-1, 6, 12).sum(1))
    power = chroma.max(axis=1)
    if power.max() < 0.03:
        return []
    chroma /= np.maximum(power[:, None], 0.01)
    smooth = ndimage.gaussian_filter1d(chroma, 6, axis=0)
    roles = smooth[:, TRIADS]
    scores = roles @ [1.15, 1, 0.85] + 0.45 * roles.min(2)
    # A short-lived alternative must collect enough evidence to change harmony.
    best = scores[0].copy()
    back = []
    for frame in scores[1:]:
        leader = best.argmax()
        switch = best[leader] - 2.2
        back.append(np.where(best >= switch, np.arange(24), leader))
        best = frame + np.maximum(best, switch)
    labels = np.empty(len(scores), dtype=int)
    labels[-1] = best.argmax()
    for j in range(len(back) - 1, -1, -1):
        labels[j] = back[j][labels[j + 1]]
    labels[(power < np.percentile(power, 98) * 0.08) | (scores.max(1) < 1.35)] = -1
    labels = ndimage.median_filter(labels, size=5)
    events = []
    for a, b, i in runs(labels, 0.05, 0.28, len(x) / RATE):
        region = scores[round(a * 20) : round(b * 20)]
        margin = region[:, i] - np.max(np.delete(region, i, axis=1), axis=1)
        if margin.mean() < 0.23:
            continue
        root = i % 12
        notes = [48 + root, 48 + root + (3 if i >= 12 else 4), 55 + root]
        events.append(
            {
                "start": a,
                "end": b,
                "notes": notes,
                "label": NAMES[root] + ("m" if i >= 12 else ""),
            }
        )
    return events


def pulse(x):
    """Estimate the dominant pulse and its phase. No claim of downbeat detection."""
    if len(x) < RATE * 4:
        return None
    y = signal.resample_poly(x[: RATE * 90], 1, 3)
    frames = np.lib.stride_tricks.sliding_window_view(y, 1024)[::147]
    spec = np.abs(np.fft.rfft(frames * np.hanning(1024)))
    flux = np.maximum(np.diff(np.sqrt(spec), axis=0), 0).sum(1)
    onset = np.maximum(0, flux - ndimage.uniform_filter1d(flux, 25))
    if onset.max() < 1e-5:
        return None
    corr = signal.correlate(onset, onset, mode="full", method="fft")[len(onset) - 1 :]
    peaks = signal.find_peaks(corr)[0]
    options = peaks[(peaks >= 33) & (peaks <= 90)]
    if not len(options):
        return None
    # Reward a recurring pulse across multiple beats, including syncopations.
    multiples = min(8, (len(corr) - 4) // 90)
    strength = ndimage.maximum_filter1d(corr, 7)[
        options[:, None] * np.arange(1, multiples + 1)
    ].mean(axis=1)
    prior = np.exp(-0.5 * (np.log2(options / 50) / 0.72) ** 2)
    lag = options[np.argmax(strength * prior)]
    if corr[lag] + 0.5 * corr[2 * lag] < 0.38 * corr[0]:
        return None
    # Refine over several beats to avoid cumulative rounding drift.
    span = multiples * lag
    local = corr[span - 6 : span + 7]
    period = (
        (span - 6 + local.argmax()) / multiples if local.max() > 0.1 * corr[0] else lag
    )
    phase = np.angle(
        np.sum(onset * np.exp(2j * np.pi * np.arange(len(onset)) / period))
    )
    return {
        "bpm": round(float(6000 / period), 2),
        "offset": float((phase / (2 * np.pi) * period + 3.5) % period / 100),
    }


def interpret(audio, separated):
    _drums, bass, other, voice = separated
    mix = audio.mean(axis=0)
    level = max(1e-6, np.std(mix))
    result, stems = {}, {}
    for key, x, gate in [("bass", bass, 0.06), ("melody", voice, 0.18)]:
        if np.std(x) >= level * 0.035:
            stems[key] = x
        # A weak vocal estimate often contains accompaniment leakage.
        result[key] = line(x, key == "bass") if np.std(x) >= level * gate else []
    result["chords"] = chords(mix) if np.std(other) >= 0.12 * level else []
    if np.std(other) >= 0.035 * level:
        stems["chords"] = other + bass
    result["pulse"] = pulse(mix)
    return result, stems


def analyze(model, audio, report=lambda msg: None):
    if np.std(audio) < 1e-5:
        raise ValueError("No audible signal. Try another recording.")
    separated = separate(model, audio, report)
    report("Finding bass, melody, chords and pulse…")
    return interpret(audio, separated)
