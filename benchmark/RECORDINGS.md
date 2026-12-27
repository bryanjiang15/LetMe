# Practice quality checks

## Scored arrangements

These results measure fidelity to a MIDI arrangement. They say nothing about how accurately a model can transcribe an unknown recording.

| Arrangement | Melody | Bass | Exact nonempty practice windows |
| --- | ---: | ---: | ---: |
| [Fireflies](https://gclef-cmu.org/multtipop/audio/nJmBlBEdxAV.mp3) | 98 notes, 15/15 | 35 notes, 17/17 | 32/32 |
| [Toxic](https://gclef-cmu.org/multtipop/audio/jDgXyA-yxKl.mp3) | 23 notes, 7/7 | 35 notes, 10/10 | 17/17 |

The links are the exact MulTTiPop preview renders, synthesized from reference MIDI. Studio recordings and re-encoded previews will not match. Reference attribution and MIDI links are in the [README](../README.md#credits).

Run `npm run benchmark` after setup. The benchmark checks the reference bytes, independently decodes the two source files, and compares all 191 notes including absolute pitch, onset and release within one microsecond. It then replays each sequence with octave tolerance disabled. It requires zero wrong resets, zero incomplete nonempty windows and zero false targets in empty windows. Windows include pickups and partial bars. The Fireflies practice grid uses 90 BPM and a 0.509 s first downbeat. Toxic uses 143 BPM and 0.082 s. A 50 ms encoder lead-in applies to both scores.

Browser checks cover offline playback, six opening pitches across both studies, saved progress, exact audio matching, a different recording with an identical filename, free play, multiple MIDI instruments, returning to chord practice, and a 390-pixel viewport.

## Why only known scores are graded

The [previous experiment](https://github.com/bryanjiang15/LetMe/blob/90a66e535eec3126c78ae89d00d7858269278094/benchmark/RECORDINGS.md) used SCNet separation and Basic Pitch. Against the same pop arrangements it recovered 0/22 complete melody windows and 5/27 bass windows. The two chord charts could agree with each other while sharing mistakes. Published MuScriptor predictions were made from different audio. The complete Moises, MuScriptor and ChordMini website sequence was never validated. Those routes have been removed from the player.

For future work, use independently labelled recordings, including real vocals and synth leads. Measure wrong resets, missing attacks, extra targets in silence and incorrect chord changes before exposing any new source to players.
