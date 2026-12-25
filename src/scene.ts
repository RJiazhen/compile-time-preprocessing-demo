import {
  POSTER_ASPECTS,
  POSTER_COUNT,
  POSTER_PALETTES,
  POSTER_TILE_EDGE,
  RING_POSTER_GROUPS,
  type RingScenePreset,
} from './constants.ts'
import { createCanvas } from './dom.ts'

/** One slot (colored block target) in the concentric-ring layout. */
export interface Slot {
  x: number
  y: number
  w: number
  h: number
  poster: number
  arrival: number
}

/** Metadata plus the small poster tile used to paint one block. */
export interface Poster {
  id: string
  index: number
  aspect: number
  palette: string[]
  tile: HTMLCanvasElement
}

/** Geometry of the horizontal start row of blocks. */
export interface StartLayout {
  startW: number
  startH: number
  gap: number
  rowPitch: number
  capacity: number
  bandTop: number
  rows: number
  bandHeight: number
}

/** Complete deterministic fake scene generated from one preset. */
export interface RingScene {
  preset: RingScenePreset
  layer: { width: number; height: number }
  frames: number
  slots: Slot[]
  posters: Poster[]
  startLayout: StartLayout
  centerX: number
  centerY: number
}

/** Precomputed path parameters for one block's flight. */
export interface Flight {
  arrival: number
  targetX: number
  targetY: number
  spawnX: number
  spawnY: number
  sway: number
  lift: number
}

/** Cached 64 px poster tiles, generated before any timing starts. */
let posterTilesCache: HTMLCanvasElement[] | null = null

/**
 * Deterministic PRNG so the same seed always yields the same fake data.
 */
