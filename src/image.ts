import { DEMO_SOURCE_EDGE, DEMO_VARIANT_EDGE } from './constants.ts'
import { canvasToBlob, createCanvas } from './dom.ts'
import { createFakePosters, drawFakePoster, type Poster } from './scene.ts'

/** Blob wrapper for one fake image plus its real pixel dimensions. */
export interface ImageEntry {
  blob: Blob
  width: number
  height: number
}

/** Fake poster media: 900 px originals plus pre-generated 640 px variants. */
export interface PosterMedia {
  posters: Poster[]
  sources: ImageEntry[]
  variants: ImageEntry[]
}

/** Lazily built fake posters and their two size tiers, shared across runs. */
let posterMediaPromise: Promise<PosterMedia> | null = null

/**
 * Lazily generates fake 900 px poster blobs and their build-time 640 px
 * variants; cached so repeated runs do not regenerate media.
 */
export const ensurePosterMedia = (): Promise<PosterMedia> => {
  if (posterMediaPromise) return posterMediaPromise
  posterMediaPromise = (async () => {
    const posters = createFakePosters()
    const sources: ImageEntry[] = []
    const variants: ImageEntry[] = []
    for (const poster of posters) {
      const source = drawFakePoster(poster, DEMO_SOURCE_EDGE)
      const sourceBlob = await canvasToBlob(source.canvas)
      const scale = DEMO_VARIANT_EDGE / Math.max(source.width, source.height)
      const variantWidth = Math.max(1, Math.round(source.width * scale))
      const variantHeight = Math.max(1, Math.round(source.height * scale))
      const variantCanvas = createCanvas(variantWidth, variantHeight)
      const variantCtx = variantCanvas.getContext('2d')
      if (!variantCtx) throw new Error('Canvas 2D context is unavailable')
      variantCtx.imageSmoothingQuality = 'high'
      variantCtx.drawImage(source.canvas, 0, 0, variantWidth, variantHeight)
      const variantBlob = await canvasToBlob(variantCanvas)
      source.canvas.width = 0
      source.canvas.height = 0
      sources.push({ blob: sourceBlob, width: source.width, height: source.height })
      variants.push({ blob: variantBlob, width: variantWidth, height: variantHeight })
    }
    return { posters, sources, variants }
  })()
  return posterMediaPromise
}

/**
 * Client-side path: decodes each original image then resizes it to the
 * 640 px long edge (decode + resize in two steps), returning elapsed ms.
 */
export const measureResizeClient = async (media: PosterMedia): Promise<number> => {
  const start = performance.now()
  for (const source of media.sources) {
    const bitmap = await createImageBitmap(source.blob)
    const scale = DEMO_VARIANT_EDGE / Math.max(bitmap.width, bitmap.height)
    const resized = await createImageBitmap(bitmap, {
      resizeWidth: Math.max(1, Math.round(bitmap.width * scale)),
      resizeHeight: Math.max(1, Math.round(bitmap.height * scale)),
      resizeQuality: 'high',
    })
    bitmap.close()
    resized.close()
  }
  return performance.now() - start
}

/**
 * Runtime path: decodes pre-generated variants without any resizing step.
 */
export const measureVariantLoad = async (media: PosterMedia): Promise<number> => {
  const start = performance.now()
  const bitmaps: ImageBitmap[] = []
  for (const variant of media.variants) bitmaps.push(await createImageBitmap(variant.blob))
  const elapsed = performance.now() - start
  for (const bitmap of bitmaps) bitmap.close()
  return elapsed
}
