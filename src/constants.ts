/** Supported data-scale preset ids. */
export type ScenePresetId = 'small' | 'medium' | 'large'

/** Ring-layout and measurement parameters for one demo scene preset. */
export interface RingScenePreset {
  id: ScenePresetId
  label: string
  ringCounts: number[]
  blockSize: number
  gapFactor: number
  layerWidth: number
  layerHeight: number
  frames: number
}

/** Logical canvas width shared by the stage and portrait previews. */
export const LAYER_WIDTH = 1100

/** Logical canvas height shared by the stage and portrait previews. */
export const LAYER_HEIGHT = 680

/** Fixed-point scale for quantizing flight coordinates into Int16 samples. */
export const TRACK_QUANT = 8

/** FourCC header magic ('TKR1') for baked flight-track binaries. */
export const TRACK_MAGIC = 0x4b525431

/** Landing-frame texture pixels sampled per 10 px row of the layer. */
export const MASK_PIXELS_PER_ROW = 4

/** Logical layer height represented by a masked row step. */
export const MASK_ROW_HEIGHT = 10

/** Number of procedural fake posters available to the scene. */
export const POSTER_COUNT = 12

/** Long edge of the small poster tile drawn into portrait slots. */
export const POSTER_TILE_EDGE = 64

/** Long edge of the simulated source poster (900 px tier). */
export const DEMO_SOURCE_EDGE = 900

/** Long edge of the pre-generated poster variant (640 px tier). */
export const DEMO_VARIANT_EDGE = 640

/** Number of portrait frames sampled to estimate per-frame block painting cost. */
export const PAINT_SAMPLE_FRAMES = 16

/** Frames held on the final circle before the stage animation loops. */
export const STAGE_HOLD_FRAMES = 48

/** Preset sizes for the horizontal-block-to-concentric-rings scene. */
export const SCENE_PRESETS: Record<ScenePresetId, RingScenePreset> = {
  small: {
    id: 'small',
    label: '小 · 5 圈 150 块 · 180 帧',
    ringCounts: [18, 24, 30, 36, 42],
    blockSize: 28,
    gapFactor: 1.28,
    layerWidth: LAYER_WIDTH,
    layerHeight: LAYER_HEIGHT,
    frames: 180,
  },
  medium: {
    id: 'medium',
    label: '中 · 8 圈 360 块 · 360 帧',
    ringCounts: [24, 30, 36, 42, 48, 54, 60, 66],
    blockSize: 18,
    gapFactor: 1.28,
    layerWidth: LAYER_WIDTH,
    layerHeight: LAYER_HEIGHT,
    frames: 360,
  },
  large: {
    id: 'large',
    label: '大 · 22 圈 2,046 块 · 520 帧',
    ringCounts: [30, 36, 42, 48, 54, 60, 66, 72, 78, 84, 90, 96, 102, 108, 114, 120, 126, 132, 138, 144, 150, 156],
    blockSize: 8,
    gapFactor: 1.28,
    layerWidth: LAYER_WIDTH,
    layerHeight: LAYER_HEIGHT,
    frames: 520,
  },
}

/** Procedural poster palettes: [background, mid, accent, light]. */
export const POSTER_PALETTES: string[][] = [
  ['#052e3f', '#0e7490', '#67e8f9', '#ecfeff'],
  ['#1e1b4b', '#7c3aed', '#f472b6', '#fdf4ff'],
  ['#0f172a', '#0369a1', '#bae6fd', '#f8fafc'],
  ['#2e1065', '#be185d', '#fda4af', '#fff1f2'],
  ['#042f2e', '#0f766e', '#5eead4', '#f0fdfa'],
  ['#172554', '#1d4ed8', '#93c5fd', '#eff6ff'],
  ['#3b0764', '#a21caf', '#f0abfc', '#fdf4ff'],
  ['#431407', '#c2410c', '#fdba74', '#fff7ed'],
  ['#1a2e05', '#4d7c0f', '#bef264', '#f7fee7'],
  ['#3f1d0b', '#b45309', '#fcd34d', '#fffbeb'],
  ['#0b1f3a', '#2563eb', '#60a5fa', '#eff6ff'],
  ['#2b0a1f', '#9d174d', '#f9a8d4', '#fdf2f8'],
]

/** Poster aspect ratios cycled across fake posters. */
export const POSTER_ASPECTS: number[] = [0.75, 1, 4 / 3]

/** Distinct poster-color families assigned ring by ring. */
export const RING_POSTER_GROUPS: number[][] = [
  [0, 2, 4],
  [1, 6, 3],
  [7, 9, 11],
  [8, 5, 10],
  [2, 6, 10],
]
