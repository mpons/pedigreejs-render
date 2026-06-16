import { defineConfig } from 'vite'
import * as path from 'node:path'

// Standalone dev server for the demo. Serves demo/index.html and resolves the
// library straight from source (via the `@` alias) so the demo always reflects
// the current src/.
export default defineConfig({
    root: __dirname,
    resolve: {
        alias: {
            '@': path.resolve(__dirname, '../src'),
        },
    },
    server: {
        // allow serving css/ from the repo root (one level above the demo root)
        fs: { allow: [path.resolve(__dirname, '..')] },
    },
})
