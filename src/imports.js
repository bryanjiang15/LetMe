// A recording and score are paired only when the user supplies them together
// or explicitly adds a score to a visible recording. Never guess by filename.
export function classifyFiles(files) {
  const result = {}
  for (const file of files) {
    const type = /\.letme$/i.test(file.name) ? "lesson"
      : /\.midi?$/i.test(file.name) ? "midi"
      : /\.(mp3|wav)$/i.test(file.name) ? "audio" : null
    if (!type) throw Error("Choose a .letme, .mid, .midi, .mp3 or .wav file. For a ZIP, extract the MIDI first.")
    if ((type === "lesson" || result.lesson) && files.length > 1)
      throw Error("Open one .letme lesson by itself. It already includes the recording.")
    if (result[type]) throw Error("Choose just one recording and one MIDI file at a time.")
    if (!file.size) throw Error(file.name + " is empty. Try downloading it again.")
    result[type] = file
  }
  if (!result.lesson && !result.audio && !result.midi) throw Error("Drop a MIDI, MP3 or WAV file here.")
  return result
}

export function fileLink(input) {
  let url
  try { url = new URL(input) } catch { /* Report the same error for all invalid links. */ }
  if (url?.protocol !== "https:" || url.username || url.password)
    throw Error("Use an HTTPS file link without a username or password.")
  if (!/\.(midi?|mp3|wav)$/i.test(url.pathname))
    throw Error("Paste a link ending in .mid, .midi, .mp3 or .wav, or download the file and drop it here.")
  return url
}

export async function download(input, signal) {
  const url = fileLink(input)
  const name = url.pathname.split("/").at(-1)
  let response
  const fallback = "Can’t read that link. Download the file from the site and drop it here."
  try {
    response = await fetch(url, { signal, credentials: "omit", referrerPolicy: "no-referrer" })
  } catch {
    throw Error(fallback)
  }
  if (!response.ok || !response.body || /html|json/i.test(response.headers.get("content-type"))) {
    await response.body?.cancel()
    throw Error(fallback)
  }
  const limit = /\.midi?$/i.test(name) ? 8 : 128
  const reader = response.body.getReader()
  const chunks = []
  let size = 0
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > limit * 1024 * 1024) {
      await reader.cancel()
      throw Error("This link exceeds " + limit + " MB. Choose a local file instead.")
    }
    chunks.push(value)
  }
  let filename = name
  try { filename = decodeURIComponent(name) } catch { /* Retain the URL spelling. */ }
  return new File(chunks, filename)
}

// During dragover, browsers can hide the FileList until the drop is accepted.
export function isFileDrag(transfer) {
  return !!transfer && (
    !!transfer.files?.length ||
    Array.from(transfer.items ?? []).some(item => item.kind === "file") ||
    Array.from(transfer.types ?? []).some(type => type.toLowerCase() === "files")
  )
}

// Read synchronously while the drag data store is accessible. Prefer the
// complete FileList so a paired recording and MIDI are never imported twice.
export function droppedFiles(transfer) {
  if (transfer.files?.length) return Array.from(transfer.files)
  return Array.from(transfer.items ?? [])
    .filter(item => item.kind === "file")
    .map(item => item.getAsFile?.())
    .filter(Boolean)
}
