// A group starts with [offset, duration, MIDI pitches]. Timing units are opaque here.
// Named groups are independent. Other exercises still score pitches in order.
import { checkSymbol } from "./chordQuiz.js"

export class PracticeBar {
  constructor(groups, saved, { estimated = false, questionFor = null } = {}) {
    this.estimated = estimated
    this.groups = groups
    this.questions = groups.map(group => questionFor?.(group) ?? null)
    this.hasChords = this.questions.some(Boolean)
    this.known = groups.map(() => [])
    this.retry()
    if (saved) this.restore(saved)
  }

  retry() {
    this.exploring = this.hasChords
    this.attempts = this.groups.map(() => "")
    this.questions.forEach((q,i) => { if (q) this.known[i] = [] })
    this.take = this.groups.map(() => [])
  }

  get target() {
    const chord = this.questions.findIndex((q,i) => q && !this.take[i].length)
    if (chord >= 0) return chord
    return this.groups.findIndex(([, , notes], i) => this.take[i].length < notes.length)
  }

  get complete() {
    return this.groups.length > 0 && this.target === -1
  }

  hint() {
    const i = this.target
    if (this.exploring) return
    return this.groups[i]?.[2].find((note) => !this.take[i].includes(note))
  }

  play(pitch, anyOctave = true) {
    const i = this.target
    if (i < 0 || this.exploring || this.questions[i]) return { type: "ignored" }
    const notes = this.groups[i][2]
    const match = notes.includes(pitch)
      ? pitch
      : anyOctave
        ? notes.find((note) => note % 12 === pitch % 12)
        : undefined
    if (match === undefined) {
      if (this.estimated) return { type: "mismatch" }
      this.take.forEach((_, j) => { if (!this.questions[j]) this.take[j] = [] })
      return { type: "mistake" }
    }
    if (this.take[i].includes(match)) return { type: "ignored" }
    if (!this.known[i].includes(match)) this.known[i].push(match)
    this.take[i].push(match)
    return { type: "hit", n: match, i }
  }

  answer(index, name) {
    const question = this.questions[index]
    if (!question || this.take[index].length) return
    const result = checkSymbol(name, question.answer)
    this.attempts[index] = name
    if (result.correct) {
      this.known[index] = [...this.groups[index][2]]
      this.take[index] = [...this.known[index]]
    }
    return result
  }

  snapshot() {
    return { known: this.known, take: this.take, attempts: this.attempts }
  }

  restore({ known, take, pending, attempts }) {
    // Reject stale or malformed progress before using it to draw notes.
    const valid = (list, allowed) =>
      Array.isArray(list) &&
      new Set(list).size === list.length &&
      list.every((n) => allowed.includes(n))
    if (![known, take].every((a) => Array.isArray(a) && a.length === this.groups.length)) return
    let unfinished = false
    for (const [i, [, , notes]] of this.groups.entries()) {
      if (!valid(known[i], notes) || !valid(take[i], known[i])) return
      if (this.questions[i]) continue
      if (unfinished && take[i].length) return
      if (take[i].length < notes.length) unfinished = true
    }
    this.known = known.map((group) => [...group])
    this.take = take.map((group) => [...group])
    for (const [i, q] of this.questions.entries()) {
      if (!q) continue
      // Older saves may have discovered some pitches or still owe the name.
      if (pending === i || this.take[i].length !== this.groups[i][2].length) {
        this.known[i] = []
        this.take[i] = []
      }
      if (typeof attempts?.[i] === "string") this.attempts[i] = attempts[i].slice(0, 64)
    }
  }
}
