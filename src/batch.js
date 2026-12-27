// Only match unambiguous filenames. A song title containing "bass" should
// never make the importer silently choose between two different bass parts.
function slot(name) {
  const tokens = name.toLowerCase().split(/[^a-z0-9]+/)
  const extension = tokens.pop()
  const audio = ["mp3", "wav", "flac"].includes(extension)
  const midi = ["mid", "midi"].includes(extension)
  const chart = ["musicxml", "xml", "tsv", "csv", "txt"].includes(extension)
  if (!audio && !midi && !chart) return
  const groups = []
  const has = (...values) => values.some(v => tokens.includes(v))
  if (chart) {
    if (has("full", "original", "mix")) groups.push("fullFile")
    if (has("backing", "accompaniment", "instrumental")) groups.push("backingFile")
  } else {
    if (has("lead", "vocal", "vocals", "melody")) groups.push(midi ? "melodyFile" : "melodyAudio")
    if (has("bass")) groups.push(midi ? "bassFile" : "bassAudio")
    if (audio && has("chords", "other", "backing", "accompaniment")) groups.push("chordsAudio")
    if (audio && extension !== "flac" && has("original", "full", "mix")) groups.push("file")
  }
  if (groups.length === 1) return groups[0]
}

export function matchFiles(files) {
  const choices = new Map()
  const skipped = []
  for (const file of files) {
    const key = slot(file.name)
    if (!key) skipped.push(file.name)
    else {
      if (!choices.has(key)) choices.set(key, [])
      choices.get(key).push(file)
    }
  }
  const matched = {}
  for (const [key, candidates] of choices) {
    if (candidates.length === 1) matched[key] = candidates[0]
    else skipped.push(...candidates.map(f => f.name))
  }
  return { matched, skipped }
}

export function attach(input, file) {
  const transfer = new DataTransfer()
  transfer.items.add(file)
  input.files = transfer.files
}
