import type { LyricPlayer } from '@root/lyric/player'
import type { StyleSource } from './style/adopted'

export interface RenderChanges {
  /**
   * Rebuilds lyric content on the initial update or when the lyric is loaded again, including reuse of the same object.
   */
  readonly lyric: boolean
  /**
   * The viewport needs new measurements after resizing or an explicit refresh.
   */
  readonly size: boolean
  /**
   * Playback was repositioned, including seeks within the same lyric line.
   */
  readonly seek: boolean
  /**
   * The lyric clock changed through a seek or an offset adjustment.
   */
  readonly time: boolean
}

export interface RenderFrameResult {
  /**
   * Next lyric timestamp in milliseconds that requires an update.
   * Returning a value at or below `lyricTime` requests continuous frames during playback, while `Infinity` leaves the timeline idle.
   */
  readonly nextLyricTime: number
  /**
   * Keeps requesting animation frames independently of playback state while mode-local motion is active.
   */
  readonly animating?: boolean
}

export interface RenderHost {
  /**
   * The viewport's current owner document, which can change when its host moves.
   */
  readonly document: Document
  /**
   * Shared playback state. The lyric clock in milliseconds is `currentTime + currentOffset`.
   */
  readonly player: LyricPlayer
  /**
   * Renderer-owned viewport root element where the mode mounts its own content.
   */
  readonly element: HTMLDivElement
  /**
   * Coalesces mode-local input, configuration, and measurement changes with player updates.
   */
  readonly requestUpdate: () => void
  /**
   * Schedules an animation frame to advance mode-local motion even while playback is paused.
   */
  readonly requestFrame: () => void
  /**
   * Replaces the mode's complete set of runtime CSS variables on the host root and returns added, changed, and removed keys.
   */
  readonly updateVariables: (variables: Readonly<Record<string, string>>) => ReadonlySet<string>
}

export interface RenderMode {
  /**
   * Stable mode identifier written to the host viewport's mode attribute.
   */
  readonly id: string
  /**
   * Returns static CSS text required by this mode for the host to adopt in the shared style layer.
   */
  queryStyles?(): StyleSource
  /**
   * Mounts the mode into the provided host viewport.
   */
  mount(host: RenderHost): void
  /**
   * Synchronizes the mode with player, viewport, and mode-local configuration changes.
   */
  update(changes: RenderChanges): void
  /**
   * Advances animation and highlight state at the given lyric clock time (ms) and monotonic timestamp (ms).
   */
  updateTime(lyricTime: number, now: number): number | RenderFrameResult
  /**
   * Synchronizes document-bound resources such as fonts or media queries after the host refreshes.
   */
  refresh?(): void
  /**
   * Detaches the mode from its host while preserving mode configuration and event listeners for reuse.
   */
  unmount(): void
  /**
   * Permanently releases the mode and clears its event listeners.
   */
  dispose(): void
}
