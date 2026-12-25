# Architecture

## Overview

`compile-time-preprocessing-demo` is a static Canvas 2D demo for the article *编译期预处理：把客户端的计算搬到构建期*. It uses one deterministic fake scene — colored blocks queued in horizontal rows at the bottom fly up and assemble into concentric rings — and measures five kinds of data along two paths: computing on the client at runtime, or reading an artifact baked ahead of time at build time.

The app is a Vite + TypeScript single-page app with no backend. Everything (fake posters, scenes, artifacts, measurements) runs in the browser; the "build-time" path is simulated in the page so the same code can be timed side by side. Production output in `dist/` is deployed to Cloudflare Workers as [Static Assets](https://developers.cloudflare.com/workers/static-assets/) (assets-only Worker, no custom `fetch` handler).

## Modules

| Path | Responsibility |
|------|----------------|
| `index.html` | Page shell: Chinese copy, stage canvas, scale selector, pause/show controls, total cards, five item cards, two preview canvases |
| `src/main.ts` | Bootstraps the stage, wires controls, runs the five measurements in order, renders per-item cards and totals, swaps previews |
| `src/styles.css` | Layout and visual design for stage, ledger cards, previews, and responsive breakpoints |
| `src/constants.ts` | Canvas size, scale presets (ring counts / block size / frames), track and mask format constants, poster catalogs and palettes |
| `src/dom.ts` | DOM lookup, offscreen canvas creation, WebP encoding, event-loop yield, ms/byte formatters |
| `src/scene.ts` | Deterministic PRNG, procedural fake posters, start-row layout, concentric-ring slot generation with arrival frames, flight paths and eased positions |
| `src/stage.ts` | Self-looping Canvas 2D playback: draws guides, landed blocks, and flying blocks along live flight positions; holds on the final circle before looping |
| `src/plan.ts` | Slot/block plan binary: `packBlocks` / `readBlocks` (4-byte count + 9 bytes per slot) |
| `src/track.ts` | Per-frame flight tracks: client reference `computeTrackOnTheFly`, build-time `bakeTrack` (second-order delta + gzip), runtime `readTrack` restore |
| `src/portrait.ts` | Shared `paintPortraitBlocks`, per-frame block vs. merged-image timing, build-time WebP `buildPortraitAsset` |
| `src/mask.ts` | Landing-frame texture: `buildLandingMap`, `packLandingMap`, `readLandingMap` (Uint16 pixels, row-quantized to `MASK_ROW_HEIGHT = 10`) |
| `src/image.ts` | Fake poster media at 900 px and 640 px tiers; client decode+resize timing vs. variant-only decode timing |
| `wrangler.jsonc` | Workers name, compatibility date, assets directory (`./dist`), and empty `previews` block for branch Preview deploys |
| `pnpm-workspace.yaml` | Marks this directory as a pnpm workspace root so installs resolve locally |

## Data flow

```mermaid
flowchart TD
  P["Scale preset (small / medium / large)"] --> S["createFakeScene: slots + posters + start layout"]
  S --> F["createFlights: spawn row → ring slot paths"]
  S --> ST["Stage animation: draw landed + flying blocks"]
  F --> ST
  S --> I1["Measure 01 · slot plan: packBlocks / readBlocks"]
  F --> I2["Measure 02 · track: on-the-fly vs bakeTrack + gzip + readTrack"]
  S --> I3["Measure 03 · portrait: per-block draw vs WebP decode + blit"]
  S --> I4["Measure 04 · landing map: build vs pack + read"]
  M["Poster media: 900 px sources + 640 px variants"] --> I5["Measure 05 · variants: decode+resize vs decode only"]
  I1 --> T["Four total cards + net saving"]
  I2 --> T
  I3 --> T
  I4 --> T
  I5 --> T
```

1. On load, `main.ts` reads the selected preset, builds the fake scene, and starts the ring stage animation.
2. Each measurement runs sequentially, yielding to the event loop between steps:
   - **01 槽位与块计划** — `createFakeScene` timed as the client path; `packBlocks` → `readBlocks` timed as the artifact path.
   - **02 逐帧飞行轨迹** — `computeTrackOnTheFly` for every frame vs. `bakeTrack` → `gzipIfAvailable` → `readTrack`. Flights are sorted by arrival; only still-active flights are written each frame; frames 0–1 store absolute quantized coordinates, frame 2 onward store second-order deltas.
   - **03 成品画像** — `measureBlockFrame` (average per-block frame) × frames vs. WebP decode once + `measureImageFrame` × frames. Both preview canvases then render the block-by-block and merged portraits.
   - **04 到达帧纹理** — `buildLandingMap` timed vs. `packLandingMap` → `readLandingMap`.
   - **05 海报小尺寸变体** — `measureResizeClient` (decode 900 px poster + resize to 640 px long edge) vs. `measureVariantLoad` (decode 640 px variants only).
3. Results populate the five item cards and are summed into the four total cards (`客户端现算 / 新增传输 / 读取产物 / 净节省`).
4. Changing the scale dropdown or clicking 重新运行对比 restarts the run and rebuilds the stage scene; 暂停动画 toggles `stage.setPaused`.

## Scene geometry and formats

- Layer is fixed at `1100×680`. Each preset defines ring block counts, block size, and frame count:
  - **small**: 5 rings `[18, 24, 30, 36, 42]` = 150 blocks, 180 frames, block size 28
  - **medium**: 8 rings `[24, 30, 36, 42, 48, 54, 60, 66]` = 360 blocks, 360 frames, block size 18
  - **large**: 22 rings `[30 … 156]` = 2,046 blocks, 520 frames, block size 8
- Ring radius is derived from circumference fit (`count * blockSize * gapFactor / 2π`), arrivals sweep inner to outer ring clockwise over ~78% of the frame range, and the rest is hold time (plus `STAGE_HOLD_FRAMES = 48` frames on the final circle in the stage loop).
- **Slot plan**: little-endian, `uint32` count + 9 bytes/slot (`uint16 x`, `uint16 y`, `uint8 w`, `uint8 h`, `uint8 poster`, `uint16 arrival`).
- **Flight track**: 16-byte header (`TRACK_MAGIC`, frames, flight count, sample count) + `uint16` arrivals + `int16` quantized samples (`TRACK_QUANT = 8` px units), gzipped via `CompressionStream` when available.
- **Portrait**: `1100×680` WebP (quality 0.92) rendered from all slots.
- **Landing map**: 8-byte header (width, height) + `uint16` pixels; resolution is 1 pixel per (`MASK_ROW_HEIGHT = 10` logical px / `MASK_PIXELS_PER_ROW = 4`) row step, i.e. `440×272` for the fixed layer. Each slot expands by one mask row around its center.
- **Poster variants**: 12 procedural posters drawn at 900 px long edge, plus a 640 px long-edge variant set.

## Tech choices

- **Vite+ (`vp`) + pnpm + TypeScript** — single toolchain for dev/build/preview; no framework needed for a canvas experiment.
- **Fake data, no external assets** — posters are drawn procedurally with Canvas 2D gradients, circles, stripes, waves, and ids; scenes are deterministic via `mulberry32`, so every run measures the same input.
- **Simulated build-time path in the browser** — keeps the demo offline-friendly while showing both timing paths under identical conditions.
- **Workers Static Assets** — `assets.directory: "./dist"` with no Worker `main`; Wrangler uploads the Vite build.

## Run / build / deploy

```bash
pnpm install
pnpm dev            # local dev server (vp dev)
pnpm run typecheck  # tsc --noEmit
pnpm run build      # typecheck + vp build → dist/
pnpm preview        # serve production build locally
pnpm run deploy     # build + wrangler deploy
```

Git-connected [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/): install `pnpm install`, build `pnpm run build`, deploy `pnpm exec wrangler deploy`. Non-production branches use `npx wrangler preview`, which requires the top-level `previews` block in `wrangler.jsonc`.
