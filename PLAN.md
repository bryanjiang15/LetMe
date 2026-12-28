# LetMe quality requirements

- Start with the user’s files. Keep reference scores in the development fixtures and out of the player.
- A single pitched MIDI score enables grading. Keep simultaneous pitches unordered and consecutive attacks ordered. Empty windows cannot pass. A wrong guess restarts only the selected bar and part.
- Preserve MIDI timing, instruments, repeated attacks and progress. Report an error for a score that cannot be represented on the practice piano.
- Audio alone supports local stem separation, timed note and chord suggestions, listening, looping and playing along. Keep estimates ungraded. The spectrum supplies no graded answers. Never infer a score from a filename or a duration.
- Show direct links and export steps for optional external transcription. Keep sharing explicit. A user-supplied MIDI is the exercise, and its agreement with the recording is unknown.
- Keep the selected audio available while importing a matching MIDI. Respect cancellation and let the user retry an invalid export without reopening the recording.
- Before claiming automatic transcription accuracy, test independent recordings including pop vocals, instrumentals and electronic leads. Measure complete sequences and false targets during silence. Report coverage as well as accuracy. See [local benchmarks](benchmark/LOCAL.md) and [recording checks](benchmark/RECORDINGS.md).
