# LetMe project plan

LetMe helps a pianist transcribe a song by ear. The app prepares an answer key in the background and keeps it hidden until the player finds the notes.

## Practice rule

**One wrong note restarts the bar. Notes you found stay visible.**

Choose Chords, Melody or Bass. Play each group in sequence, taking as long as needed. Within a chord, find the pitches in any order. The player can listen to one beat, loop a bar, slow down playback or ask for a hint. Playback never advances the answer sequence.

Store two sets of notes per group. Discoveries stay on the roll as faded guides. The current attempt determines whether the player passes. A mistake or manual retry clears the attempt for the entire selected bar and part. The player must replay every group, including previously discovered notes. A clean pass completes the bar. Empty bars earn no completion.

## First implementation

| Area | Available now | Limit |
| --- | --- | --- |
| Practice | 16 demo bars, three independent parts, hidden answers, hints, retries and chord labels | The demo uses composed data and synthesized playback. Its waveform is illustrative. Chord labels are available for the demo. |
| Input | On-screen piano, Web MIDI and microphone with optional octave tolerance | Microphone detection expects isolated pitches. Play chord tones separately or use MIDI for simultaneous notes. |
| Import | MP3 and WAV decoding and local analysis in a browser worker | Assumes a steady 4/4 pulse. The estimator checks the first channel once per beat from C2 through C6, keeps up to four pitch classes and merges adjacent identical groups. |
| Beat alignment | Estimate BPM and first downbeat locally. Preview two bars with accented clicks, halve or double tempo and move bar one by beats or seconds. | Ambiguous rhythms may need manual correction. The current grid uses one tempo throughout. |
| Playback | Each import starts with the original recording. Select **Practice part** under the song title to hear the estimated notes for one track. | The demo uses synthesized playback. |
| Parts | Chords use simultaneous notes. The highest and lowest notes also supply melody and bass exercises. A single pitch below C3 goes to bass and one at or above C3 goes to melody. | These estimates can overlap. They do not isolate instruments in a full mix. |
| Progress | Browser storage keeps discoveries and the current attempt by song, bar and part. Reimport the same recording with the same tempo and first-bar time to resume. | Audio stays local. Private browsing or storage limits can restrict persistence. |

## Next milestone — reliable answers for full songs

1. **Benchmark a transcription API.** Test [Klangio](https://klang.io/api/) on a small set of manually checked piano, vocal and full-band clips. Compare the local estimator and the service on correct downbeats, note errors by part, percentage of bars with every required pitch correct, processing time and cost per song. A single false target can prevent a clean pass.
2. **Offer optional cloud analysis.** Explain what will leave the device before upload. Review provider retention and costs. Keep credentials on a backend, submit a background job and cache the resulting transcription per user and recording. Keep local practice available if the service fails. Never send live piano input to the service.
3. **Build three musical parts.** Align timed notes with beats and bar boundaries. Follow the lead even when the instrument changes, track bass independently and preserve chord voicings. A chord label alone cannot tell the player which pitches to reproduce. Support additional meters and a variable beat grid with editable bar boundaries for tempo changes.
4. **Handle errors fairly.** Let the player flag, correct or skip a disputed target. Mark skipped bars separately. Exclude uncertain notes from required answers until reviewed. Version saved progress so an edited answer cannot award an unearned completion.
5. **Improve piano recognition.** Add polyphonic onset detection and test across acoustic pianos, background noise, sustain pedal use and repeated notes. Compare microphone detections against MIDI reference events.

## Acceptance checks

- Make a mistake on the last note of every demo part. All earlier discoveries must remain visible, and only a complete replay can pass.
- Verify that a hint, repeated chord tone, tempo change or beat preview cannot advance the score.
- Switch tracks and reload. Reopening the same bar should preserve its own discoveries and attempt.
- Test real keyboards and microphones in addition to generated audio and simulated MIDI events.
- Before enabling cloud analysis by default, verify the chosen provider on representative songs and ensure every disputed answer can be corrected or skipped.
