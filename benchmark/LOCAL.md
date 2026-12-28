# Local analysis checks

The local player keeps estimates ungraded. The tests below measure how well audio analysis recovers an independent target. Passing the separate reference MIDI replay tests only shows that the player can reproduce known notes.

## Bass and melody

The model receives decoded audio without filenames or reference notes. HDemucs separates four sources in overlapping eight-second windows. Normalized autocorrelation estimates one pitch per frame from bass and vocal audio. Low-energy and short detections are discarded. The pitch tracker cannot represent harmonized voices on a single stem.

A hit requires the exact MIDI pitch including octave, with an onset within 100 ms, matched once. F1 combines precision and recall. The stricter 50 ms F1 is included because timing errors matter when looping. These checks do not score note endings.

| Recording and part | Reference | Suggested | Hits | F1 at 100 ms | F1 at 50 ms | Exact reference windows |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Fireflies bass | 35 | 48 | 34 | 81.9% | 77.1% | 10/17 |
| Toxic bass | 35 | 27 | 25 | 80.6% | 67.7% | 3/10 |
| Fireflies melody | 98 | 0 | 0 | 0% | 0% | 0/15 |
| Toxic melody | 23 | 14 | 14 | 75.7% | 37.8% | 2/7 |
| Vocadito 1 solo voice | 59 | 66 | 46 | 73.6% | 57.6% | No bar labels |

The two [MulTTiPop previews](RECORDINGS.md) are synthesized arrangements. These and the [Vocadito sample](https://github.com/mir-dataset-loaders/mirdata/tree/master/tests/resources/mir_datasets/vocadito) were used during development. They are a small regression set. General performance on studio recordings and electronic leads remains unverified.

Exact windows require the whole ordered sequence of pitches in each nonempty reference window. They use the annotated grid to isolate pitch errors. There were no extra sequences in empty reference windows. The Fireflies vocal stem was too weak relative to the mix, so the app offers isolated listening and withholds its melody. The solo voice produced no bass or chord suggestions. Pulse estimates were 90.06 and 142.86 BPM against 90 and 143, respectively. The solo recording had no accepted pulse.

## Chord recognition

The chord stage reads the original mix directly. It compares smoothed spectral peaks against 24 triads, penalizes brief changes and omits weak or ambiguous segments. The test calls the chord stage directly on nine held-out [GuitarSet](https://zenodo.org/records/3371780) microphone accompaniment recordings. The preceding nine accompaniment recordings in archive order were used during development.

The reference is the manually verified performed chord annotation, reduced to root plus major/minor quality. Major and dominant extensions count as major, minor extensions as minor. Inversions and voicings are ignored. Unsupported qualities and unclassified intervals account for 34.91 seconds excluded from the denominator. This test measures guitar harmony, without testing the separator or full-band mix accuracy.

| Measurement | Result |
| --- | ---: |
| Eligible duration | 247.06 s |
| Duration with estimates | 89.77 s (36.3%) |
| Correct duration | 78.38 s |
| Accuracy on estimated time | 87.3% |
| Correct share of all eligible time, including gaps | 31.7% |

The gaps are substantial. A missing chord label does not imply silence. Jazz voicings, altered chords and missing roots are especially difficult.

## Reproduce

After the first local start, from the repository root run the following commands. Use `.venv/Scripts/python.exe` on Windows. The reference helper downloads about 110 MB from the sources above into a new directory. It verifies the downloaded data and uses only a prefix of the GuitarSet audio ZIP. No fixture recordings are shipped with the player.

```sh
npm test
.venv/bin/python backend/test_engine.py
.venv/bin/python backend/references.py .local-references
.venv/bin/python backend/benchmark.py .local-references
```

The synthetic tests cover repeated attacks, octave changes, chord boundaries, regular pulses, weak vocal leakage, silence and mono resampling. Compare the printed benchmark results with the tables when changing the separator or pitch thresholds. The two pop references are defined in the benchmark folder and are never imported by the analyzer.
