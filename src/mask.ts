import { MASK_PIXELS_PER_ROW, MASK_ROW_HEIGHT } from './constants.ts'
import type { RingScene } from './scene.ts'

/** Landing-frame texture: each pixel stores the earliest frame covering it. */
export interface LandingMap {
  width: number
  height: number
  data: Uint16Array
}

/**
 * Client-side landing-map builder: each pixel records the earliest arrival
 * frame among slots covering it, expanding slots by one mask row to close
 * thin gaps between adjacent blocks.
 */
export const buildLandingMap = (scene: RingScene): LandingMap => {
  const rowHeight = MASK_ROW_HEIGHT
  const rows = scene.layer.height / rowHeight
  const height = Math.round(rows * MASK_PIXELS_PER_ROW)
  const width = Math.ceil((height * scene.layer.width) / scene.layer.height)
  const data = new Uint16Array(width * height).fill(65535)
  const sx = width / scene.layer.width
  const sy = height / scene.layer.height
  for (const slot of scene.slots) {
    const cx = slot.x + slot.w / 2
    const cy = slot.y + slot.h / 2
    const dx = slot.w / 2 + rowHeight
    const dy = slot.h / 2 + rowHeight
    const left = Math.max(0, Math.floor((cx - dx) * sx))
    const right = Math.min(width, Math.ceil((cx + dx) * sx))
    const top = Math.max(0, Math.floor((cy - dy) * sy))
    const bottom = Math.min(height, Math.ceil((cy + dy) * sy))
    for (let row = top; row < bottom; row++) {
      for (let col = left; col < right; col++) {
        const index = row * width + col
        if (slot.arrival < (data[index] ?? 65535)) data[index] = slot.arrival
      }
    }
  }
  return { width, height, data }
}

/**
 * Packs a landing map as an 8-byte width/height header plus Uint16 pixels.
 */
export const packLandingMap = (map: LandingMap): Uint8Array => {
  const bytes = new Uint8Array(8 + map.data.byteLength)
  const view = new DataView(bytes.buffer)
  view.setUint32(0, map.width, true)
  view.setUint32(4, map.height, true)
  bytes.set(new Uint8Array(map.data.buffer, map.data.byteOffset, map.data.byteLength), 8)
  return bytes
}

/**
 * Reads a landing-map artifact into a Uint16Array ready for texture upload.
 */
export const readLandingMap = (bytes: Uint8Array): LandingMap => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const width = view.getUint32(0, true)
  const height = view.getUint32(4, true)
  const start = bytes.byteOffset + 8
  const data = new Uint16Array(bytes.buffer.slice(start, start + width * height * 2))
  return { width, height, data }
}
