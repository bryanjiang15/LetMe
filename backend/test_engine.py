import io
import unittest

import numpy as np
import soundfile as sf
from engine import RATE, analyze, chords, decode, interpret, line, pulse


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
        self.assertEqual(chords(audio[0]), [])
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
        self.assertEqual(result["chords"], [])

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
