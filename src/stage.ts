import { STAGE_HOLD_FRAMES } from './constants.ts'
import {
  easeInOutCubic,
  flightPosition,
  type Flight,
  type RingScene,
} from './scene.ts'

/** Mutable playback state for the concentric-ring stage animation. */
export interface StageController {
  /** Swaps in a new scene and restarts playback at frame 0. */
  setScene: (scene: RingScene, flights: Flight[]) => void
  /** Pauses or resumes frame advancement. */
  setPaused: (paused: boolean) => void
  /** Restarts playback from frame 0. */
  restart: () => void
}

/**
 * Creates a self-looping Canvas 2D stage where narrow blocks start packed in
 * horizontal bottom rows and fly one by one into concentric rings.
 */
export const createStage = (canvas: HTMLCanvasElement): StageController => {
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D context is unavailable')

  let scene: RingScene | null = null
  let flights: Flight[] = []
  let currentFrame = 0
  let frameAccumulator = 0
  let lastTime = 0
  let paused = false

  /** Draws faint concentric guide circles for the target slots. */
  const drawRingGuides = (targetScene: RingScene): void => {
    const counts = new Map<number, number>()
    for (const slot of targetScene.slots) {
      const cx = slot.x + slot.w / 2
      const cy = slot.y + slot.h / 2
      const radius = Math.round(Math.hypot(cx - targetScene.centerX, cy - targetScene.centerY))
      counts.set(radius, (counts.get(radius) ?? 0) + 1)
    }
    ctx.save()
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)'
    ctx.lineWidth = 1
    for (const [radius, count] of counts) {
      if (count < 6) continue
      ctx.beginPath()
      ctx.arc(targetScene.centerX, targetScene.centerY, radius, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.restore()
  }

  /**
   * Paints one frame: landed blocks sit in their slots while remaining blocks
   * are interpolated along their flight paths from the bottom rows.
   */
  const drawFrame = (frame: number): void => {
    if (!scene) return
    const { layer, slots, posters, startLayout } = scene
    ctx.clearRect(0, 0, layer.width, layer.height)

    const bg = ctx.createLinearGradient(0, 0, 0, layer.height)
    bg.addColorStop(0, '#0b1222')
    bg.addColorStop(1, '#111b33')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, layer.width, layer.height)

    drawRingGuides(scene)

    // Landed blocks first so flying blocks stay visible on top.
    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i]!
      if (frame < slot.arrival) continue
      ctx.drawImage(posters[slot.poster]!.tile, slot.x, slot.y, slot.w, slot.h)
    }

    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i]!
      const flight = flights[i]!
      if (frame >= slot.arrival) continue
      const [cx, cy] = flightPosition(frame, flight)
      const u = easeInOutCubic(frame / flight.arrival)
      const w = startLayout.startW + (slot.w - startLayout.startW) * u
      const h = startLayout.startH + (slot.h - startLayout.startH) * u
      ctx.drawImage(posters[slot.poster]!.tile, cx - w / 2, cy - h / 2, w, h)
    }

    // Bottom band divider / status text for clarity.
    ctx.save()
    ctx.fillStyle = 'rgba(148, 163, 184, 0.35)'
    ctx.font = '600 13px system-ui, sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText(
      '水平色块队列 → 同心圆拼接  ·  ' + Math.min(frame, scene.frames) + ' / ' + scene.frames + ' 帧',
      18,
      28,
    )
    ctx.restore()
  }

  /** Animation loop advancing the frame clock and looping after the hold. */
  const tick = (time: number): void => {
    if (lastTime === 0) lastTime = time
    const dt = Math.min(50, time - lastTime)
    lastTime = time
    if (!paused && scene) {
      frameAccumulator += dt * 0.06 // ~60 fps -> 0.06 frames per ms
      const advance = Math.floor(frameAccumulator)
      frameAccumulator -= advance
      currentFrame += advance
      const total = scene.frames + STAGE_HOLD_FRAMES
      if (currentFrame >= total) currentFrame -= total
      drawFrame(currentFrame)
    }
    requestAnimationFrame(tick)
  }

  /** Replaces the active scene and resets the playback clock. */
  const setScene = (nextScene: RingScene, nextFlights: Flight[]): void => {
    scene = nextScene
    flights = nextFlights
    canvas.width = nextScene.layer.width
    canvas.height = nextScene.layer.height
    currentFrame = 0
    frameAccumulator = 0
    lastTime = 0
    drawFrame(0)
  }

  /** Toggles paused state; resumes immediately when unpaused. */
  const setPaused = (nextPaused: boolean): void => {
    paused = nextPaused
  }

  /** Resets the clock to frame 0 and redraws the starting horizontal rows. */
  const restart = (): void => {
    currentFrame = 0
    frameAccumulator = 0
    drawFrame(0)
  }

  requestAnimationFrame(tick)

  return { setScene, setPaused, restart }
}
