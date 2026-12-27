# LetMe implementation plan

**Phase 1 · external transcription and review** is implemented. [Prepare a song](README.md#phase-1--prepare-a-song) automatically with local models or import website exports. Practice reviewed MIDI and a separate timed progression. Compare full and backing charts, audition discrepancies, edit notes and save the chosen targets. No remote account, scraping or upload is built in.

**Current build** — The browser uses a continuous note timeline, editable meter and pulse maps, isolated playback for supplied stems and pitch-preserving speed controls. Basic Pitch now runs in the import dialog and in the CLI. Reviewed MIDI and JSON can supply targets directly. See [recording tests](benchmark/RECORDINGS.md) for the first real performances and pop arrangement comparisons.

**Next milestone** — Evaluate additional real vocal and synth leads against independently reviewed notes and chord boundaries. The initial automatic pop tests still fail strict replay. The main unresolved problems are melody assignment and inferring harmony when the pitches sound at different times.

**The key example** — Hold C major and a bass C for two bars of 4/4 while the melody plays sixteen eighth notes. The player should hear two measures, identify one chord, play one bass attack and find sixteen melody notes. Changing the melody alone must leave the other two exercises unchanged.

## What is implemented

| Original feature | What players can do |
| --- | --- |
| [Practice and input](https://github.com/bryanjiang15/LetMe/commit/4afc23c) | Practice the 16-bar demo or an imported recording. Choose Chords, Melody or Bass. Use the on-screen piano, Web MIDI or a microphone. Enable octave tolerance, request hints and retry a bar. |
| [Import and playback](https://github.com/bryanjiang15/LetMe/commit/beec9a1) | Import MP3 or WAV. Hear the original recording by default, or choose **Practice part** for synthesized notes. Navigate the waveform, loop a bar, preview a beat and adjust speed. |
| [Tempo and alignment](https://github.com/bryanjiang15/LetMe/commit/8cd377c) | Estimate BPM and the first downbeat locally. Preview two bars with accented clicks. Halve or double the tempo, enter BPM manually, or move the start by beats or seconds. |
| Saved progress | Resume a bar and part by reopening the same file with the same tempo and first-bar time in the same browser and site. Progress depends on browser storage. Audio stays on the device. |

### Practice rules to preserve

- Keep the answers hidden. Accept chord tones in any order and successive groups in sequence. Pauses and playback speed never affect scoring.
- **One wrong note restarts the entire selected bar and part.** Keep discovered notes visible as faded guides. Manual retry follows the same rule.
- Require a clean replay of every required group. A hint, beat preview or previously discovered note earns no credit by itself. Empty bars cannot pass.

## Historical baseline before the timeline change

In the original version, [`src/tempo.js`](src/tempo.js) estimates one tempo and an initial downbeat in 4/4. [`src/app.js`](src/app.js) sends only the first channel from that downbeat onward, dropping any pickup. [`src/audio.js`](src/audio.js) takes one short window per beat, keeps up to four distinct pitch classes from C2 to C6 and merges identical groups within each bar. Only then does `estimateParts` copy the highest and lowest pitches to Melody and Bass. Every multi-note group also becomes a Chords target. The demo has authored subdivisions and chord names. Imports have neither independent voice tracking nor chord recognition.

These observations come from separate tests using synthetic sine tones at 44.1 kHz with **120 BPM supplied directly** to `analyze`, followed by `estimateParts` and, for the scale, `PracticeBar.play`. They isolate failures that remain even with correct tempo.

| Reference passage | Observed result on [9d23ce2](https://github.com/bryanjiang15/LetMe/commit/9d23ce2) |
| --- | --- |
| C4 to C5 in eight ascending eighth notes | Only C4, E4, G4 and B4 survive. Playing D4 after C4 resets the bar. |
| A4 on the last sixteenth of each beat | All four attacks disappear. |
| Four A4 attacks separated by rests vs. one held A4 | Both become one four-beat note. |
| C3–E4–G4 held for eight beats, then the same test with a moving upper line | The bar line splits the hold. Adding the line creates eight chord groups and eight bass targets. |
| A4, B4, D5, E5 under a held G5 | Melody demands G5 four times. |
| Broken C major with no overlapping notes | Chords is empty. |
| Two 3/4 measures | The analyzer groups six beats as four plus two. |

## 1. Establish the baseline and fix the timeline

- [x] Capture the synthetic cases, including silence and right-channel-only audio, in [benchmark fixtures](benchmark/fixtures.js). Keep the original analyzer for comparison.
- [x] Share absolute note times and event IDs across the demo, a two-bar study, MP3/WAV analysis and JSON score import. Keep separate targets for chord changes and voicing attacks.
- [x] Build the roll, waveform, clicks, previews, loops and cursor from the measure map. Allow section changes, pickups, partial measures and pulse edits.
- [x] Stretch original and stem audio at 0.5×, 0.75× and 1.25×. Synthetic pitch checks use a tolerance of 1.5 Hz at 440 Hz.
- [ ] Expand references to grade release times, chord labels and confidence independently of pitch-group matching. Check audio quality and loop seams with real performances.

### Synthetic results

Run `npm run benchmark` with Node 22+. The fixtures supply 120 BPM and the intended meter to the new grid. The legacy engine always uses 4/4, so its waltz result includes a segmentation error. The scorer uses exact octaves, ordered pitch groups and unordered chord tones. Each row in the detailed output represents one annotated part and bar. Empty or continuation-only bars are evaluated separately.

| Engine | Exact nonempty | Triggered a reset | Failed to finish | Offered a target | Empty windows with false targets |
| --- | --- | --- | --- | --- | --- |
| Original beat sampler | 4/14 | 3/14 | 9/14 | 11/14 | 3/4 |
| Browser timeline | 10/14 | 2/14 | 4/14 | 13/14 | 0/4 |

A missing event can let the player finish prematurely, so a pass alone does not establish accuracy. The new engine still misses the broken chord, a lead underneath a high note and two exercises in the moving-lead example. These are development fixtures with known timing. They do not measure real-song accuracy or Basic Pitch quality.

### Design targets

| Timeline data | Required behavior |
| --- | --- |
| Beats and measures | Store timestamps, downbeats, meter and grouping. Moving a bar line changes the view and exercise boundaries without rewriting note times. |
| Performed notes | Store pitch with octave, onset, release, instrument, musical role and confidence. Preserve doubles, rests, re-attacks and independent durations. |
| Harmony | Store start, end, chord label, bass or inversion, confidence and links to played notes. Distinguish no chord from unknown harmony. |
| Practice windows | Show and audition all overlapping events. Require only attacks or harmonic changes starting in the half-open window `[start, end)`. A carried note stays visible once discovered and earns no second credit. |

**Acceptance** — Run the two-bar example through rendering, playback and [scoring](src/practice.js) without audio inference. The second bar has eight melody targets and no new chord or bass target. Striking the same chord again adds a voicing attack while the progression stays unchanged. In a separate fixture, an offbeat chord change creates exactly one target at its onset. Verify pickups, triplets, 3/4, 6/8 and a tempo change through a loop.

## 2. Compare transcription and separation on the same music

- [ ] Hand-check cleared solo piano, vocal with accompaniment and full-band clips. Include pedal, arpeggios, syncopation, a lead below a higher voice, a lead instrument change and a bass passing tone. Reserve separate clips for evaluation. Mark ambiguous roles for review.
- [ ] Compare three paths using one timeline format. Run the existing analyzer, direct note transcription, then the same transcription on separated audio where applicable. Preserve stereo for separation. Compare detected timing with reference timing to distinguish alignment errors from recognition errors. Record unsupported meters explicitly.
- [ ] Evaluate the following candidates independently. Track model versions, settings, licenses and processing cost. Keep estimates and their sources available for correction.

| Stage | Experiment | Check |
| --- | --- | --- |
| Beat map | Compare [Beat This!](https://github.com/CPJKU/beat_this) beat and downbeat times with the current detector. Let users correct meter and grouping. | Verify downbeats throughout the song, including a tempo change. |
| Notes | Try [Basic Pitch](https://github.com/spotify/basic-pitch-ts) on isolated instruments and a [piano-specific model](https://github.com/qiuqiangkong/piano_transcription_inference) on solo piano. | Compare onset, release, octave and repeat errors. Bypass separation for solo piano. |
| Stems | Benchmark a supported implementation of [HTDemucs](https://github.com/facebookresearch/demucs) for vocals, bass, drums and other instruments. | Audition synchronized solo, mute and backing mixes. Measure missed notes and false targets caused by leakage. |
| Melody and bass | Track the lead and bass independently. Segment voiced pitch contours into notes using attack evidence. Use continuity and instrument cues for shared stems and piano. | Follow the intended lead through crossings, rests and instrument changes. Allow manual reassignment. |
| Harmony | Compare a [chord recognizer](https://github.com/jayg996/BTC-ISMIR19) on the mix and accompaniment with bass context. | Recover sustained and arpeggiated harmony, preserve genuine offbeat changes and keep passing melody tones out of voicing targets. |

- [ ] Evaluate [Klangio](https://klang.io/api/) as an optional comparator after checking timed outputs, pricing, upload rights and retention. Record unavailable outputs separately. A chord label alone cannot supply an exact voicing or isolated audio.

### Decision criteria

Publish a repeatable benchmark command and results by part, recording type and analysis path. Use identical reference windows and document timing tolerances and octave settings. Report both musical accuracy and the player's experience.

- **Exact exercise rate** — Divide fully correct nonempty exercises by all nonempty reference exercises. Match ordered groups with no missing or extra pitches and ignore order within a chord. Count missing predictions as failures. Report false targets in silent or continuation-only windows separately.
- **Unfair resets and coverage** — Replay the reference through the scorer. Report the fraction of reference exercises that trigger a reset, those that cannot complete and the share offered for scoring. Withholding difficult answers must remain visible in the results.
- **Diagnostics** — Report note onset and offset F1, role errors, duration-weighted chord label agreement and boundary errors, downbeat errors, runtime, memory and cost per song.

Prefer the simplest path that improves exact exercises and reduces unfair resets at comparable coverage on held-out clips. Keep the local path where separation or a service adds errors. Document failures and privacy tradeoffs before enabling any provider.

## 3. Make imported practice fair

- [ ] Let players flag, edit or skip a disputed answer without losing unrelated discoveries. Keep uncertain notes optional pending review. A correct optional note must never cause a reset. Distinguish skipped, empty and completed exercises. Version progress by exercise and answer revision in [storage](src/storage.js). Editing a shared event invalidates affected attempts only.
- [ ] Offer progression, exact voicing and accompaniment patterns separately. Keep bar practice as the default and add chord-span and phrase loops. Label original, isolated and synthesized playback distinctly. Keep rhythm scoring optional and separate from discovery.
- [ ] If the comparison supports remote analysis, require explicit opt-in. Explain uploads and retention, keep credentials on a backend, cache per user, recording and analysis version, and fall back locally on failure. Keep live microphone audio local.
- [ ] Keep the current single-note microphone mode. Test polyphonic recognition against real MIDI and acoustic piano input, including pedal tails and repeated attacks. Holding a note must never score it twice.

## Verification status

- **Automated** — `npm test` passes 40 tests including the original 18. The benchmark also shows unresolved cases.
- **Local checks** — Verified the two-bar study, pickup, tempo and meter changes, score import, supplied stem playback, speed changes and saved pulse edits in Chromium. Ran the Basic Pitch adapter on a generated tone and a synthetic stem directory.
- **Previously checked** — Chromium coverage includes MP3 and WAV import, both playback modes, alignment previews, manual adjustments, reloads and simulated input.
- **Open** — Other browsers, more singers and genres, and automatic source separation on held-out recordings. Both automatic paths failed strict melody replay on the two pop arrangements.
