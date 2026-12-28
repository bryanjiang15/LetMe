import io
import itertools
import unittest

import numpy as np
import soundfile as sf
from engine import RATE, analyze, chords, decode, interpret, line, pulse
from harmony import segments
from rhythm import grid


def tone(pitch, seconds=1):
    t = np.arange(int(RATE * seconds)) / RATE
    phase = 2 * np.pi * 440 * 2 ** ((pitch - 69) / 12) * t
    return (0.25 * np.sin(phase) + 0.12 * np.sin(2 * phase)).astype("float32")


class AudioTest(unittest.TestCase):
    def test_decode_mono_and_reject_silence(self):
        f = io.BytesIO()
        sf.write(f, np.zeros(22050), 22050, format="WAV")
        audio = decode(f.getvalue())
        self.assertEqual(audio.shape, (2, RATE))
        with self.assertRaisesRegex(ValueError, "audible"):
            analyze(None, audio)
        self.assertEqual(line(audio[0]), [])
        self.assertEqual(
            chords(audio[0]), [{"start": 0, "end": 1, "notes": [], "label": "No chord"}]
        )
        self.assertIsNone(pulse(audio[0]))

    def test_chord_changes(self):
        seq = [(60, 64, 67), (57, 60, 64), (53, 57, 60), (55, 59, 62)]
        audio = np.concatenate([sum(tone(n, 2) for n in triad) for triad in seq])
        events = chords(audio)
        self.assertEqual([e["label"] for e in events], ["C", "Am", "F", "G"])
        for i, event in enumerate(events):
            self.assertAlmostEqual(event["start"], 2 * i, delta=0.16)

    def test_octaves_and_repeated_attacks(self):
        for bass, notes in [(True, [32, 44, 44, 35]), (False, [60, 65, 69, 69])]:
            audio = np.concatenate(
                [np.r_[tone(n, 0.4), np.zeros(RATE // 5)] for n in notes]
            )
            events = line(audio, bass)
            self.assertEqual([e["notes"][0] for e in events], notes)
            for i, event in enumerate(events):
                self.assertAlmostEqual(event["start"], 0.6 * i, delta=0.08)

    def test_weak_vocal_leakage_never_becomes_targets(self):
        x = tone(45, 4)
        y = np.zeros_like(x)
        result, stems = interpret(np.stack([x, x]), [y, x, y, x * 0.08])
        self.assertEqual(result["melody"], [])
        self.assertIn("melody", stems)
        self.assertFalse(any(e["notes"] for e in result["chords"]))

    def test_reattacks_without_long_silence_and_sustained_pitch(self):
        for bass, freq in ((False, 220), (True, 82.41)):
            t = np.arange(RATE // 2) / RATE
            for gap in (0, 0.01, 0.03, 0.06):
                env = np.clip(
                    np.minimum(t / 0.004, (0.5 - gap - t) / 0.01), 0, 1
                ) * np.exp(-4 * t)
                hit = np.sin(2 * np.pi * freq * t) * env
                events = line(np.tile(hit, 4), bass)
                np.testing.assert_allclose(
                    [e["start"] for e in events], np.arange(4) * 0.5, atol=0.05
                )
            sustained = np.sin(2 * np.pi * freq * np.arange(2 * RATE) / RATE)
            self.assertEqual(len(line(sustained, bass)), 1)

    def test_chord_timeline_with_short_final_window_and_silence(self):
        chord = sum(tone(n, 5) for n in (60, 64, 67))
        audio = np.r_[chord, np.zeros(RATE), chord[: 4 * RATE + 3]]
        events = chords(audio)
        self.assertEqual(events[0]["start"], 0)
        self.assertEqual(events[-1]["end"], len(audio) / RATE)
        self.assertTrue(
            any(not e["notes"] and e["start"] < 5.5 < e["end"] for e in events)
        )
        for left, right in itertools.pairwise(events):
            self.assertEqual(left["end"], right["start"])
            self.assertNotEqual(left["label"], right["label"])

    def test_extended_chords_and_ambiguous_frames(self):
        probs = np.zeros((108, 170))
        probs[:36, 8] = 1
        probs[36:72, 7 * 14 + 13] = 1
        probs[72:, [1, 3 * 14 + 1, 8 * 14 + 1]] = [0.4, 0.3, 0.3]
        events = segments(probs, 10, np.zeros(108, dtype=bool))
        self.assertEqual([e["label"] for e in events], ["Cmaj7", "Gsus4", "C"])
        self.assertEqual(events[0]["notes"], [48, 52, 55, 59])
        self.assertLess(events[-1]["confidence"], 0.5)
        self.assertEqual(events[-1]["end"], 10)

    def test_downbeats_reject_duplicates_and_irregular_noise(self):
        beats = np.arange(0.5, 6, 0.5)
        doubled = np.sort(np.r_[beats, beats + 0.1])
        result = grid(doubled, [0.5, 0.6, 2.5, 2.6, 4.5], 6)
        self.assertEqual(result["bpm"], 120)
        self.assertEqual(result["beats"], list(beats))
        self.assertEqual(result["downbeats"], [0.5, 2.5, 4.5])
        self.assertIsNone(grid(beats, beats, 6))
        self.assertIsNone(grid([], [], 6))

    def test_regular_pulses(self):
        for bpm in [90, 120, 144]:
            x = np.zeros(8 * RATE, dtype="f")
            for start in range(500, len(x) - 2000, round(RATE * 60 / bpm)):
                x[start : start + 2000] = np.hanning(2000) * np.sin(
                    np.arange(2000) * 0.15
                )
            self.assertAlmostEqual(pulse(x)["bpm"], bpm, delta=1.5)


if __name__ == "__main__":
    unittest.main()
