// A group starts with [offset, duration, MIDI pitches]. Timing units are opaque here.
// Only the order of groups affects scoring. A chord can be built one note at a time.
export class PracticeBar {
  constructor(groups, saved, { estimated = false, questionFor = null } = {}) {
    this.estimated = estimated
    this.groups = groups
    this.questionFor = questionFor
    this.known = groups.map(() => [])
    this.retry()
    if (saved) this.restore(saved)
  }

  retry() {
    this.pending = null
    this.take = this.groups.map(() => [])
  }

  get target() {
    if (this.pending) return this.pending.index
    return this.groups.findIndex(([, , notes], i) => this.take[i].length < notes.length)
  }

  get complete() {
    return this.groups.length > 0 && this.target === -1
  }

  hint() {
    const i = this.target
    return this.groups[i]?.[2].find((note) => !this.take[i].includes(note))
  }

  play(pitch, anyOctave = true) {
    const i = this.target
    if (i < 0 || this.pending) return { type: "ignored" }
    const notes = this.groups[i][2]
    const match = notes.includes(pitch)
      ? pitch
      : anyOctave
        ? notes.find((note) => note % 12 === pitch % 12)
        : undefined
    if (match === undefined) {
      if (this.estimated) return { type: "mismatch" }
      this.retry()
      return { type: "mistake" }
    }
    if (this.take[i].includes(match)) return { type: "ignored" }
    if (!this.known[i].includes(match)) this.known[i].push(match)
    this.take[i].push(match)
    if (this.take[i].length === notes.length) this.ask(i)
    return { type: "hit", n: match, i }
  }

  ask(index) {
    const question = this.questionFor?.(this.groups[index])
    if (question) this.pending = { ...question, index }
  }

  answer(name) {
    if (!this.pending || name !== this.pending.answer) return false
    this.pending = null
    return true
  }

  snapshot() {
    return { known: this.known, take: this.take, pending: this.pending?.index }
  }

  restore({ known, take, pending }) {
    // Reject stale or malformed progress before using it to draw notes.
    const valid = (list, allowed) =>
      Array.isArray(list) &&
      new Set(list).size === list.length &&
      list.every((n) => allowed.includes(n))
    if (![known, take].every((a) => Array.isArray(a) && a.length === this.groups.length)) return
    let unfinished = false
    for (const [i, [, , notes]] of this.groups.entries()) {
      if (!valid(known[i], notes) || !valid(take[i], known[i])) return
      if (unfinished && take[i].length) return
      if (take[i].length < notes.length) unfinished = true
    }
    this.known = known.map((group) => [...group])
    this.take = take.map((group) => [...group])
    const last = this.target === -1 ? this.groups.length - 1 : this.target - 1
    if (pending === last && last >= 0) this.ask(last)
  }
}
