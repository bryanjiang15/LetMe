"""Independent audio checks. Run from project root with .venv/bin/python backend/benchmark.py DIR."""

import hashlib
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
from engine import analyze, chords, decode, load_model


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
        output = chords(decode(f.read_bytes()).mean(0))
        annotations = json.loads(f.with_suffix(".json").read_text())[1]["data"]
        for e in annotations:
            root, _, kind = e["value"].partition(":")
            if not kind.startswith(("maj", "min", "7", "9", "11", "13")):
                excluded += e["duration"]
                continue
            label = root + ("m" if kind.startswith("min") else "")
            eligible += e["duration"]
            for p in output:
                duration = max(
                    0,
                    min(e["time"] + e["duration"], p["end"])
                    - max(e["time"], p["start"]),
                )
                covered += duration
                correct += duration * (p["label"] == label)
    print(
        f"{len(files)} guitars: {correct:.2f}s correct, {covered:.2f}s shown, {eligible:.2f}s "
        f"eligible, {excluded:.2f}s excluded. Accuracy shown {correct / max(0.001, covered):.3f}, "
        f"coverage {covered / eligible:.3f}, total {correct / eligible:.3f}"
    )


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    guitars(folder)
    model = load_model()
    code = """import {studies,studySong} from './benchmark/studies.js'
    console.log(JSON.stringify(studies.map(s=>({...s,song:studySong(s)}))))"""
    for s in json.loads(
        subprocess.check_output(["node", "--input-type=module", "-e", code])
    ):
        data = (folder / (s["id"] + ".mp3")).read_bytes()
        assert hashlib.sha256(data).hexdigest() == s["audioHash"]
        result, _ = analyze(model, decode(data))
        print(s["title"], result["pulse"], "reference", s["bpm"])
        for i, key in enumerate(["melody", "bass"], 1):
            ref = [(n["start"], n["notes"][0]) for n in s["song"]["tracks"][i]]
            notes(key, ref, result[key], s["song"]["bars"])
    voice, _ = analyze(model, decode((folder / "vocadito_1.wav").read_bytes()))
    ref = [
        (a, round(69 + 12 * np.log2(b / 440)))
        for a, b, _ in np.loadtxt(folder / "vocadito_1_notesA1.csv", delimiter=",")
    ]
    notes("Vocadito", ref, voice["melody"], [])
    assert not voice["chords"] and not voice["bass"]
