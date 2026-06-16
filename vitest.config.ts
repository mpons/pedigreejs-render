import { defineConfig } from 'vitest/config'
import * as path from 'node:path'

export default defineConfig({
    resolve: {
        alias: {
            '@': path.resolve(__dirname, './src'),
        },
    },
    test: {
        environment: 'jsdom',
        globals: true,
        include: ['spec/**/*.spec.{js,ts}'],
        setupFiles: ['spec/support/setup.ts'],
    },
})
