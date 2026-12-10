import type { LyricPlayer } from '@root/lyric/player'
import type { LyricRendererConfig, LyricRendererConfigKeys, LyricRendererConfigManager, LyricRendererConfigRequired } from './config'
import type { LyricRendererEventMap } from './events'
import type { RenderHost, RenderMode } from './types'

import { ConfigManager, Event } from '@root/utils'

import { DEFAULT } from './config'
import { Container } from './container'
import { CONTAINER_STYLE, buildContainerStyle } from './container/style'
import { UpdateScheduler } from './scheduler'
import { adoptStyles } from './style/adopted'
import { MODE_ATTRIBUTE } from './style/css'
import { ChangeTracker } from './tracker'

export class LyricRenderer {
  /**
   * Live viewport settings shared across display modes.
   */
  readonly config: LyricRendererConfigManager
  /**
   * Mode transition and disposal notifications for this viewport.
   */
  readonly event = new Event<LyricRendererEventMap>()

  private readonly container: Container
  private readonly scheduler: UpdateScheduler
  private readonly tracker: ChangeTracker
  private readonly host: RenderHost
  private mode: RenderMode | null = null
  private isDisposed = false
  private framePending = false
  private cancelTimeUpdate?: () => void
  private releaseStyles?: () => void

  constructor(
    private readonly player: LyricPlayer,
    mode: RenderMode | null = null,
    config?: LyricRendererConfig,
  ) {
    this.config = new ConfigManager<LyricRendererConfigRequired, LyricRendererConfig>(DEFAULT, config)
    this.scheduler = new UpdateScheduler(this.flush)
    this.container = new Container(this.requestLayout)
    this.updateContainer()

    const container = this.container
    this.host = {
      get document() {
        return container.element.ownerDocument
      },
      player,
      element: container.element,
      requestUpdate: this.request,
      requestFrame: this.requestFrame,
      updateVariables: (variables) => {
        return this.isDisposed ? new Set() : container.updateModeStyle(variables)
      },
    }

    this.tracker = new ChangeTracker(player, this.request, () => {
      this.dispose()
    })
    this.config.event.add('update', this.handleConfigUpdate)

    if (mode) {
      try {
        this.attachMode(mode)
      } catch (error) {
        this.dispose()
        throw error
      }
    }
  }

  private request = () => {
    if (!this.isDisposed && this.mode) {
      this.scheduler.request()
    }
  }

  private requestLayout = () => {
    this.tracker.mark({ size: true })
    this.request()
  }

  private clearTimeUpdate() {
    this.cancelTimeUpdate?.()
    this.cancelTimeUpdate = undefined
    this.framePending = false
  }

  private requestFrame = () => {
    if (this.isDisposed || !this.mode || this.framePending) {
      return
    }

    const view = this.host.document.defaultView
    if (!view) {
      return
    }

    this.clearTimeUpdate()
    this.framePending = true
    const frame = view.requestAnimationFrame(this.updateTime)
    this.cancelTimeUpdate = () => {
      view.cancelAnimationFrame(frame)
    }
  }

  private updateContainer() {
    this.container.updateContainerStyle(buildContainerStyle(this.config.current.container))
  }

  private handleConfigUpdate = (keys: Set<LyricRendererConfigKeys>) => {
    // Event dispatch may already have captured this listener when disposal runs.
    if (this.isDisposed) {
      return
    }

    if (keys.has('container')) {
      this.updateContainer()
    }
  }

  private syncStyles() {
    // Acquire first to preserve stylesheet order when refreshing within the same root.
    const release = adoptStyles(this.element, [CONTAINER_STYLE, this.mode?.queryStyles?.()])
    this.releaseStyles?.()
    this.releaseStyles = release
  }

  private attachMode(mode: RenderMode) {
    mode.mount(this.host)
    this.mode = mode
    this.container.element.setAttribute(MODE_ATTRIBUTE, mode.id)
    this.syncStyles()
    this.tracker.mark({ lyric: true, size: true })
    this.flush()
  }

  private flush = () => {
    if (this.isDisposed || !this.mode) {
      return
    }

    this.mode.update(this.tracker.take())
    this.updateTime()
  }

  private updateTime = () => {
    this.clearTimeUpdate()
    const mode = this.mode
    if (this.isDisposed || !mode) {
      return
    }

    const view = this.host.document.defaultView
    const lyricTime = this.player.currentTime + this.player.currentOffset
    const now = view?.performance.now() ?? performance.now()
    const result = mode.updateTime(lyricTime, now)
    if (this.isDisposed || !view || this.mode !== mode) {
      return
    }

    const nextLyricTime = typeof result === 'number' ? result : result.nextLyricTime
    const animating = typeof result === 'number' ? false : result.animating === true
    if (animating) {
      this.requestFrame()
      return
    }

    const delay = this.player.currentPlaying ? nextLyricTime - lyricTime : Infinity
    if (!Number.isFinite(delay)) {
      return
    }

    if (delay <= 0) {
      this.requestFrame()
    } else {
      const timer = view.setTimeout(this.updateTime, Math.min(Math.ceil(delay), 2 ** 31 - 1))
      this.cancelTimeUpdate = () => {
        view.clearTimeout(timer)
      }
    }
  }

  /**
   * Viewport to append to a host that supplies its dimensions.
   * Call `refresh()` after mounting or moving it.
   */
  get element(): HTMLDivElement {
    return this.container.element
  }

  /**
   * Currently mounted display mode, or `null` when the viewport is empty.
   */
  get currentMode(): RenderMode | null {
    return this.mode
  }

  /**
   * Replaces or clears the active display mode without disposing externally owned mode instances.
   */
  setMode(next: RenderMode | null) {
    if (this.isDisposed || next === this.mode) {
      return
    }

    const previous = this.mode
    this.clearTimeUpdate()

    if (previous) {
      previous.unmount()
      this.container.clearModeStyle()
      this.container.element.removeAttribute(MODE_ATTRIBUTE)
      this.mode = null
    }

    if (!next) {
      this.syncStyles()
      this.event.emit('mode-change', null, previous)
      return
    }

    try {
      this.attachMode(next)
    } catch (error) {
      this.container.clearModeStyle()
      this.container.element.removeAttribute(MODE_ATTRIBUTE)
      this.mode = null
      if (previous) {
        try {
          this.attachMode(previous)
        } catch {
          this.syncStyles()
        }
      } else {
        this.syncStyles()
      }
      throw error
    }

    this.event.emit('mode-change', next, previous)
  }

  /**
   * Binds styles to the current root and schedules a layout measurement even if the viewport size is unchanged.
   */
  refresh() {
    if (this.isDisposed) {
      return
    }

    this.syncStyles()
    this.mode?.refresh?.()
    this.requestLayout()
  }

  /**
   * Unmounts the current mode and releases the viewport and player subscriptions.
   * Externally created modes remain reusable until disposed by their owner.
   */
  dispose() {
    if (this.isDisposed) {
      return
    }

    this.isDisposed = true
    this.tracker.dispose()
    this.config.event.remove('update', this.handleConfigUpdate)
    this.scheduler.dispose()
    this.clearTimeUpdate()

    if (this.mode) {
      this.mode.unmount()
      this.mode = null
    }

    this.container.dispose()
    this.releaseStyles?.()
    this.releaseStyles = undefined

    this.event.emit('dispose')
    this.event.clear()
  }
}
