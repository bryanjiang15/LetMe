# LetMe implementation plan

**Current status** — The local practice loop works end to end for MP3 and WAV files. The main risk is the accuracy of the hidden answers for mixed recordings. One incorrect required pitch can force a player to repeat a bar they played correctly.

**Next step** — Measure how often the current analyzer gets an entire bar right. Use the same recordings and scoring rules to evaluate a transcription service before committing to a provider.

## What is implemented

| Shipped on main | What players can do |
| --- | --- |
| [Practice and input](https://github.com/bryanjiang15/LetMe/commit/4afc23c) | Practice the 16-bar demo or an imported recording. Choose Chords, Melody or Bass. Use the on-screen piano, Web MIDI or a microphone. Enable octave tolerance, request hints and retry a bar. |
| [Import and playback](https://github.com/bryanjiang15/LetMe/commit/beec9a1) | Import MP3 or WAV. Hear the original recording by default, or choose **Practice part** for synthesized notes. Navigate the waveform, loop a bar, preview a beat and adjust speed. |
| [Tempo and alignment](https://github.com/bryanjiang15/LetMe/commit/8cd377c) | Estimate BPM and the first downbeat locally. Preview two bars with accented clicks. Halve or double the tempo, enter BPM manually, or move the start by beats or seconds. |
| Saved progress | Resume a bar and part by reopening the same file with the same tempo and first-bar time in the same browser and site. Progress depends on browser storage. Audio stays on the device. |

### Practice rules to preserve

- Keep the answers hidden. Accept chord tones in any order and successive groups in sequence. Pauses and playback speed never affect scoring.
- **One wrong note restarts the entire selected bar and part.** Keep discovered notes visible as faded guides. Manual retry follows the same rule.
- Require a clean replay of every group. A hint, beat preview or previously discovered note earns no credit by itself. Empty bars cannot pass.

### Current limits

The browser analyzes the first audio channel once per beat in steady 4/4. It keeps up to four pitch classes from C2 to C6 and merges consecutive identical groups. This can miss quick changes and repeated notes. The highest and lowest notes provide rough melody and bass lines. These may overlap with chord tones. Instrument separation and chord names for imports are still pending.

The microphone expects isolated notes. A player can build a chord one note at a time or use MIDI for simultaneous notes. Tempo drift and meter changes require a future variable beat grid.

## Next milestone — measure transcription accuracy

Start with a small, reproducible comparison. Keep the local version usable throughout.

- [ ] **Prepare reference bars.** Select recordings cleared for testing that cover solo piano, vocals with accompaniment and a full band. Include a pickup, repeated pitches and a passage where the melody crosses another part. Hand-check the downbeats and ordered pitch groups for each part. Mark silent bars separately.
- [ ] **Build the local benchmark.** Feed the clips through `src/tempo.js` and `src/audio.js`. Compare detected groups with the references using the matching rules in `src/practice.js`. Run once with detected timing and again with corrected timing to separate alignment errors from pitch errors.
- [ ] **Evaluate a provider.** Check [Klangio](https://klang.io/api/) as a candidate. Confirm pricing, retention terms and access to timed notes before uploading any approved test clips. Map results to the same three parts and run the same comparison.
- [ ] **Record a decision.** Report results by part and recording type, with examples of extra or missing notes, downbeat errors, processing time and cost per song. Recommend local improvements, optional cloud analysis or a combination based on the results.

**Primary measure** — For each part, divide correctly transcribed nonempty bars by all nonempty reference bars. A correct bar has every required group in order, with no missing or extra pitches. Ignore order within a chord. Report false notes in silent bars separately. Also record whether playing the reference through the scorer triggers an unfair reset.

**Done when** — A repeatable test command and a results table show which errors prevent clean passes and whether a provider improves those results enough to justify its cost and privacy tradeoffs.

## Follow-up work in priority order

| Priority | Work | Acceptance check |
| --- | --- | --- |
| 1 | Let players flag, correct or skip a bad answer. Version saved attempts when a target changes. | A skip never counts as a clean pass. Editing one bar leaves other bars intact and requires a new clean pass on the edit. |
| 2 | Improve part assignment using the benchmark findings. Preserve chord voicings and follow melody and bass independently. | A lead change or crossing voice is assigned correctly on the reference clips. Compare whole-bar accuracy with the baseline. |
| 3 | If the benchmark supports it, add opt-in cloud analysis through a backend with private credentials, cached results and local fallback. | The player knows what leaves the device. Reopening a cached result avoids a duplicate job. Provider failure leaves local practice available. Live microphone audio stays local. |
| 4 | Add editable beat and bar boundaries, variable tempo and other meters. | Playback, waveform, preview clicks and practice targets stay aligned through a tempo change. |
| 5 | Improve microphone recognition for simultaneous pitches, pedal sustain and repeated notes. | Compare real piano input with MIDI reference events. Held notes and pedal tails cannot score twice or trigger an extra reset. |

## Verification

- **Automated** — All 18 tests passed on `8cd377c` with `npm test`. Coverage includes retries across all 48 demo bar and part combinations, saved progress, simulated MIDI, synthetic pitch detection and tempo estimates from 60 to 180 BPM.
- **Browser checks completed** — Chromium tests exercised MP3 and WAV imports, original and synthesized playback, alignment previews, manual adjustments, reloads and simulated device input.
- **Still to verify** — Real acoustic pianos and MIDI keyboards, browser compatibility beyond Chromium, and accuracy on representative mixed songs. Synthetic test results do not establish full-song accuracy.
