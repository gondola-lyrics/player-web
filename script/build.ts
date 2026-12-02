import { rm } from 'node:fs/promises'
import { resolve } from 'node:path'
import { build } from 'vite'
import { dts } from 'rolldown-plugin-dts'

const root = resolve(import.meta.dirname, '..')
const src = resolve(root, 'src')
const out = resolve(root, 'dist')

const entries = {
  index: 'index.ts',
  lyric: 'lyric/index.ts',
  utils: 'utils/index.ts',
}

await rm(out, { recursive: true, force: true })

for (const [name, entry] of Object.entries(entries)) {
  await build({
    root,
    configFile: false,
    resolve: {
      alias: {
        '@root': src,
      },
    },
    plugins: [dts({ sourcemap: true })],
    oxc: {
      exclude: [/\.js$/, /\.d\.[cm]?ts$/],
    },
    build: {
      target: 'esnext',
      outDir: out,
      emptyOutDir: false,
      minify: false,
      sourcemap: true,
      reportCompressedSize: false,
      lib: {
        entry: { [name]: resolve(src, entry) },
        formats: ['es'],
      },
      rolldownOptions: {
        external: [/^@gondola-lyrics\/model(?:\/|$)/, '@root/utils'],
        output: {
          entryFileNames: '[name].js',
          codeSplitting: false,
          paths: {
            '@root/utils': './utils.js',
          },
        },
      },
    },
  })
}
