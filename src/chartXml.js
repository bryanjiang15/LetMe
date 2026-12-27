// Read the harmony layer of an uncompressed partwise score. Piano notes only
// advance the MusicXML cursor. They never determine the chord or its duration.
const suffixes = {
  major: "", minor: "m", dominant: "7", augmented: "aug", diminished: "dim",
  "major-seventh": "maj7", "minor-seventh": "m7", "major-minor": "mMaj7",
  "diminished-seventh": "dim7", "half-diminished": "m7b5",
  "suspended-second": "sus2", "suspended-fourth": "sus4", power: "5",
  "major-sixth": "6", "minor-sixth": "m6", "major-ninth": "maj9",
  "minor-ninth": "m9", "dominant-ninth": "9", "major-11th": "maj11",
  "minor-11th": "m11", "dominant-11th": "11", "major-13th": "maj13",
  "minor-13th": "m13", "dominant-13th": "13",
}
const value = (node, selector) => node.querySelector(selector)?.textContent.trim()

function pitch(node, name) {
  const letter = value(node, name + "-step")
  const accidental = Number(value(node, name + "-alter") ?? 0)
  if (!/^[A-G]$/.test(letter) || ![0, 1, -1].includes(accidental))
    throw Error("Invalid MusicXML root or bass.")
  return letter + (accidental === 1 ? "#" : accidental === -1 ? "b" : "")
}

function symbol(node) {
  const kind = value(node, "kind")
  if (kind === "none") return "N"
  let suffix = Object.hasOwn(suffixes, kind) ? suffixes[kind] : null
  const text = node.querySelector("kind")?.getAttribute("text")
  if (kind === "other" || node.querySelector("degree")) suffix = text || null
  // Some exporters put alterations only in the displayed suffix.
  if (kind === "major" && text && !["maj", "M", "major"].includes(text)) suffix = text
  if (suffix === null) throw Error("Unsupported MusicXML harmony. Enter the change as text.")
  return pitch(node, "root") + suffix + (node.querySelector("bass") ? "/" + pitch(node, "bass") : "")
}

export function xmlChart(xml) {
  if (/<!ENTITY/i.test(xml)) throw Error("Custom XML entities are unsupported.")
  const doc = new DOMParser().parseFromString(xml, "application/xml")
  if (doc.querySelector("parsererror") || doc.documentElement.localName !== "score-partwise")
    throw Error("Choose uncompressed partwise MusicXML or a timed text chart.")
  const part = [...doc.querySelectorAll("part")].find(p => p.querySelector("harmony"))
  if (!part) throw Error("No chord symbols. Use ChordMini’s Piano Visualizer MusicXML export or paste timed changes.")
  const lines = []
  let divisions, quarterNotes = 1, bar = 1
  for (const measure of part.querySelectorAll("measure")) {
    if (!measure.previousElementSibling && measure.getAttribute("implicit") === "yes") bar = 0
    let cursor = 0
    for (const node of measure.children) {
      const type = node.localName
      if (type === "attributes") {
        divisions = Number(value(node, "divisions") ?? divisions)
        if (node.querySelector("time")) {
          const beats = Number(value(node, "time beats"))
          const unit = Number(value(node, "time beat-type"))
          quarterNotes = (unit === 8 && [6, 9, 12].includes(beats) ? 12 : 4) / unit
        }
      } else if (type === "harmony") {
        const tick = cursor + Number(value(node, "offset") ?? 0)
        const pulse = 1 + tick / (divisions * quarterNotes)
        if (!(divisions > 0 && Number.isFinite(pulse) && pulse >= 1))
          throw Error("Invalid MusicXML timing in bar " + bar + ".")
        lines.push(bar + ":" + Number(pulse.toFixed(6)) + " " + symbol(node))
      } else if (type === "backup" || type === "forward" ||
          (type === "note" && !node.querySelector("chord, grace"))) {
        cursor += (type === "backup" ? -1 : 1) * Number(value(node, "duration"))
      }
    }
    bar++
  }
  return lines.join("\n")
}
