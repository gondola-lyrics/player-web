# Gondola Lyrics Player for Web

A framework-agnostic lyric player for the web featuring precise playback timing, word-by-word highlighting, and configurable DOM rendering.

## Installation

```bash
npm install @gondola-lyrics/player
```

- **Node.js**: Requires `>=22.12.0` for development and builds.
- **Peer Dependency**: Requires `@gondola-lyrics/model`. Install it alongside this package if your package manager does not install peer dependencies automatically.
- **Lyric Parsing (Optional)**: The examples below use [`@gondola-lyrics/kit`](https://github.com/gondola-lyrics/kit-node) to parse raw lyric text:

```bash
npm install @gondola-lyrics/kit
```

## Features

| Feature           | Support                                                                                      |
| ----------------- | -------------------------------------------------------------------------------------------- |
| Lyric content     | Plain text, line-synced, and word-synced lyrics via `EnrichedLyric`                          |
| Playback clock    | Play, pause, seek, global/metadata offsets, and temporary adjustments                        |
| Word effects      | Progressive highlighting, vertical movement, and emphasis on marked words                    |
| Annotations       | Translations and romanizations with language fallback, ordering, and custom styling          |
| Background vocals | Dedicated content blocks with automatic collapsing and smooth transitions                    |
| List display      | Configurable alignment, row spacing, automatic following, manual browsing, and distance blur |
| Line interaction  | Click and context-menu events, optional text selection, and hover/pressed states             |

The library separates playback state from rendering: `LyricPlayer` manages the playback clock and active line resolution, while `LyricRenderer` renders that state in the browser.

## Usage

> [!IMPORTANT]
> This package is **ESM-only**. If you are using a TypeScript bundler, set `"moduleResolution": "bundler"` in your `tsconfig.json`.

`LyricRenderer` runs in modern browsers supporting `ResizeObserver`, the Web Animations API, Constructable Stylesheets (`adoptedStyleSheets`), CSS Masks, `Intl.Segmenter`, and `structuredClone`.

Initialize `LyricPlayer`, a display mode such as `ListMode`, and `LyricRenderer`, load a parsed `EnrichedLyric`, and control the playback clock:

```ts
import { parseLrc } from '@gondola-lyrics/kit'
import { ListMode, LyricPlayer, LyricRenderer } from '@gondola-lyrics/player'

const core = new LyricPlayer()
const list = new ListMode({
  scroll: { follow: true },
})
const renderer = new LyricRenderer(core, list, {
  container: {
    fade: { enabled: true },
  },
})

document.querySelector('#lyrics')?.appendChild(renderer.element)
renderer.refresh()

const { lyric } = parseLrc({
  original: '[00:01.00]Follow the light\n[00:04.00]Into the morning',
  translations: '[00:01.00]追随光芒\n[00:04.00]走向清晨',
})

core.updateLyric(lyric)
core.play(0)
```

- **Time Units**: All timestamps and offsets use **milliseconds**.
- **Lyric Loading**: `core.updateLyric()` expects a canonical `EnrichedLyric` with timed lines sorted by start time. Loading a lyric pauses the clock and resets its position to `0`; lyrics with a non-`VALID` status or an incompatible schema major version fall back to an empty lyric.
- **Playback Clock**: `core.play()` advances the built-in clock at `1×` speed. To synchronize with an external media timeline or custom playback rate, call `core.seek(time)` on position updates and `core.pause()` when playback stops.
- **Renderer Output**: `renderer.element` exposes the root DOM element bound to `core` (call `renderer.refresh()` after mounting or moving it across viewports). Swap display modes at runtime with `renderer.setMode(nextMode)` or detach the active mode with `renderer.setMode(null)`.

### Timing and Offsets

| Method                          | Purpose                                                                 |
| ------------------------------- | ----------------------------------------------------------------------- |
| `core.play(time?)`              | Starts the lyric clock, optionally seeking to a playback position first |
| `core.pause()`                  | Freezes the lyric clock at its current position                         |
| `core.seek(time)`               | Jumps to a playback position while preserving the current playing state |
| `core.updateTempOffset(offset)` | Applies a temporary offset immediately, including while paused          |
| `core.convertContentTime(time)` | Converts a lyric timestamp into a playback seek target                  |
| `core.matchLinesWithTime(time)` | Queries display lines at a given timestamp without moving the clock     |

The effective lyric timestamp is `core.currentTime + core.currentOffset`. This offset combines the global setting, the lyric's metadata offset (when enabled), and any temporary adjustment. Positive offsets make lyrics appear earlier, while `convertContentTime()` subtracts the combined offset when calculating a seek target.

```ts
core.config.merge({
  offset: { global: 200, useMeta: true, resetTempOnLyricChange: true },
  mergeWindow: 300,
  mergeLimit: 3,
  bridgeActive: true,
})
core.updateTempOffset(-100)
```

- **Display Window Extension**: `mergeWindow` and `mergeLimit` extend display end times across nearby lines, while `bridgeActive` keeps timed lines active if they sit between the first and last active display lines.
- **Active vs. Current Lines**: `core.activeLines` reflects these extended display rules, whereas `core.currentLines` strictly follows original line timing ranges. Both use the effective offset.
- **Temporary Offset Reset**: Temporary offsets reset automatically when a new lyric is loaded unless `offset.resetTempOnLyricChange` is disabled.

### Configuration

`core.config`, `renderer.config`, and `list.config` expose the same configuration API:

- **`merge()`**: Performs partial updates (passing `undefined` retains the existing value).
- **`scope()`**: Creates a scoped view targeting a relative configuration path.
- **`reset()`**: Restores library defaults (including overriding options passed to the constructor).
- **`current`**: Exposes a frozen snapshot of the active configuration.

```ts
const content = list.config.scope('content')
content.merge('style.font.size', 42)

list.config.current.content.style.font.size // => 42

content.reset('style.font.size')
list.config.current.content.style.font.size // => 30
```

See the typed [core settings](./src/lyric/player/config.ts), [renderer settings](./src/lyric/renderer/config.ts), and [list mode settings](./src/lyric/renderer/modes/list/config.ts) for the complete schema.

### Content and Layout

`renderer.config` controls host viewport settings such as container edge fade, while each display mode manages its own content, layout, scroll, effect, and interaction settings.

```ts
renderer.config.merge('container.fade', {
  enabled: true,
  top: 12,
  bottom: 12,
})

list.config.merge({
  content: {
    unit: 'word',
    sort: ['main', 'roman', 'translate'],
    style: { font: { size: 36, weight: 500 } },
    annotation: { translate: { language: 'zh-CN' } },
    word: { float: { enabled: false } },
  },
  layout: { gap: 24, duet: { enabled: true } },
  scroll: { follow: true, anchor: 40, resume: { enabled: true, delay: 3000 } },
})
```

- **Content**: Defaults to `'word'`, falling back to line-level rendering for lyrics without word timing. Set `unit: 'line'` to force plain line rendering. Word highlighting, floating, and emphasis effects are enabled by default.
- **Annotations**: Default to the order `['roman', 'main', 'translate']`. Use `annotation.roman.enabled` and `annotation.translate.enabled` to toggle visibility (`sort` only controls ordering). Language preferences select matching tracks, and `annotation.roman.scheme` can restrict the romanization scheme.
- **Layout & Scroll**: Defaults to `30 px` main text, a `24 px` row gap, and duet alignment enabled. `scroll.anchor` specifies the vertical anchor as a viewport height percentage (default: `50`).
- **Manual Browsing**: User scrolling temporarily pauses automatic following. When following and auto-resume are enabled, it resumes after `scroll.resume.delay` (default: `3000 ms`).
- **Background Vocals**: Controlled via `content.background.collapse` for automatic collapsing and transitions. Manual browsing and untimed lyrics expand the full group.

### Line Interaction

Main text and its annotations share a single content block, while background vocals and instrumental lines occupy their own blocks. Pointer feedback and mouse events apply to these blocks (including their background padding), leaving the rest of the row outside the hit area.

The default interaction settings on `ListMode` are:

```ts
list.config.merge('interaction.line', {
  enabled: true,
  click: { enabled: true },
  context: { enabled: true },
  selection: { enabled: false },
  background: {
    enabled: true,
    color: 'currentColor',
    radius: 8,
    hoverOpacity: 0.08,
    pressedOpacity: 0.16,
    transition: { enabled: true, duration: 120, easing: 'ease' },
  },
})
```

- **`enabled`**: Acts as the master switch and takes priority over all child flags. Disabling it suppresses line events, text selection, pointer cursors, and background feedback while preserving child settings.
- **`click.enabled` / `context.enabled`**: Toggle click and context-menu events independently. Disabling `context.enabled` preserves the browser's native context menu.
- **`selection.enabled`**: Defaults to `false`. Enabling it allows native text selection, and active text selection suppresses the line's click action. Turning it off clears an existing selection only if every range belongs to this renderer.
- **`background`**: Styles the decorative hover and pressed feedback layer independently of line events and text opacity. `radius` is in CSS pixels, opacity ranges from `0` to `1`, and `transition.duration` is in milliseconds. Pressed feedback tracks the browser's `:active` state.

### Events

Subscribe to events with `event.add(name, listener)` and unsubscribe using the exact same callback reference with `event.remove(name, listener)`.

| Source           | Events                                                                                                             |
| ---------------- | ------------------------------------------------------------------------------------------------------------------ |
| `core.event`     | `play`, `pause`, `seek`, `lyric-update`, `active-lines-update`, `current-lines-update`, `offset-update`, `dispose` |
| `renderer.event` | `mode-change`, `dispose`                                                                                           |
| `list.event`     | `line-click`, `line-context-menu`, `dispose`                                                                       |

Both `ListMode` line events receive `(line, index, event)`:

- **`line`**: The clicked lyric source (including background vocal sources or instrumental lines).
- **`index`**: The zero-based index of its containing row in `core.currentInfo.lines`.
- **`event`**: The underlying DOM `MouseEvent`.

To seek the lyric clock when a line is clicked, convert its start timestamp through the core's effective offset:

```ts
list.event.add('line-click', (line) => {
  if (line.time) {
    const targetTime = Math.max(0, core.convertContentTime(line.time.start))
    core.seek(targetTime)
  }
})
```

Call `event.preventDefault()` inside a `line-context-menu` listener if you render a custom context menu. Core line events expose display matches and original timing matches separately; see the [core event signatures](./src/lyric/player/events.ts), [renderer event signatures](./src/lyric/renderer/events.ts), and [list mode event signatures](./src/lyric/renderer/modes/list/events.ts) for full parameter types.

### Cleanup

Dispose a single renderer while keeping its mode and core reusable, or dispose everything when finished:

```ts
// Detach the viewport and unmount the active mode (keeping `list` reusable)
renderer.dispose()

// Permanently release mode resources and listeners
list.dispose()

// Dispose the core along with all attached renderers
core.dispose()
```

## Package Entries

| Import                         | Contains                                                       |
| ------------------------------ | -------------------------------------------------------------- |
| `@gondola-lyrics/player`       | All public player exports (tree-shakeable, side-effect free)   |
| `@gondola-lyrics/player/lyric` | Lyric core, merger, renderer host, list mode, and public types |

## Commands

**Build Library**

```bash
npm run build
```

**Typecheck & Lint**

```bash
npm run check
npm --prefix playground run check
```

**Format Code**

```bash
npm run format
npm --prefix playground run format
```

**Build Playground**

```bash
npm --prefix playground run build
```

## License

[MIT](./LICENSE)
