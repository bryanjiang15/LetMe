// Ignore control changes, note-offs and velocity-zero note-ons.
export function midiPitch([status, note, velocity]) {
  return (status & 0xf0) === 0x90 && velocity > 0 ? note : null
}

export function listenToMidi(access, onNote, onStatus) {
  const connected = new Set()
  function message(event) {
    const pitch = midiPitch(event.data)
    if (pitch !== null) onNote(pitch)
  }
  function clear() {
    for (const input of connected) input.removeEventListener("midimessage", message)
    connected.clear()
  }
  function refresh() {
    clear()
    for (const input of access.inputs.values()) {
      if (input.state !== "connected") continue
      connected.add(input)
      input.addEventListener("midimessage", message)
    }
    onStatus(connected.size)
  }
  access.addEventListener("statechange", refresh)
  refresh()
  return () => {
    access.removeEventListener("statechange", refresh)
    clear()
  }
}
