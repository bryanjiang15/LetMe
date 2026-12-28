"""CPU inference for Park et al.'s BTC large-vocabulary chord checkpoint."""

import itertools
from functools import lru_cache

import librosa
import numpy as np
import torch
import torch.nn.functional as F
from models import checkpoint
from scipy.ndimage import gaussian_filter1d

URL = "https://raw.githubusercontent.com/jayg996/BTC-ISMIR19/master/test/btc_model_large_voca.pt"
DIGEST = "1673d23f8f9a55ae7f9e8b80a51da616debb22675b8d8b67ea6ce0ef37b0ab51"
RATE = 22050
WINDOW = 10
STEPS = 108
NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
# Checkpoint order within each root. The last two outputs are unknown and N.
QUALITIES = [
    ("m", (0, 3, 7)),
    ("", (0, 4, 7)),
    ("dim", (0, 3, 6)),
    ("aug", (0, 4, 8)),
    ("m6", (0, 3, 7, 9)),
    ("6", (0, 4, 7, 9)),
    ("m7", (0, 3, 7, 10)),
    ("mMaj7", (0, 3, 7, 11)),
    ("maj7", (0, 4, 7, 11)),
    ("7", (0, 4, 7, 10)),
    ("dim7", (0, 3, 6, 9)),
    ("m7♭5", (0, 3, 6, 10)),
    ("sus2", (0, 2, 7)),
    ("sus4", (0, 5, 7)),
]
FAMILIES = ((1, 5, 8, 9), (0, 4, 6, 7))


@lru_cache(maxsize=1)
def load_chords():
    path = checkpoint(URL, DIGEST)
    # The checkpoint stores two normalization constants as NumPy scalars.
    with torch.serialization.safe_globals(
        [
            (np._core.multiarray.scalar, "numpy.core.multiarray.scalar"),
            np.dtype,
            np.dtypes.Float64DType,
            np.dtypes.Float32DType,
        ]
    ):
        return torch.load(path, map_location="cpu", weights_only=True)


@torch.inference_mode()
def predict(features, weights):
    """Run the two directional attention paths for each 10-second window."""

    def linear(x, key):
        return F.linear(x, weights[key + ".weight"], weights.get(key + ".bias"))

    def norm(x, key):
        # BTC used sample standard deviation and added epsilon after the sqrt.
        centered = x - x.mean(-1, keepdim=True)
        return (
            weights[key + ".gamma"] * centered / (x.std(-1, keepdim=True) + 1e-6)
            + weights[key + ".beta"]
        )

    def block(x, key, mask):
        source = norm(x, key + "layer_norm_mha")
        attention = key + "multi_head_attention."
        q, k, v = [
            linear(source, attention + name + "_linear")
            .unflatten(-1, (4, 32))
            .transpose(1, 2)
            for name in ("query", "key", "value")
        ]
        context = F.scaled_dot_product_attention(q, k, v, attn_mask=mask)
        x = x + linear(context.transpose(1, 2).flatten(2), attention + "output_linear")
        y = norm(x, key + "layer_norm_ffn").transpose(1, 2)
        for index in range(2):
            layer = key + f"positionwise_convolution.layers.{index}.conv"
            y = F.conv1d(
                y, weights[layer + ".weight"], weights[layer + ".bias"], padding=1
            ).relu()
        return x + y.transpose(1, 2)

    prefix = "self_attn_layers."
    angles = np.arange(STEPS)[:, None] * np.geomspace(1, 1e-4, 64)
    timing = torch.from_numpy(np.column_stack((np.sin(angles), np.cos(angles)))).float()
    x = linear(features, prefix + "embedding_proj") + timing
    past = torch.ones(STEPS, STEPS, dtype=torch.bool).tril()
    for i in range(8):
        key = prefix + f"self_attn_layers.{i}."
        left = block(x, key + "attn_block.", past)
        right = block(x, key + "backward_attn_block.", past.T)
        x = linear(torch.cat((left, right), dim=-1), key + "linear")
    x = norm(x, prefix + "layer_norm")
    return linear(x, "output_layer.output_projection").softmax(-1)


