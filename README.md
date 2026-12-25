# Compile-time Preprocessing Demo

Companion demo for *编译期预处理：把客户端的计算搬到构建期*. It animates colored blocks flying up from horizontal rows into concentric rings and compares five kinds of data computed on the client at runtime vs. read from artifacts baked at build time.

Online demo: https://compile-time-preprocessing-demo.zc791.workers.dev/
Source: https://github.com/RJiazhen/compile-time-preprocessing-demo

## What It Shows

- **同心圆拼接动画** — every block starts in a horizontal queue at the bottom of the layer and flies in on its arrival frame; rings fill from inner to outer with ease-in-out arcs. Saved arrival frames, per-frame flight paths, and the final composite are all precomputable inputs.
- **五类可迁移数据** — each measured twice with live numbers:
  1. **槽位与块计划** — ring slot coordinates, poster choice, arrival frame packed into a fixed-width binary (9 bytes/slot).
  2. **逐帧飞行轨迹** — only still-flying blocks per frame, second-order deltas from frame 3, gzipped; runtime decompresses and restores in place.
  3. **成品画像** — all slots rendered into one WebP at build time; runtime decodes once and blits one image per frame.
  4. **到达帧纹理** — per-pixel earliest landing frame quantized to 10 px rows, stored as a Uint16 array.
  5. **海报小尺寸变体** — 900 px procedural posters resized to a 640 px tier at build time; runtime only decodes.
- **测量账本** — top cards total client compute time, added transfer bytes, artifact load time, and net saving; each data card shows its own breakdown (e.g. raw vs. gzipped track size, per-frame block vs. blit cost, mask resolution).
- **两种预览画布** — side-by-side per-block repaint vs. single merged-image blit for the current scale.
- **规模档位** — small (5 rings, 150 blocks, 180 frames), medium (8 rings, 360 blocks, 360 frames), large (22 rings, 2,046 blocks, 520 frames); 暂停动画 toggles the ring animation.

All posters and scenes are generated procedurally on a fixed seed, so no external assets are downloaded and every run measures the same inputs. Timings vary by device and run; artifact byte sizes are deterministic for a given scale.

## Local Development

Requires Node.js 20+ and pnpm.

```bash
pnpm install
pnpm dev
```

Open the URL printed by Vite+ (default `http://localhost:5173`).

| Script | Command | Description |
|--------|---------|-------------|
| Dev | `pnpm dev` | Vite+ dev server |
| Typecheck | `pnpm run typecheck` | `tsc --noEmit` |
| Build | `pnpm run build` | Typecheck + `vp build` → `dist/` |
| Preview | `pnpm preview` | Serve the production build locally |
| Deploy | `pnpm run deploy` | Build, then deploy with Wrangler |

## Deploy to Cloudflare Workers

This project is an **assets-only** Worker: Vite builds static files into `dist/`, and Wrangler uploads them via Workers [Static Assets](https://developers.cloudflare.com/workers/static-assets/) (`wrangler.jsonc` → `assets.directory`).

### Option A — Wrangler CLI

1. Log in once: `pnpm exec wrangler login`
2. Deploy:

```bash
pnpm run deploy
```

Equivalent steps: `pnpm run build` then `pnpm exec wrangler deploy`. To validate packaging without uploading, run `pnpm exec wrangler deploy --dry-run`.

### Option B — Git-connected Workers Builds

1. Connect this GitHub repository to a Worker in the Cloudflare dashboard ([Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/)).
2. Build settings:
   - **Install command:** `pnpm install`
   - **Build command:** `pnpm run build`
   - **Deploy command:** `pnpm exec wrangler deploy`
3. Push to the production branch; Cloudflare builds `dist/` and deploys with `wrangler.jsonc`.

Do not commit account IDs, API tokens, or `.dev.vars` secrets.

## Project Layout

```
index.html            # Vite HTML entry (Chinese UI shell, cards, previews)
src/
  main.ts             # Controls + measurement orchestration + ledger rendering
  styles.css          # Page design
  constants.ts        # Layer size, scale presets, format constants, poster catalogs
  dom.ts              # DOM/canvas helpers and formatters
  scene.ts            # Deterministic fake scene, ring slots, flight paths
  stage.ts            # Concentric-ring stage animation loop
  plan.ts             # Slot/block plan binary pack/read
  track.ts            # Flight track bake (second-order delta + gzip) / restore
  portrait.ts         # Portrait block painting timings + WebP bake
  mask.ts             # Landing-frame texture build / pack / read
  image.ts            # Poster media tiers + decode/resize timings
wrangler.jsonc        # Workers Static Assets config
docs/architecture.md  # Module responsibilities, data flow, formats
```
