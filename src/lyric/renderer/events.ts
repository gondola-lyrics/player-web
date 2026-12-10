import type { RenderMode } from './types'

export interface LyricRendererEventMap {
  /**
   * Emitted after the active render mode is replaced or cleared via `setMode()`.
   */
  'mode-change': (current: RenderMode | null, previous: RenderMode | null) => void
  /**
   * Emitted once after cleanup and before renderer listeners are removed.
   */
  dispose: () => void
}
