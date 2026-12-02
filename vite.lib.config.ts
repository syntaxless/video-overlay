import { execSync } from 'node:child_process'
import { defineConfig } from 'vite'

// Builds the widget module (src/lib.ts) into one plain ES module file, dist/lib/video-overlay.js,
// that other apps copy in (Dragon Drive keeps it in vendor/video-overlay/). Not minified, so a
// vendored copy can be read and diffed. Run with `npm run build:lib`.
let commit = 'dev'
try {
  commit = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim()
} catch {
  // not a git checkout
}

export default defineConfig({
  define: { __VO_COMMIT__: JSON.stringify(commit) },
  build: {
    outDir: 'dist/lib',
    // The app's build empties dist/ first; this only adds dist/lib/.
    emptyOutDir: false,
    minify: false,
    // Safari 15 and up: Dragon Drive's iPhone app supports iOS 15.
    target: 'safari15',
    lib: { entry: 'src/lib.ts', formats: ['es'], fileName: () => 'video-overlay.js' },
    rollupOptions: {
      output: {
        banner: `// Video Overlay widget module ${commit}, built from https://github.com/syntaxless/video-overlay (src/lib.ts).\n// MIT License, Copyright (c) syntaxless. Do not edit a vendored copy: change video-overlay and rebuild with npm run build:lib.`,
      },
    },
  },
})
