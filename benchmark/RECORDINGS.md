# Recording tests

For strict practice, start with a reviewed, aligned MIDI track. For an estimate, isolate the part first. Basic Pitch improved note F1 on both pop arrangements but still triggered a reset in every nonempty melody bar when the correct sequence was played.

## Setup and playback

Run `npm start`, open [the local benchmark](http://localhost:3000/benchmark/recordings.html) in Chromium and select the files for one or more rows together. Analysis stays in the browser. No recordings, scores, model predictions or API tokens are committed.

| Sample | Files and source |
| --- | --- |
| Britney Spears, “Toxic” verse | [MP3 render](https://gclef-cmu.org/multtipop/audio/jDgXyA-yxKl.mp3) and [MIDI](https://gclef-cmu.org/multtipop/midi/jDgXyA-yxKl.mid) |
| Owl City, “Fireflies” chorus | [MP3 render](https://gclef-cmu.org/multtipop/audio/nJmBlBEdxAV.mp3) and [MIDI](https://gclef-cmu.org/multtipop/midi/nJmBlBEdxAV.mid) |
| J. S. Bach, “Ach Gott und Herr” | [Bach10, folder 01](https://github.com/flippy-fyp/Bach10_v1.1/tree/HEAD/01-AchGottundHerr), select the ensemble, violin and bassoon WAV files plus the TXT alignment |
| Three Chinese pop vocal recordings | [MIR-1K mirror](https://github.com/ryanwhite04/MIR-1K), select matching Wavfile/*.wav and PitchLabel/*.pv pairs for Ani_1_01, Ani_2_01 and Ani_3_01 |

The two pop previews are synthesized renditions of the multitrack labels from [MulTTiPop](https://gclef-cmu.org/multtipop/) by Nathan Pruyne et al., derived from Colin Raffel’s Lakh MIDI Dataset, CC BY 4.0. The website plays the studio audio separately via YouTube. Our audio test used only the rendered arrangements. Bach10 and MIR-1K provide independently recorded performances. These are small development comparisons. The settings were checked on these clips, so the results do not estimate performance on unseen music.

In **Import audio**, use **MIDI or JSON score**, select the paired MIDI and set a 50 ms MIDI delay for these MP3s. Practice the following parts in 4/4. The browser returned no tempo estimate for either clip. The benchmark supplies fixed grids with some lead-in for attacks near a bar line. BPM and Bar 1 are practice settings for these excerpts only.

| Clip | BPM | Bar 1 (seconds) | Melody | Bass |
| --- | ---: | ---: | --- | --- |
| Toxic | 143 | 0.082 | 3 · lead 3 (calliope) | 5 · synth bass 1 |
| Fireflies | 90 | 0.509 | 3 · synth voice | 4 · electric bass (finger) |

## Results in Chromium 141

The browser decoded at 44.1 kHz. Basic Pitch 1.0.1 used TFJS 3.21.0 with WASM, 22,050 Hz mono, onset 0.55, frame 0.35, minimum length parameter 8, inferred onsets enabled and residual extraction disabled. The same decoder runs in the optional CLI. Local inference requires no paid service. In one run, Basic Pitch took 3.1 seconds for Toxic (14.1 seconds) and 13.0 seconds for Fireflies (44.4 seconds). Hardware, resampling and browser versions affect results.

| Note onset F1 | Quick estimate | Basic Pitch |
| --- | ---: | ---: |
| Toxic | 22.3% | 32.3% |
| Fireflies | 33.7% | 46.8% |
| Bach10 ensemble | 28.1% | 62.8% |
| Bach10 violin | 23.9% | 45.9% |
| Bach10 bassoon | 5.0% | 75.6% |

Onset F1 equals twice the matches divided by the total reference and predicted attacks. Match each Voicing attack once with the same MIDI pitch and octave within 50 ms. Ignore releases, drums and instrument identity. Collapse simultaneous unisons in the pop labels and account for about 50 ms of leading MP3 padding. Bach uses [Duan et al.’s aligned score](https://labsites.rochester.edu/air/datasets/Bach10%20Dataset_v1.0.pdf), which interpolates between performed beats. Exact attack times can vary from this reference.

| Exact nonempty Melody bars | Quick estimate | Basic Pitch | MIDI, no delay | MIDI, aligned |
| --- | ---: | ---: | ---: | ---: |
| Toxic | 0/7 | 0/7 | 5/7 | 7/7 |
| Fireflies | 0/15 | 0/15 | 9/15 | 15/15 |

Replay uses the designated lead track, including simultaneous harmonies, and requires the correct octave and group order. Both estimators reset and failed to finish all 22 bars. Both added targets in five of six empty windows. Aligned MIDI had no resets or extra windows. This is a control for MIDI import, timing and gameplay, separate from audio recognition.

MIR-1K has pitch contours instead of discrete attacks. At 20 ms intervals, compare all distinct active Melody pitches with the rounded vocal pitch. Count extra notes as false positives. The pooled pitch-frame F1 was **39.1% → 45.3%** for the stereo mix and **63.9% → 75.9%** for the supplied vocal channel, using all notes as in the vocals stem path. All three clips feature one singer. No automatic separation was tested. On Ani_1_01 alone, mixed Melody fell from 57.4% to 54.4%.

## Other transcription models

I also scored the precomputed MT3, YourMT3+ and MuScriptor MIDI predictions on the MulTTiPop preview page against the same labels. For this check use the MIDI files' original time coordinates, collapse duplicate unisons on both sides, ignore percussion and use the same 50 ms onset rule. No model was run locally for this comparison. The published predictions and browser runs use different input audio, so their scores cannot establish a head-to-head ranking.

| Published output | Toxic | Fireflies |
| --- | ---: | ---: |
| MT3 | 31.4% | 26.7% |
| YourMT3+ | 42.4% | 30.5% |
| MuScriptor medium | 61.4% | 36.7% |

To repeat this check, use the same MIDI links above with `_mt3`, `_yourmt3` or `_muscriptor` before the extension. Run `node benchmark/predictions.mjs path/to/reference.mid path/to/prediction.mid` after setup. These files can run beyond the shorter preview renders. Use a matching audio segment for gameplay.

## Separate parts and local preparation

Run `node benchmark/parts.mjs /path/to/examples` after setup with both pop MIDI files from the table above. Include the published `_muscriptor.mid` files for the second comparison. For the local draft, run `npm run prepare-song -- /path/to/examples/NAME.mp3` once per clip, using its original video ID as NAME. Include Ani_1_01.wav, its .pv labels and its prepared folder for the vocal check. No test file is uploaded.

The control splits each reference into independent one-track MIDI files, writes and decodes each in memory and applies 50 ms of encoder delay. A bar is exact when the complete ordered pitch groups agree, including octave. Empty windows are checked separately.

| Excerpt | Part | Aligned control | Published MuScriptor | Automatic local draft |
| --- | --- | ---: | ---: | ---: |
| Toxic | Melody | 7/7 | No separate lead | 0/7 |
| Toxic | Bass | 10/10 | 2/10 | 0/10 |
| Fireflies | Melody | 15/15 | 1/15 | 0/15 |
| Fireflies | Bass | 17/17 | 6/17 | 5/17 |

All 49 nonempty control bars passed without resets. No control target appeared in an empty window. These counts test import fidelity. The published predictions come from different audio, with no Moises separation. We selected choir and electric bass in Fireflies and electric bass in Toxic, allowed trimming, and applied the same delay. Lowering the Fireflies lead an octave helped its opening notes but reduced exact bars to zero. Check individual passages before changing a whole line.

The automatic run used the rendered MP3s, SCNet with 50% overlap, Basic Pitch on vocals and bass and Chordino on the original and bass plus other. The synth leads were poorly represented by the vocal stem. The two charts agreed over 100% of active time in Toxic and 97.6% in Fireflies. Neither has a verified chord reference. On the real MIR-1K Ani_1_01 recording (accompaniment and vocals on separate stereo channels), the local draft matched 137 of 236 voiced reference frames with 178 predicted frames, giving 66.2% pitch-frame F1. These results do not justify grading a player against unchecked output.

Chromium checks covered prepared folders for all three recordings, separate MIDI files, stem playback, note edits, invalid lengths, chart-only practice, octave-independent chords, saved scores and a 390-pixel viewport. For MusicXML we fed a 64-beat test chart into [ChordMini’s piano exporter](https://github.com/ptnghia-j/ChordMiniApp/tree/c91dd4be9d48134e64059cee8315145f713a7796) and altered the first chord in a second copy. The app reduced the repeated harmonies to 30 changes and located the single difference. This checks the file format and comparison logic. We did not run the websites on a user's song.
