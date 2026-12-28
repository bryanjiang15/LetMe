# Local analysis checks

The local player keeps estimates ungraded. The tests below measure how well audio analysis recovers an independent target. Passing the separate reference MIDI replay tests only shows that the player can reproduce known notes.

## Bass and melody

The model receives decoded audio without filenames or reference notes. HDemucs separates four sources in overlapping eight-second windows. Normalized autocorrelation estimates one pitch per frame from bass and vocal audio. An energy rise following a dip can split repeated pitches. The bass tracker also joins brief dropouts and octave jumps between matching pitches. The pitch tracker cannot represent harmonized voices on a single stem.

A hit requires the exact MIDI pitch including octave, with an onset within 100 ms, matched once. F1 combines precision and recall. The stricter 50 ms F1 is included because timing errors matter when looping. These checks do not score note endings.

| Recording and part | Reference | Suggested | Hits | F1 at 100 ms | F1 at 50 ms | Exact reference windows |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Fireflies bass | 35 | 44 | 34 | 86.1% | 81.0% | 9/17 |
| Toxic bass | 35 | 27 | 25 | 80.6% | 67.7% | 3/10 |
| Fireflies melody | 98 | 0 | 0 | 0% | 0% | 0/15 |
| Toxic melody | 23 | 16 | 16 | 82.1% | 35.9% | 4/7 |
| Vocadito 1 solo voice | 59 | 66 | 46 | 73.6% | 57.6% | No bar labels |

The two [MulTTiPop previews](RECORDINGS.md) are synthesized arrangements. These and the [Vocadito sample](https://github.com/mir-dataset-loaders/mirdata/tree/master/tests/resources/mir_datasets/vocadito) were used during development. They are a small regression set. General performance on studio recordings and electronic leads remains unverified.

Exact windows require the whole ordered sequence of pitches in each nonempty reference window. They use the annotated grid to isolate pitch errors. There were no extra sequences in empty reference windows. The Fireflies vocal stem was too weak relative to the mix, so the app offers isolated listening and withholds its melody. The solo voice produced no bass or chord suggestions.

At 100 ms, Fireflies bass improved from 81.9% to 86.1% F1, although complete windows fell from 10 to 9. Toxic melody improved from 75.7% to 82.1% and from 2 to 4 exact windows. Its stricter 50 ms F1 fell from 37.8% to 35.9%. A separate torchcrepe full pitch trial on the same stems matched Toxic melody at 100 ms and scored 67.2% on Vocadito. That trial used a weighted argmax decoder and simple frame filtering. It did not justify changing the default pitch tracker.

An eight-second synthetic probe with a kick, bass, chord pad and lead recovered Dm, A#, F and C in order and 16/16 bass attacks within 50 ms. Only 2/4 bass windows were exact because estimated attacks can fall just before a boundary. It missed all 16 synth lead notes. HDemucs put the lead in the accompaniment and the melody detector listens to vocals. This is a known failure mode for electronic music.

## Beat tracking

Beat This! supplies time-varying beat and downbeat positions. The benchmark matches each GuitarSet reference at most once within 70 ms. Across nine recordings, 455 of 528 beats matched (461 estimated, 92.0% F1) and 114 of 132 downbeats matched (117 estimated, 91.6% F1). This includes the 200 BPM jazz recording tracked at half speed and one recording where the grid was rejected. The player can still use its pulse or eight-second fallback on rejected grids.

The two pop previews measured 89.74 and 142.86 BPM against 90 and 143. Fireflies matched 15/17 reference bar starts. Toxic matched 0/9 because its estimated downbeats fell about one beat later than the practice grid. The solo recording had no accepted pulse.

## Chord recognition

BTC analyzes the original mix using ten-second constant-Q windows. LetMe pools compatible major and minor probabilities, smooths them over time and merges adjacent segments. Stripes indicate a mean score below 0.5. Confidence is a relative model score. The entire timeline is partitioned, including explicit no-chord spans. A no-chord estimate can also reflect missed harmony.

The comparison uses the same nine [GuitarSet](https://zenodo.org/records/3371780) microphone accompaniment recordings used to evaluate the earlier detector. They were also used to select this implementation. This is a regression comparison on guitar audio. It cannot establish accuracy on unfamiliar full-band mixes.

The reference is the manually verified performed chord annotation, reduced to root plus major/minor quality. Major and dominant extensions count as major, minor extensions as minor. Inversions and voicings are ignored. Unsupported qualities and unclassified intervals account for 34.91 seconds excluded from the denominator. This test measures guitar harmony, without testing the separator or full-band mix accuracy.

| Measurement | Previous | BTC large |
| --- | ---: | ---: |
| Eligible duration | 247.06 s | 247.06 s |
| Duration with chord labels | 89.77 s (36.3%) | 229.39 s (92.8%) |
| Correct duration | 78.38 s | 181.54 s |
| Accuracy on labeled time | 87.3% | 79.1% |
| Correct share of all eligible time | 31.7% | 73.5% |

No-chord regions count as uncovered. The benchmark also checks continuity from the first sample to the recording end. Extended chord suffixes are not scored independently.

## Reproduce

After the first local start, from the repository root run the following commands. Use `.venv/Scripts/python.exe` on Windows. The reference helper downloads about 110 MB from the sources above into a new directory. It verifies the downloaded data and uses only a prefix of the GuitarSet audio ZIP. No fixture recordings are shipped with the player.

```sh
npm test
.venv/bin/python backend/test_engine.py
.venv/bin/python backend/references.py .local-references
.venv/bin/python backend/benchmark.py .local-references
```

The synthetic tests cover repeated attacks, octave changes, chord boundaries, regular pulses, weak vocal leakage, silence and mono resampling. Compare the printed benchmark results with the tables when changing the separator or pitch thresholds. The two pop references are defined in the benchmark folder and are never imported by the analyzer.
