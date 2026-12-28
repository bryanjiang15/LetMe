# Practice quality checks

For automatic audio processing see [local analysis results](LOCAL.md).

## Development fixtures

These results measure fidelity to a MIDI arrangement. They say nothing about how accurately a model can transcribe an unknown recording.

| Arrangement | Melody | Bass | Exact nonempty practice windows |
| --- | ---: | ---: | ---: |
| [Fireflies](https://gclef-cmu.org/multtipop/audio/nJmBlBEdxAV.mp3) | 98 notes, 15/15 | 35 notes, 17/17 | 32/32 |
| [Toxic](https://gclef-cmu.org/multtipop/audio/jDgXyA-yxKl.mp3) | 23 notes, 7/7 | 35 notes, 10/10 | 17/17 |

The links are MulTTiPop preview renders synthesized from reference MIDI. The player ships without these arrangements or any automatic recording matching. Reference attribution and MIDI links are in the [README](../README.md#credits).

Run `npm run benchmark` after setup. The benchmark checks the reference bytes, independently decodes the two source files, and compares all 191 notes including absolute pitch, onset and release within one microsecond. It then replays each sequence with octave tolerance disabled. It requires zero wrong resets, zero incomplete nonempty windows and zero false targets in empty windows. Windows include pickups and partial bars. The Fireflies practice grid uses 90 BPM and a 0.509 s first downbeat. Toxic uses 143 BPM and 0.082 s. A 50 ms encoder lead-in applies to both scores.

## Import checks

Run the player from localhost and from the standalone HTML. Check an MP3 or WAV alone, a multitrack MIDI alone, both files together, adding a MIDI in free play, a malformed download followed by a valid retry, a shorter recording than the score and a direct file link. Confirm that switching playback sources never changes grading and reopening the same MIDI restores discoveries. Verify that a new song does not inherit the previous recording.

## Why grading follows the imported MIDI

The [previous experiment](https://github.com/bryanjiang15/LetMe/blob/90a66e535eec3126c78ae89d00d7858269278094/benchmark/RECORDINGS.md) used SCNet separation and Basic Pitch. Against the same pop arrangements it recovered 0/22 complete melody windows and 5/27 bass windows. The two chord charts could agree with each other while sharing mistakes. Published MuScriptor predictions were made from different audio. The complete Moises, MuScriptor and ChordMini website sequence was never validated. The player now links to external tools for user-directed conversion. No scores from those sites are assumed to match the audio.

For future work, use independently labelled recordings, including real vocals and synth leads. Measure wrong resets, missing attacks, extra targets in silence and incorrect chord changes before exposing any new source to players.
