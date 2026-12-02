import type { LyricCorePlayer } from '@root/lyric/core'
import type { LyricDomRendererConfigManager } from './config'
import type { Container } from './container'
import type { LyricDomRendererEventMap } from './events'

export interface RenderContext {
  /**
   * The viewport's current owner document, which can change when its host moves.
   */
  readonly document: Document
  /**
   * Shared playback state. The lyric clock in milliseconds is `currentTime + currentOffset`.
   */
  readonly player: LyricCorePlayer
  /**
   * Live renderer settings with per-field fallback from mode overrides to shared settings.
   */
  readonly config: LyricDomRendererConfigManager
  /**
   * Renderer-owned viewport where the mode mounts its content and applies style variables.
   */
  readonly container: Container
  /**
   * Coalesces mode-local input and measurement changes with player updates.
   */
  readonly requestUpdate: () => void
  /**
   * Forwards a source click with the containing lyric row's zero-based index.
   */
  readonly onLineClick: LyricDomRendererEventMap['line-click']
  /**
   * Forwards the source's original context-menu event for the listener to handle.
   */
  readonly onLineContextMenu: LyricDomRendererEventMap['line-context-menu']
}
