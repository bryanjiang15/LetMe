// Reopening the same recording at a different tempo creates a different beat grid.
export async function fingerprint(bytes) {
  if (!globalThis.crypto?.subtle) return null
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))
  return Array.from(digest, (n) => n.toString(16).padStart(2, "0")).join("")
}

export function recordingKey(hash, bpm, offset = 0) {
  if (!hash) return null
  // Keep the original prefix so saved WAV progress survives the MP3 update.
  return "wav-" + bpm + "-" + hash + (offset ? "@" + offset : "")
}

const progressPrefix = song => "letme:v1:" + song + ":"

export function clearProgress(song) {
  try {
    for (const key of Object.keys(localStorage))
      if (key.startsWith(progressPrefix(song))) localStorage.removeItem(key)
  } catch {
    // Browser storage may be disabled.
  }
}

export function progressStore(song) {
  const prefix = progressPrefix(song)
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
