import { defineConfig } from 'vite-plus'

/**
 * Vite+ config for the static compile-time preprocessing demo.
 * Output lands in `dist/`, which Wrangler serves as Workers static assets.
 */
export default defineConfig({
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
})
