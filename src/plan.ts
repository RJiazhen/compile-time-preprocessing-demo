import type { Slot } from './scene.ts'

/** Parsed slot record produced by readBlocks. */
export type BlockPlan = Slot

/**
 * Packs the slot table into a fixed-width binary: 4-byte count followed by
 * 9 bytes per slot (uint16 x/y, uint8 w/h/poster, uint16 arrival).
 */
export const packBlocks = (slots: Slot[]): Uint8Array => {
  const bytes = new Uint8Array(4 + slots.length * 9)
  const view = new DataView(bytes.buffer)
  view.setUint32(0, slots.length, true)
  let offset = 4
  for (const slot of slots) {
    view.setUint16(offset, slot.x, true)
    view.setUint16(offset + 2, slot.y, true)
    view.setUint8(offset + 4, slot.w)
    view.setUint8(offset + 5, slot.h)
    view.setUint8(offset + 6, slot.poster)
    view.setUint16(offset + 7, slot.arrival, true)
    offset += 9
  }
  return bytes
}

/**
 * Reads the slot plan binary; this is the only runtime step needed for it.
 */
export const readBlocks = (bytes: Uint8Array): BlockPlan[] => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const count = view.getUint32(0, true)
  const slots: BlockPlan[] = new Array(count)
  let offset = 4
  for (let i = 0; i < count; i++) {
    slots[i] = {
      x: view.getUint16(offset, true),
      y: view.getUint16(offset + 2, true),
      w: view.getUint8(offset + 4),
      h: view.getUint8(offset + 5),
      poster: view.getUint8(offset + 6),
      arrival: view.getUint16(offset + 7, true),
    }
    offset += 9
  }
  return slots
}
