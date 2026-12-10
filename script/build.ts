import { rm } from 'node:fs/promises'
import { resolve } from 'node:path'
import { build } from 'vite'
import { dts } from 'rolldown-plugin-dts'

const root = resolve(import.meta.dirname, '..')
const src = resolve(root, 'src')
const out = resolve(root, 'dist')

const entries = {
  lyric: resolve(src, 'lyric', 'index.ts'),
  index: resolve(src, 'index.ts'),
}

await rm(out, { recursive: true, force: true })

for (const [name, entry] of Object.entries(entries)) {
  const isRoot = name === 'index'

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
        entry: { [name]: entry },
        formats: ['es'],
      },
      rolldownOptions: {
        external: isRoot ? [/^@gondola-lyrics\/model(?:\/|$)/, '@root/lyric'] : [/^@gondola-lyrics\/model(?:\/|$)/],
        output: {
          entryFileNames: '[name].js',
          codeSplitting: false,
          paths: isRoot ? { '@root/lyric': './lyric.js' } : undefined,
        },
      },
    },
  })
}
