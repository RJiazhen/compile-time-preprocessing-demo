import { PAINT_SAMPLE_FRAMES } from './constants.ts'
import { canvasToBlob, createCanvas } from './dom.ts'
import type { RingScene } from './scene.ts'

/** Pre-rendered composite portrait image: WebP blob plus its pixel dimensions. */
export interface PortraitAsset {
  blob: Blob
  width: number
  height: number
}

/**
 * Paints all slots with their poster tiles; shared by the client-side per-frame
 * path and build-time portrait rendering so both draw identical output.
 */
export const paintPortraitBlocks = (
  ctx: CanvasRenderingContext2D,
  scene: RingScene,
): void => {
  ctx.clearRect(0, 0, scene.layer.width, scene.layer.height)
  for (const slot of scene.slots) {
    ctx.drawImage(scene.posters[slot.poster]!.tile, slot.x, slot.y, slot.w, slot.h)
  }
}

/**
 * Measures average milliseconds to paint the portrait block by block (one frame).
 */
export const measureBlockFrame = (scene: RingScene): number => {
  const canvas = createCanvas(scene.layer.width, scene.layer.height)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D context is unavailable')
  paintPortraitBlocks(ctx, scene)
  ctx.getImageData(0, 0, 1, 1)
  const start = performance.now()
  for (let i = 0; i < PAINT_SAMPLE_FRAMES; i++) paintPortraitBlocks(ctx, scene)
  ctx.getImageData(0, 0, 1, 1)
  return (performance.now() - start) / PAINT_SAMPLE_FRAMES
}

/**
 * Measures average milliseconds to blit the merged portrait once (one frame).
 */
export const measureImageFrame = (
  bitmap: ImageBitmap,
  width: number,
  height: number,
): number => {
  const canvas = createCanvas(width, height)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D context is unavailable')
  ctx.drawImage(bitmap, 0, 0)
  ctx.getImageData(0, 0, 1, 1)
  const start = performance.now()
  for (let i = 0; i < PAINT_SAMPLE_FRAMES; i++) {
    ctx.clearRect(0, 0, width, height)
    ctx.drawImage(bitmap, 0, 0)
  }
  ctx.getImageData(0, 0, 1, 1)
  return (performance.now() - start) / PAINT_SAMPLE_FRAMES
}

/**
 * Build-time portrait baking: renders all blocks into one image and encodes it
 * as WebP. The runtime decodes it once and blits a single image per frame.
 */
export const buildPortraitAsset = async (scene: RingScene): Promise<PortraitAsset> => {
  const canvas = createCanvas(scene.layer.width, scene.layer.height)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D context is unavailable')
  paintPortraitBlocks(ctx, scene)
  const blob = await canvasToBlob(canvas)
  return { blob, width: scene.layer.width, height: scene.layer.height }
}