def probabilities(x):
    model = load_chords()
    y = librosa.resample(x, orig_sr=44100, target_sr=RATE)
    width = RATE * WINDOW
    # Pad very short tails before CQT, then exclude all padding from decoding.
    count = int(np.ceil(len(x) * STEPS / (44100 * WINDOW)))
    chunks = []
    for start in range(0, len(y), width):
        samples = y[start : start + width]
        frame_count = 1 + len(samples) // 2048
        if len(samples) < 2 * RATE:
            samples = np.pad(samples, (0, 2 * RATE - len(samples)))
        cqt = librosa.cqt(
            samples, sr=RATE, hop_length=2048, n_bins=144, bins_per_octave=24
        )
        chunks.append(np.log(np.abs(cqt.T[:frame_count]) + 1e-6))
    features = (np.concatenate(chunks) - float(model["mean"])) / float(model["std"])
    frames = np.pad(features, ((0, -len(features) % STEPS), (0, 0)))
    windows = torch.from_numpy(frames).float().reshape(-1, STEPS, 144)
    return predict(windows, model["model"]).reshape(-1, 170)[:count].numpy()


def no_chord(start, end):
    return {"start": start, "end": end, "label": "No chord", "notes": []}


def segments(probs, duration, silent):
    # Pool harmonically compatible votes before picking the root and third.
    by_root = probs[:, :168].reshape(-1, 12, 14)
    votes = [by_root[:, :, family].sum(2) for family in FAMILIES]
    # Keep suspended, diminished and augmented shapes when they dominate.
    special = (2, 3, 10, 11, 12, 13)
    shapes = by_root[:, :, special].reshape(len(probs), -1)
    scores = gaussian_filter1d(
        np.column_stack([*votes, probs[:, 169], shapes]), 1.5, axis=0
    )
    labels = scores.argmax(1)
    labels[silent | (scores.max(1) == 0)] = 24

    def boundaries():
        return np.r_[0, np.flatnonzero(np.diff(labels)) + 1, len(labels)]

    # Reassign fleeting alternatives to the better-supported neighbour.
    # Never erase an explicit no-chord interval or leave an uncovered frame.
    bounds = boundaries()
    for i, j in itertools.pairwise(bounds):
        if j - i >= 3 or labels[i] == 24:
            continue
        adjacent = [
            labels[k] for k in (i - 1, j) if 0 <= k < len(labels) and labels[k] != 24
        ]
        if adjacent:
            labels[i:j] = max(adjacent, key=lambda n: scores[i:j, n].sum())

    bounds = boundaries()
    events = []
    for i, j in itertools.pairwise(bounds):
        start = float(i * WINDOW / STEPS)
        end = duration if j == len(labels) else float(j * WINDOW / STEPS)
        label = labels[i]
        if label == 24:
            events.append(no_chord(start, end))
            continue
        if label > 24:
            root, index = divmod(int(label) - 25, len(special))
            best = special[index]
            simple = NAMES[root] + QUALITIES[best][0]
        else:
            family, root = divmod(int(label), 12)
            simple = NAMES[root] + ("m" if family else "")
            choices = FAMILIES[family]
            quality = by_root[i:j, root].mean(0)
            best = max(choices, key=quality.__getitem__)
            if quality[best] < 0.45:
                best = choices[0]
        suffix, intervals = QUALITIES[best]
        events.append(
            {
                "start": start,
                "end": end,
                "label": NAMES[root] + suffix,
                "family": simple,
                "notes": [48 + root + step for step in intervals],
                "confidence": round(float(scores[i:j, label].mean()), 4),
            }
        )
    return events


def chords(x):
    duration = len(x) / 44100
    if np.std(x) < 1e-5:
        return [no_chord(0, duration)]
    probs = probabilities(x)
    starts = np.arange(len(probs)) * 44100 * WINDOW // STEPS
    peak = np.maximum.reduceat(np.abs(x), starts)
    return segments(probs, duration, peak < 1e-5)
