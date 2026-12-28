"""Independent audio checks. Run from project root with .venv/bin/python backend/benchmark.py DIR."""

import hashlib
import itertools
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
from engine import RATE, analyze, chords, decode, load_model
from rhythm import track


def notes(name, reference, predictions, bars):
    est = [(float(p["start"]), p["notes"][0]) for p in predictions]
    print(name, len(reference), "reference,", len(est), "estimated")
    for tol in (0.05, 0.1):
        pool = est.copy()
        hits = 0
        for onset, pitch in sorted(reference):
            for note in pool:
                if abs(onset - note[0]) <= tol and pitch == note[1]:
                    hits += 1
                    pool.remove(note)
                    break
        print(
            f"  {tol * 1000:g}ms: {hits} hits, precision {hits / max(1, len(est)):.3f}, "
            f"recall {hits / len(reference):.3f}, F1 {2 * hits / (len(reference) + len(est)):.3f}"
        )
    exact = required = false = 0
    for bar in bars:

        def sequence(rows, bar=bar):
            return [n for t, n in sorted(rows) if bar["start"] <= t < bar["end"]]

        expected, actual = sequence(reference), sequence(est)
        if expected:
            required += 1
            exact += expected == actual
        else:
            false += bool(actual)
    if required:
        print(
            f"  {exact}/{required} exact pitch sequences, {false} false windows in rests"
        )


def guitars(folder):
    correct = covered = eligible = excluded = 0
    files = sorted(folder.glob("*_comp_mic.wav"))
    if not files:
        raise ValueError("Missing GuitarSet recordings")
    for f in files:
        # Evaluate the chord stage directly, without using note or beat labels.
        x = decode(f.read_bytes()).mean(0)
        output = chords(x)
        assert output[0]["start"] == 0 and output[-1]["end"] == len(x) / RATE
        assert all(a["end"] == b["start"] for a, b in itertools.pairwise(output))
        annotations = json.loads(f.with_suffix(".json").read_text())[1]["data"]
        for e in annotations:
            root, _, kind = e["value"].partition(":")
            if not kind.startswith(("maj", "min", "7", "9", "11", "13")):
                excluded += e["duration"]
                continue
            label = root + ("m" if kind.startswith("min") else "")
            eligible += e["duration"]
            for p in output:
                if not p["notes"]:
                    continue
                duration = max(
                    0,
                    min(e["time"] + e["duration"], p["end"])
                    - max(e["time"], p["start"]),
                )
                covered += duration
                correct += duration * (p["family"] == label)
    print(
        f"{len(files)} guitars: {correct:.2f}s correct, {covered:.2f}s shown, {eligible:.2f}s "
        f"eligible, {excluded:.2f}s excluded. Accuracy shown {correct / max(0.001, covered):.3f}, "
        f"coverage {covered / eligible:.3f}, total {correct / eligible:.3f}"
    )


def timing(folder):
    """One-to-one matching against GuitarSet's beat position annotations."""
    totals = np.zeros((2, 3), dtype=int)
    labels = sorted(folder.glob("*_comp_mic.beats"))
    if not labels:
        print("Regenerate the reference directory for the beat benchmark.")
        return
    for path in labels:
        audio = decode(path.with_suffix(".wav").read_bytes()).mean(0)
        result = track(audio) or {}
        events = json.loads(path.read_text())
        for i, name in enumerate(("beats", "downbeats")):
            ref = [e["time"] for e in events if not i or e["value"]["position"] == 1]
            pool = list(result.get(name, []))
            count = len(pool)
            for t in ref:
                if not pool:
                    break
                nearest = min(pool, key=lambda x, t=t: abs(x - t))
                if abs(nearest - t) <= 0.07:
                    pool.remove(nearest)
            hits = count - len(pool)
            totals[i] += [hits, len(ref), count]
            print(path.stem, name, hits, len(ref), count)
    for name, (hits, ref, count) in zip(("beats", "downbeats"), totals):
        print(
            f"{name} within 70 ms: {hits}/{ref} matches, {count} estimated, F1 {2 * hits / (ref + count):.3f}"
        )


def electronic(model):
    """Probe a non-vocal synth lead, rearticulated bass, chord pad and kick."""
    roots = [38, 34, 41, 36]
    lead = [69, 69, 72, 74, 70, 74, 77, 74, 72, 69, 69, 65, 67, 72, 76, 72]
    t = np.arange(RATE // 2) / RATE
    envelope = np.clip(np.minimum(t / 0.003, (0.47 - t) / 0.04), 0, 1)

    def osc(n):
        theta = 2 * np.pi * 440 * 2 ** ((n - 69) / 12) * t
        return np.sin(theta) + 0.45 * np.sin(theta * 2) + 0.24 * np.sin(theta * 3)

    def beat(i):
        root = roots[i // 4]
        pad = sum(osc(root + 12 + d) for d in (0, 3 if root == 38 else 4, 7))
        kick = np.sin(2 * np.pi * (50 * t - 7 * np.exp(-16 * t))) * np.exp(-18 * t)
        return 0.22 * kick + envelope * (
            0.16 * osc(root) + 0.12 * osc(lead[i]) + 0.05 * pad
        )

    x = np.concatenate([beat(i) for i in range(16)]).astype("float32")
    result, _ = analyze(model, np.stack([x, x]))
    print("Synth chords (reference Dm A# F C)", [e["label"] for e in result["chords"]])
    bars = [{"start": 2 * i, "end": 2 * i + 2} for i in range(4)]
    starts = np.arange(16) * 0.5
    notes("Synth lead", list(zip(starts, lead)), result["melody"], bars)
    notes("Synth bass", list(zip(starts, np.repeat(roots, 4))), result["bass"], bars)


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    guitars(folder)
    timing(folder)
    model = load_model()
    code = """import {studies,studySong} from './benchmark/studies.js'
    console.log(JSON.stringify(studies.map(s=>({...s,song:studySong(s)}))))"""
    for s in json.loads(
        subprocess.check_output(["node", "--input-type=module", "-e", code])
    ):
        data = (folder / (s["id"] + ".mp3")).read_bytes()
        assert hashlib.sha256(data).hexdigest() == s["audioHash"]
        result, _ = analyze(model, decode(data))
        rhythm = result["pulse"] or {}
        print(
            s["title"],
            rhythm.get("bpm"),
            "reference",
            s["bpm"],
            "first downbeats",
            rhythm.get("downbeats", [])[:3],
        )
        actual = rhythm.get("downbeats", [])
        reference = [bar["start"] for bar in s["song"]["bars"] if not bar.get("pickup")]
        matches = sum(any(abs(t - a) <= 0.07 for a in actual) for t in reference)
        print(f"  {matches}/{len(reference)} reference bar starts within 70 ms")
        for i, key in enumerate(["melody", "bass"], 1):
            ref = [(n["start"], n["notes"][0]) for n in s["song"]["tracks"][i]]
            notes(key, ref, result[key], s["song"]["bars"])
    voice, _ = analyze(model, decode((folder / "vocadito_1.wav").read_bytes()))
    ref = [
        (a, round(69 + 12 * np.log2(b / 440)))
        for a, b, _ in np.loadtxt(folder / "vocadito_1_notesA1.csv", delimiter=",")
    ]
    notes("Vocadito", ref, voice["melody"], [])
    assert not any(e["notes"] for e in voice["chords"]) and not voice["bass"]
    electronic(model)
