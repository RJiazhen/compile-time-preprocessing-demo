import './styles.css'
import { SCENE_PRESETS, type ScenePresetId } from './constants.ts'
import { formatBytes, formatMs, nextFrame, requireElementById } from './dom.ts'
import { ensurePosterMedia, measureResizeClient, measureVariantLoad } from './image.ts'
import { buildLandingMap, packLandingMap, readLandingMap } from './mask.ts'
import { packBlocks, readBlocks } from './plan.ts'
import {
  buildPortraitAsset,
  measureBlockFrame,
  measureImageFrame,
  paintPortraitBlocks,
} from './portrait.ts'
import { createFakeScene, createFlights, ensurePosterTiles, type RingScene } from './scene.ts'
import { createStage } from './stage.ts'
import { bakeTrack, computeTrackOnTheFly, gzipIfAvailable, readTrack } from './track.ts'

/** Timing and volume result of one artificial preprocessing item. */
interface ItemResult {
  client: number
  addedBytes: number
  load: number
  detail: string
}

const byId = <T extends HTMLElement>(id: string): T => requireElementById<T>(id)

const stageCanvas = byId<HTMLCanvasElement>('stage-canvas')
const stage = createStage(stageCanvas)
const scaleSelect = byId<HTMLSelectElement>('scale')
const runButton = byId<HTMLButtonElement>('run')
const toggleButton = byId<HTMLButtonElement>('toggle')
const statusEl = byId<HTMLSpanElement>('status')

let running = false
let portraitBitmap: ImageBitmap | null = null
let paused = false

/**
 * Renders one timing/volume card for the given preprocessing item.
 */
const renderItem = (id: string, result: ItemResult): void => {
  byId(id + '-client').textContent = formatMs(result.client)
  byId(id + '-bytes').textContent =
    result.addedBytes === 0 ? '–' : formatBytes(result.addedBytes)
  byId(id + '-load').textContent = formatMs(result.load)
  const save = byId(id + '-save')
  const saved = result.client - result.load
  save.textContent = (saved >= 0 ? '' : '-') + formatMs(Math.abs(saved))
  save.parentElement?.classList.toggle('negative', saved < 0)
  byId(id + '-detail').textContent = result.detail
}

/**
 * Sums all item results into the four top summary cards.
 */
const renderTotals = (results: Record<string, ItemResult>): void => {
  let client = 0
  let bytes = 0
  let load = 0
  for (const result of Object.values(results)) {
    client += result.client
    bytes += result.addedBytes
    load += result.load
  }
  const saved = client - load
  byId('sum-client').textContent = formatMs(client)
  byId('sum-bytes').textContent = formatBytes(bytes)
  byId('sum-load').textContent = formatMs(load)
  byId('sum-save').textContent = (saved >= 0 ? '' : '-') + formatMs(Math.abs(saved))
  byId('sum-save').style.color = saved >= 0 ? '' : '#a33a3a'
  byId('sum-save-note').textContent =
    saved >= 0 ? '客户端现算 − 读取产物' : '读取产物反而比现算更贵'
}

/**
 * Draws the same flat portrait onto the per-block preview and the merged
 * preview so the two rendering paths can be compared side by side.
 */
const renderPreview = (scene: RingScene, bitmap: ImageBitmap): void => {
  const left = byId<HTMLCanvasElement>('preview-blocks')
  const right = byId<HTMLCanvasElement>('preview-image')
  left.width = right.width = scene.layer.width
  left.height = right.height = scene.layer.height
  const leftCtx = left.getContext('2d')
  if (!leftCtx) throw new Error('Canvas 2D context is unavailable')
  paintPortraitBlocks(leftCtx, scene)
  const rightCtx = right.getContext('2d')
  if (!rightCtx) throw new Error('Canvas 2D context is unavailable')
  rightCtx.clearRect(0, 0, right.width, right.height)
  rightCtx.drawImage(bitmap, 0, 0)
}

/**
 * Runs all five measurements in order for the selected scale preset, updates
 * the ledger cards, and swaps the stage animation to the generated scene.
 */
