import { defineConfig } from 'vite'
import * as path from 'node:path'
import dts from 'vite-plugin-dts'

export default defineConfig(() => {
    return {
        plugins: [
            dts({
                insertTypesEntry: true,
                tsconfigPath: './tsconfig.app.json',
                beforeWriteFile(filePath, content) {
                    return {
                        filePath,
                        content: content.replace(/(from\s+['"]\.[^'"]+?)\.ts(['"])/g, '$1.js$2'),
                    }
                },
            }),
        ],
        resolve: {
            alias: {
                '@': path.resolve(__dirname, './src'),
            },
        },
        build: {
            outDir: './dist',
            emptyOutDir: true,
            sourcemap: true,
            lib: {
                entry: path.resolve(__dirname, 'src/index.ts'),
                fileName: () => 'pedigreejs-render.es.js',
                formats: ['es']
            },
            rollupOptions: {
                external: [/^d3($|-|\/)/],
                output: {
                    exports: 'named',
                }
            }
        }
    }
})
