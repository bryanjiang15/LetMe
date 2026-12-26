// Reopening the same WAV at a different tempo creates a different beat grid.
export async function recordingKey(bytes, bpm) {
  if (!globalThis.crypto?.subtle) return null
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))
  return "wav-" + bpm + "-" + Array.from(digest, (n) => n.toString(16).padStart(2, "0")).join("")
}

export function progressStore(song) {
  const prefix = "letme:v1:" + song + ":"
  const session = new Map()
  return {
    read(key) {
      if (session.has(key)) return session.get(key)
      try {
        if (song) return JSON.parse(localStorage.getItem(prefix + key))
      } catch {
        /* Local storage can be disabled by the browser. */
      }
    },
    save(key, value) {
      session.set(key, value)
      if (!song) return false
      try {
        localStorage.setItem(prefix + key, JSON.stringify(value))
        return true
      } catch {
        return false
      }
    },
  }
}
