import { fingerprint } from "./storage.js"

// Keep the picker lightweight even with many large recordings. Commit both
// stores together so a failed replacement leaves the previous song intact.
async function transaction(mode, run) {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open("letme-library", 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore("titles")
      request.result.createObjectStore("songs")
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(["titles", "songs"], mode)
      tx.onabort = () => reject(tx.error ?? Error("Library update interrupted."))
      try {
        const request = run(tx.objectStore("titles"), tx.objectStore("songs"))
        tx.oncomplete = () => resolve(request.result)
      } catch (error) {
        tx.abort()
        reject(error)
      }
    })
  } finally {
    db.close()
  }
}

export async function saveSong(file, analysis, duration) {
  const hash = await fingerprint(await file.arrayBuffer()) ?? crypto.randomUUID()
  const id = analysis.blind ? "blind-" + hash : hash
  return transaction("readwrite", (titles, songs) => {
    titles.put({ id, name: file.name, blind: !!analysis.blind, duration, saved: Date.now() }, id)
    return songs.put({ file, analysis }, id)
  })
}

export function listSongs() {
  return transaction("readonly", titles => titles.getAll())
}

export function loadSong(id) {
  return transaction("readonly", (_, songs) => songs.get(id))
}

export function deleteSong(id) {
  return transaction("readwrite", (titles, songs) => {
    titles.delete(id)
    return songs.delete(id)
  })
}
