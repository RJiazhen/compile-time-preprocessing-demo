import { TRACK_MAGIC, TRACK_QUANT } from './constants.ts'
import { flightPosition, type Flight } from './scene.ts'

/** Gzip-compressed (or raw) flight-track artifact as shipped to the browser. */
export interface TrackArtifact {
  bytes: Uint8Array<ArrayBuffer>
  compressed: boolean
}

/** Restored per-frame track: active flights are stored at the front of `positions`. */
export interface RestoredTrack {
  frames: number
  arrivals: Uint16Array
  positions: Int16Array
}

/**
 * Client-side reference path: computes every active block's position on every
 * frame; total elapsed time is the sum of these calculations.
 */
export const computeTrackOnTheFly = (frames: number, flights: Flight[]): number => {
  const scratch = new Float32Array(flights.length * 2)
  let checksum = 0
  for (let frame = 0; frame < frames; frame++) {
    let cursor = 0
    for (const flight of flights) {
      if (frame >= flight.arrival) continue
      const [x, y] = flightPosition(frame, flight)
      scratch[cursor] = x
      scratch[cursor + 1] = y
      cursor += 2
    }
    checksum += scratch[0] ?? 0
  }
  return checksum
}

/**
 * Build-time track baking: sort longest-lived flights first, write only active
 * flights per frame, store absolute coordinates for the first two frames and
 * second-order deltas from the third frame on.
 */
export const bakeTrack = (frames: number, flights: Flight[]): ArrayBuffer => {
  const n = flights.length
  const sorted = flights.slice().sort((a, b) => b.arrival - a.arrival)
  const activeCounts = new Uint32Array(frames)
  for (const flight of sorted) {
    for (let frame = 0; frame < flight.arrival; frame++) activeCounts[frame]! += 1
  }
  let samples = 0
  for (let frame = 0; frame < frames; frame++) samples += activeCounts[frame]!

  const raw = new ArrayBuffer(16 + n * 2 + samples * 4)
  const view = new DataView(raw)
  view.setUint32(0, TRACK_MAGIC, true)
  view.setUint32(4, frames, true)
  view.setUint32(8, n, true)
  view.setUint32(12, samples, true)
  const arrivals = new Uint16Array(raw, 16, n)
  for (let i = 0; i < n; i++) arrivals[i] = sorted[i]!.arrival
  const data = new Int16Array(raw, 16 + n * 2, samples * 2)

  const prev = new Int16Array(n * 2)
  const older = new Int16Array(n * 2)
  let offset = 0
  for (let frame = 0; frame < frames; frame++) {
    for (let i = 0; i < activeCounts[frame]!; i++) {
      const [x, y] = flightPosition(frame, sorted[i]!)
      const qx = Math.round(x * TRACK_QUANT)
      const qy = Math.round(y * TRACK_QUANT)
      const j = i * 2
      data[offset++] = frame < 2 ? qx : qx - 2 * prev[j]! + older[j]!
      data[offset++] = frame < 2 ? qy : qy - 2 * prev[j + 1]! + older[j + 1]!
      older[j] = prev[j]!
      older[j + 1] = prev[j + 1]!
      prev[j] = qx
      prev[j + 1] = qy
    }
  }
  return raw
}

/**
 * Simulates build-time gzip using CompressionStream; returns raw bytes when
 * the browser lacks compression streams.
 */
export const gzipIfAvailable = async (
  bytes: Uint8Array<ArrayBuffer>,
): Promise<TrackArtifact> => {
  if (typeof CompressionStream !== 'function') return { bytes, compressed: false }
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))
  const buffer = await new Response(stream).arrayBuffer()
  return { bytes: new Uint8Array(buffer), compressed: true }
}

/**
 * Decompresses gzip artifact bytes when the artifact is marked compressed.
 */
export const gunzipBytes = async (
  bytes: Uint8Array<ArrayBuffer>,
  compressed: boolean,
): Promise<Uint8Array<ArrayBuffer>> => {
  if (!compressed) return bytes
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  const buffer = await new Response(stream).arrayBuffer()
  return new Uint8Array(buffer)
}

/**
 * Runtime track reader: decompresses, restores second-order deltas in place
 * so playback can index directly by frame without recomputing paths.
 */
export const readTrack = async (artifact: TrackArtifact): Promise<RestoredTrack> => {
  const raw = await gunzipBytes(artifact.bytes, artifact.compressed)
  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength)
  if (view.getUint32(0, true) !== TRACK_MAGIC) throw new Error('Invalid track header')
  const frames = view.getUint32(4, true)
  const n = view.getUint32(8, true)
  const samples = view.getUint32(12, true)
  const arrivals = new Uint16Array(raw.buffer, raw.byteOffset + 16, n)
  const data = new Int16Array(raw.buffer, raw.byteOffset + 16 + n * 2, samples * 2)
  const prev = new Int16Array(n * 2)
  const older = new Int16Array(n * 2)
  let active = n
  let offset = 0
  for (let frame = 0; frame < frames; frame++) {
    while (active > 0 && arrivals[active - 1]! <= frame) active -= 1
    for (let i = 0; i < active; i++) {
      const j = i * 2
      const x = frame < 2 ? data[offset]! : data[offset]! + 2 * prev[j]! - older[j]!
      const y = frame < 2 ? data[offset + 1]! : data[offset + 1]! + 2 * prev[j + 1]! - older[j + 1]!
      data[offset++] = x
      data[offset++] = y
      older[j] = prev[j]!
      older[j + 1] = prev[j + 1]!
      prev[j] = x
      prev[j + 1] = y
    }
  }
  return { frames, arrivals, positions: data }
}