const runExperiment = async (): Promise<void> => {
  if (running) return
  running = true
  runButton.disabled = true
  statusEl.textContent = '准备假素材…'
  await nextFrame()

  const preset = SCENE_PRESETS[scaleSelect.value as ScenePresetId]
  const media = await ensurePosterMedia()
  ensurePosterTiles(media.posters)
  const results: Record<string, ItemResult> = {}

  try {
    statusEl.textContent = '测量 01 槽位与块计划…'
    await nextFrame()
    let scene: RingScene
    {
      const start = performance.now()
      scene = createFakeScene(preset)
      const client = performance.now() - start
      const planBytes = packBlocks(scene.slots)
      const loadStart = performance.now()
      const parsed = readBlocks(planBytes)
      const load = performance.now() - loadStart
      if (parsed.length !== scene.slots.length) throw new Error('Plan round-trip mismatch')
      results.plan = {
        client,
        addedBytes: planBytes.byteLength,
        load,
        detail:
          scene.slots.length +
          ' 个槽位 · ' +
          preset.ringCounts.length +
          ' 层同心圆 · ' +
          scene.posters.length +
          ' 种假海报',
      }
      renderItem('plan', results.plan)
    }

    const flights = createFlights(scene)
    stage.setScene(scene, flights)

    statusEl.textContent = '测量 02 逐帧飞行轨迹…'
    await nextFrame()
    {
      const clientStart = performance.now()
      computeTrackOnTheFly(scene.frames, flights)
      const client = performance.now() - clientStart
      const rawTrack = bakeTrack(scene.frames, flights)
      const artifact = await gzipIfAvailable(new Uint8Array(rawTrack))
      const loadStart = performance.now()
      await readTrack(artifact)
      const load = performance.now() - loadStart
      results.track = {
        client,
        addedBytes: artifact.bytes.byteLength,
        load,
        detail:
          scene.frames +
          ' 帧 · ' +
          flights.length +
          ' 个飞行色块 · 每帧现算约 ' +
          formatMs(client / scene.frames) +
          ' · 原始 ' +
          formatBytes(rawTrack.byteLength) +
          ' → ' +
          formatBytes(artifact.bytes.byteLength) +
          (artifact.compressed ? '（gzip）' : '（当前浏览器无 gzip 支持）'),
      }
      renderItem('track', results.track)
    }

    statusEl.textContent = '测量 03 成品画像…'
    await nextFrame()
    {
      const blockMs = measureBlockFrame(scene)
      const portraitAsset = await buildPortraitAsset(scene)
      const decodeStart = performance.now()
      if (portraitBitmap) portraitBitmap.close()
      portraitBitmap = await createImageBitmap(portraitAsset.blob)
      const decodeMs = performance.now() - decodeStart
      const blitMs = measureImageFrame(portraitBitmap, scene.layer.width, scene.layer.height)
      const client = blockMs * scene.frames
      const load = decodeMs + blitMs * scene.frames
      results.portrait = {
        client,
        addedBytes: portraitAsset.blob.size,
        load,
        detail:
          '按 ' +
          scene.frames +
          ' 帧估算 · 逐块 ' +
          formatMs(blockMs) +
          '/帧 → 贴图 ' +
          formatMs(blitMs) +
          '/帧 · 解码 ' +
          formatMs(decodeMs),
      }
      renderItem('portrait', results.portrait)
      renderPreview(scene, portraitBitmap)
    }

    statusEl.textContent = '测量 04 到达帧纹理…'
    await nextFrame()
    {
      const clientStart = performance.now()
      const map = buildLandingMap(scene)
      const client = performance.now() - clientStart
      const maskBytes = packLandingMap(map)
      const loadStart = performance.now()
      const loaded = readLandingMap(maskBytes)
      const load = performance.now() - loadStart
      if (loaded.width !== map.width || loaded.height !== map.height) {
        throw new Error('Mask round-trip mismatch')
      }
      results.mask = {
        client,
        addedBytes: maskBytes.byteLength,
        load,
        detail:
          map.width +
          '×' +
          map.height +
          ' 个 Uint16 像素 · ' +
          scene.slots.length +
          ' 个槽位向外扩一行',
      }
      renderItem('mask', results.mask)
    }

    statusEl.textContent = '测量 05 海报小尺寸变体…'
    await nextFrame()
    {
      const client = await measureResizeClient(media)
      const load = await measureVariantLoad(media)
      const sourceBytes = media.sources.reduce((sum, source) => sum + source.blob.size, 0)
      const variantBytes = media.variants.reduce((sum, variant) => sum + variant.blob.size, 0)
      results.image = {
        client,
        addedBytes: variantBytes,
        load,
        detail:
          media.variants.length +
          ' 张假海报 · 原图 ' +
          formatBytes(sourceBytes) +
          ' · 另加 640 变体一组',
      }
      renderItem('image', results.image)
    }

    byId('dataset').textContent =
      '当前规模：' +
      preset.ringCounts.length +
      ' 层同心圆 · ' +
      scene.slots.length +
      ' 个槽位 · ' +
      scene.frames +
      ' 帧 · ' +
      scene.posters.length +
      ' 张假海报 · 海报变体按 900 → 640 演示'
    renderTotals(results)
    statusEl.textContent = '完成'
  } catch (error) {
    statusEl.textContent = '运行失败：' + (error instanceof Error ? error.message : error)
    console.error(error)
  } finally {
    running = false
    runButton.disabled = false
  }
}

/**
 * Pauses or resumes the concentric-ring stage animation.
 */
const togglePause = (): void => {
  paused = !paused
  stage.setPaused(paused)
  toggleButton.textContent = paused ? '继续动画' : '暂停动画'
}

runButton.addEventListener('click', runExperiment)
scaleSelect.addEventListener('change', runExperiment)
toggleButton.addEventListener('click', togglePause)
runExperiment()
