// The recording clock is independent of the practice grid. Preserve sustained
// harmony across bar boundaries and keep rests out of the piano exercises.
export function timeline(events, duration) {
  const out = []
  function append(event, start, end) {
    if (start >= end) return
    const last = out.at(-1)
    if (last && last.label === event.label) {
      last.end = end
      last.confidence = Math.min(last.confidence ?? 1, event.confidence ?? 1)
    } else out.push({ ...event, start, end })
  }
  const rest = { label: "No chord", notes: [] }
  for (const event of events) {
    const prev = out.at(-1)?.end ?? 0
    const start = Math.min(duration, Math.max(prev, event.start))
    append(rest, prev, start)
    append(event, start, Math.min(event.end, duration))
  }
  const last = out.at(-1)
  // MP3 decoders may disagree about the final few samples or encoder padding.
  if (last && duration - last.end < 0.05) last.end = duration
  else append(rest, last?.end ?? 0, duration)
  return out
}

export function chartView(root, events, duration, audition) {
  const strip = root.querySelector(".chordStrip")
  const viewport = root.querySelector(".chordViewport")
  const current = root.querySelector("output")
  const marker = root.querySelector(".chordCursor")
  strip.replaceChildren(marker)
  const zoom = root.querySelector(".chordZoom")
  let fit = false, position = 0
  function resize() {
    strip.style.width = fit ? "100%" : "max(125%, " + duration * 86 + "px)"
    zoom.textContent = fit ? "Zoom in" : "Fit song"
  }
  resize()
  zoom.onclick = () => {
    fit = !fit
    resize()
    update(position)
  }
  const time = seconds => Math.floor(seconds / 60) + ":" +
    (Math.floor(seconds * 10) % 600 / 10).toFixed(1).padStart(4, "0")
  const buttons = events.map(event => {
    const button = document.createElement("button")
    const weak = event.confidence < 0.5
    const range = time(event.start) + " – " + time(event.end)
    const caption = event.label + " · " + range + (weak ? " · uncertain" : "")
    button.title = caption
    button.setAttribute("aria-label", "Play " + caption)
    button.classList.toggle("uncertain", weak)
    button.classList.toggle("rest", !event.notes.length)
    button.style.left = 100 * event.start / duration + "%"
    button.style.width = 100 * (event.end - event.start) / duration + "%"
    const label = document.createElement("span")
    label.textContent = event.label
    const stamp = document.createElement("small")
    stamp.textContent = time(event.start)
    button.append(label, stamp)
    button.onclick = () => audition(event)
    strip.append(button)
    return button
  })
  let active = -1
  function update(t) {
    position = t
    if (root.hidden || !events.length) return
    if (active < 0 || t < events[active].start || t >= events[active].end) {
      buttons[active]?.removeAttribute("aria-current")
      active = events.findIndex(e => e.end > t)
      if (active < 0) active = events.length - 1
      buttons[active].setAttribute("aria-current", "time")
      current.textContent = buttons[active].title
    }
    marker.style.left = 100 * t / duration + "%"
    const x = t / duration * strip.offsetWidth
    if (x < viewport.scrollLeft || x > viewport.scrollLeft + viewport.clientWidth - 28)
      viewport.scrollLeft = x - viewport.clientWidth / 4
  }
  return update
}
