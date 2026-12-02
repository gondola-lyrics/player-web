import type { LyricCorePlayer } from '@root/lyric/core'
import type { RenderChanges } from './types'

const RENDER_EVENTS = ['play', 'pause', 'active-lines-update', 'current-lines-update'] as const

export class ChangeTracker<Key extends string> {
  private lyricChanged = true
  private sizeChanged = false
  private seeked = false
  private timeChanged = false
  private configChanges = new Set<Key>()
  private isDisposed = false

  constructor(
    private readonly player: LyricCorePlayer,
    private readonly requestUpdate: () => void,
    private readonly onPlayerDispose: () => void,
  ) {
    for (const event of RENDER_EVENTS) {
      player.event.add(event, this.handleUpdate)
    }
    player.event.add('seek', this.handleSeek)
    player.event.add('offset-update', this.handleTimeUpdate)
    player.event.add('lyric-update', this.handleLyricUpdate)
    player.event.add('dispose', this.handlePlayerDispose)
  }

  private handleUpdate = () => {
    if (!this.isDisposed) {
      this.requestUpdate()
    }
  }

  private handleSeek = () => {
    this.mark({ seek: true, time: true })
    this.handleUpdate()
  }

  private handleTimeUpdate = () => {
    this.mark({ time: true })
    this.handleUpdate()
  }

  private handleLyricUpdate = () => {
    this.mark({ lyric: true })
    this.handleUpdate()
  }

  private handlePlayerDispose = () => {
    if (!this.isDisposed) {
      this.dispose()
      this.onPlayerDispose()
    }
  }

  /**
   * Records changes in the current batch so measurements taken during a flush can join it.
   * The caller schedules updates separately.
   */
  mark(changes: Partial<RenderChanges<Key>>) {
    if (this.isDisposed) {
      return
    }

    this.lyricChanged ||= changes.lyric === true
    this.sizeChanged ||= changes.size === true
    this.seeked ||= changes.seek === true
    this.timeChanged ||= changes.time === true
    for (const key of changes.config ?? []) {
      this.configChanges.add(key)
    }
  }

  /**
   * Returns the current batch and starts a new one for changes that arrive during rendering.
   */
  take(): RenderChanges<Key> {
    const changes: RenderChanges<Key> = {
      lyric: this.lyricChanged,
      size: this.sizeChanged,
      seek: this.seeked,
      time: this.timeChanged,
      config: this.configChanges,
    }

    this.lyricChanged = false
    this.sizeChanged = false
    this.seeked = false
    this.timeChanged = false
    this.configChanges = new Set()

    return changes
  }

  /**
   * Removes the renderer's player subscriptions and ignores callbacks already captured by an emission.
   */
  dispose() {
    if (this.isDisposed) {
      return
    }

    this.isDisposed = true

    for (const event of RENDER_EVENTS) {
      this.player.event.remove(event, this.handleUpdate)
    }

    this.player.event.remove('seek', this.handleSeek)
    this.player.event.remove('offset-update', this.handleTimeUpdate)
    this.player.event.remove('lyric-update', this.handleLyricUpdate)
    this.player.event.remove('dispose', this.handlePlayerDispose)
  }
}