export const mulberry32 = (seed: number): (() => number) => {
  let a = seed >>> 0
  return function () {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Builds the fake poster catalog (id, aspect ratio, palette, empty tile slot).
 */
export const createFakePosters = (): Poster[] => {
  return Array.from({ length: POSTER_COUNT }, (_, index) => ({
    id: 'P' + String(index + 1).padStart(2, '0'),
    index,
    aspect: POSTER_ASPECTS[index % POSTER_ASPECTS.length]!,
    palette: POSTER_PALETTES[index % POSTER_PALETTES.length]!,
    tile: createCanvas(1, 1),
  }))
}

/**
 * Draws one procedural fake poster up to maxEdge long side, returning the
 * canvas and its dimensions; no external image assets are required.
 */
export const drawFakePoster = (
  poster: Poster,
  maxEdge: number,
): { canvas: HTMLCanvasElement; width: number; height: number } => {
  let width: number
  let height: number
  if (poster.aspect >= 1) {
    width = maxEdge
    height = Math.round(maxEdge / poster.aspect)
  } else {
    height = maxEdge
    width = Math.round(maxEdge * poster.aspect)
  }
  const canvas = createCanvas(width, height)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D context is unavailable')
  const rnd = mulberry32(9001 + poster.index * 131)
  const [bg, mid, accent, light] = poster.palette as [string, string, string, string]

  const bgGradient = ctx.createLinearGradient(0, 0, width, height)
  bgGradient.addColorStop(0, bg)
  bgGradient.addColorStop(0.55, mid)
  bgGradient.addColorStop(1, accent)
  ctx.fillStyle = bgGradient
  ctx.fillRect(0, 0, width, height)

  // Translucent circles and diagonal stripes give each poster enough detail.
  for (let i = 0; i < 5; i++) {
    ctx.beginPath()
    ctx.arc(rnd() * width, rnd() * height * 0.8, height * (0.12 + rnd() * 0.22), 0, Math.PI * 2)
    ctx.fillStyle = light + '1f'
    ctx.fill()
  }
  ctx.save()
  ctx.translate(width / 2, height / 2)
  ctx.rotate(-Math.PI / 7 - rnd() * 0.3)
  const span = Math.max(width, height) * 1.5
  for (let i = -7; i <= 7; i++) {
    ctx.fillStyle = i % 2 === 0 ? light + '24' : accent + '33'
    ctx.fillRect(-span / 2, i * height * 0.075, span, height * (0.012 + rnd() * 0.02))
  }
  ctx.restore()

  // Sine waves.
  ctx.lineWidth = Math.max(2, height * 0.006)
  ctx.strokeStyle = light + '99'
  for (let wave = 0; wave < 3; wave++) {
    const baseY = height * (0.3 + wave * 0.08)
    ctx.beginPath()
    for (let x = 0; x <= width; x += 8) {
      const y = baseY + Math.sin((x / width) * Math.PI * (3 + wave) + poster.index) * height * 0.035
      if (x === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
  }

  // Dark bottom overlay plus poster id so the texture has dark and light pixels.
  const shade = ctx.createLinearGradient(0, height * 0.5, 0, height)
  shade.addColorStop(0, 'rgba(2,6,23,0)')
  shade.addColorStop(1, 'rgba(2,6,23,0.82)')
  ctx.fillStyle = shade
  ctx.fillRect(0, height * 0.5, width, height * 0.5)
  const pad = width * 0.075
  ctx.fillStyle = '#f8fafc'
  ctx.font = '800 ' + Math.round(Math.min(width * 0.16, height * 0.12)) + 'px system-ui, sans-serif'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(poster.id, pad, height - pad * 1.9)
  ctx.fillStyle = light + 'cc'
  ctx.font = '600 ' + Math.round(height * 0.032) + 'px system-ui, sans-serif'
  ctx.fillText('FAKE TOUR ' + (poster.index + 1), pad, height - pad)

  return { canvas, width, height }
}

/**
 * Lazily builds and caches the small poster tiles before measurement begins.
 */
export const ensurePosterTiles = (posters: Poster[]): HTMLCanvasElement[] => {
  if (posterTilesCache !== null) return posterTilesCache
  posterTilesCache = posters.map((poster) => drawFakePoster(poster, POSTER_TILE_EDGE).canvas)
  return posterTilesCache
}

/**
 * Computes the horizontal start-band layout for slotCount blocks: narrow
 * blocks packed in centered rows along the bottom of the layer.
 */
export const computeStartLayout = (preset: RingScenePreset, slotCount: number): StartLayout => {
  const blockSize = preset.blockSize
  const startW = Math.max(3, Math.floor(blockSize * 0.58))
  const startH = blockSize
  const gap = Math.max(1, Math.round(blockSize * 0.09))
  const rowPitch = startH + Math.max(2, Math.round(blockSize * 0.2))
  const maxCapacity = Math.max(1, Math.floor((preset.layerWidth - 24) / (startW + gap)))
  const rows = Math.ceil(slotCount / maxCapacity)
  const capacity = Math.ceil(slotCount / rows)
  const bandHeight = rows * rowPitch - (rowPitch - startH)
  const bandTop = preset.layerHeight - 18 - bandHeight
  return { startW, startH, gap, rowPitch, capacity, bandTop, rows, bandHeight }
}

/**
 * Generates the deterministic fake scene: colored block slots on concentric
 * rings, with arrival frames sweeping ring by ring, plus the start-row layout.
 */
export const createFakeScene = (preset: RingScenePreset): RingScene => {
  const posters = createFakePosters()
  const tiles = ensurePosterTiles(posters)
  posters.forEach((poster, index) => {
    poster.tile = tiles[index]!
  })

  const layer = { width: preset.layerWidth, height: preset.layerHeight }
  const totalSlots = preset.ringCounts.reduce((sum, count) => sum + count, 0)
  const startLayout = computeStartLayout(preset, totalSlots)
  const centerX = layer.width / 2
  const maxRadius = Math.max(
    ...preset.ringCounts.map(
      (count) => (count * preset.blockSize * preset.gapFactor) / (2 * Math.PI),
    ),
  )
  const maxExtent = maxRadius + preset.blockSize * Math.SQRT1_2 + 12
  // Center the rings in the space left above the start band when they fit.
  const centerY = Math.max(maxExtent, startLayout.bandTop / 2)

  const slots: Slot[] = []
  const ringTotal = preset.ringCounts.length
  preset.ringCounts.forEach((count, ring) => {
    const radius = (count * preset.blockSize * preset.gapFactor) / (2 * Math.PI)
    const posterGroup = RING_POSTER_GROUPS[ring % RING_POSTER_GROUPS.length]!
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 - Math.PI / 2
      const poster =
        posterGroup[Math.floor((i / count) * posterGroup.length) % posterGroup.length]!
      // Rings land in sequence from inner to outer, sweeping clockwise inside each ring.
      const ringStart = 0.04 + (ring / ringTotal) * 0.78
      const ringSpan = (0.78 / ringTotal) * 0.95
      const t = ringStart + (i / count) * ringSpan
      const arrival = Math.max(2, Math.min(preset.frames - 1, Math.round(t * preset.frames)))
      slots.push({
        x: Math.round(centerX + Math.cos(angle) * radius - preset.blockSize / 2),
        y: Math.round(centerY + Math.sin(angle) * radius - preset.blockSize / 2),
        w: preset.blockSize,
        h: preset.blockSize,
        poster,
        arrival,
      })
    }
  })

  return { preset, layer, frames: preset.frames, slots, posters, startLayout, centerX, centerY }
}

/**
 * Cubic ease-in-out curve used by the flight trajectory.
 */
export const easeInOutCubic = (t: number): number => {
  const c = Math.min(1, Math.max(0, t))
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2
}

/**
 * Builds one flight per slot: spawn in the horizontal bottom rows and fly
 * with an upward arc and slight lateral sway into the concentric-ring slot.
 */
export const createFlights = (scene: RingScene): Flight[] => {
  const { slots, layer, startLayout } = scene
  return slots.map((slot, index) => {
    const row = Math.floor(index / startLayout.capacity)
    const col = index % startLayout.capacity
    const itemsInRow = Math.min(startLayout.capacity, slots.length - row * startLayout.capacity)
    const rowWidth =
      itemsInRow * startLayout.startW + Math.max(0, itemsInRow - 1) * startLayout.gap
    const left = (layer.width - rowWidth) / 2
    const spawnX = left + col * (startLayout.startW + startLayout.gap) + startLayout.startW / 2
    const spawnY = startLayout.bandTop + row * startLayout.rowPitch + startLayout.startH / 2
    const targetX = slot.x + slot.w / 2
    const targetY = slot.y + slot.h / 2
    const distance = Math.hypot(targetX - spawnX, targetY - spawnY)
    return {
      arrival: slot.arrival,
      targetX,
      targetY,
      spawnX,
      spawnY,
      sway: ((index % 7) - 3) * layer.width * 0.007,
      lift: distance * 0.16 + layer.height * 0.02,
    }
  })
}

/**
 * Position of one flying block at the given frame (center coordinates).
 */
export const flightPosition = (frame: number, flight: Flight): [number, number] => {
  const u = easeInOutCubic(frame / flight.arrival)
  const swing = Math.sin(u * Math.PI)
  return [
    flight.spawnX + (flight.targetX - flight.spawnX) * u + swing * flight.sway,
    flight.spawnY + (flight.targetY - flight.spawnY) * u - swing * flight.lift,
  ]
}
