/**
 * Looks up a required element by id and throws when it is missing.
 */
export const requireElementById = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id)
  if (!el) {
    throw new Error(`Missing required element #${id}`)
  }
  return el as T
}

/**
 * Creates an offscreen canvas sized to at least 1×1 for drawing and encoding.
 */
export const createCanvas = (width: number, height: number): HTMLCanvasElement => {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  return canvas
}

/**
 * Encodes a canvas to a WebP Blob, falling back to the browser default codec.
 */
export const canvasToBlob = (canvas: HTMLCanvasElement): Promise<Blob> => {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('canvas.toBlob failed'))
    }, 'image/webp', 0.92)
  })
}

/**
 * Yields one event-loop turn so synchronous measurements do not freeze the UI.
 */
export const nextFrame = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

/**
 * Formats a millisecond duration, keeping two decimals under 10 ms.
 */
export const formatMs = (ms: number): string => {
  if (!Number.isFinite(ms)) return '–'
  const sign = ms < 0 ? '-' : ''
  const value = Math.abs(ms)
  return sign + (value < 10 ? value.toFixed(2) : value.toFixed(1)) + ' ms'
}

/**
 * Formats a byte count into B / KB / MiB.
 */
export const formatBytes = (bytes: number): string => {
  if (!Number.isFinite(bytes)) return '–'
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / 1024 / 1024).toFixed(2) + ' MiB'
}
