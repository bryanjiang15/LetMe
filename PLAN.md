# LetMe quality requirements

The current player opens a song in one step. It has no file preparation or correction workflow. The supported cases and current measurements are documented in [Recording checks](benchmark/RECORDINGS.md).

- Grade built-in exercises against their source scores. Keep simultaneous pitches unordered and consecutive attacks ordered. Empty windows cannot pass. A wrong guess restarts only the selected bar and part.
- Use exact file identity to associate a supported audio render with a reference. Never award or deny credit from filename similarity or estimated notes.
- For MIDI, preserve source instruments, timing and repeated attacks. Show an error if the score cannot be represented on the practice piano.
- Keep unsupported audio useful for listening, looping and playing along. Never represent visualizer output as chord or melody answers.
- Test any future transcription provider end to end against independent recordings, including pop vocals, instrumentals and electronic leads. Check the full sequence a player must perform and false targets during silence. Agreement between two automatic passes alone cannot establish accuracy.
