import type { LyricCorePlayer } from '@root/lyric/core'
import type { LyricDomRendererConfig, LyricDomRendererConfigKeys, LyricDomRendererConfigManager, LyricDomRendererConfigRequired } from './config'
import type { RenderContext } from './context'
import type { LyricDomRendererEventMap } from './events'
import type { RenderMode } from './modes/types'

import { ConfigManager, Event } from '@root/utils'
import { UpdateScheduler } from '@root/lyric/renderer/common/scheduler'
import { ChangeTracker } from '@root/lyric/renderer/common/tracker'

import { DEFAULT } from './config'
import { MODE_ATTRIBUTE } from './css'
import { Container } from './container'
import { buildContainerStyle } from './container/style'
import { buildInteractionStyle } from './interaction/style'
import { createMode } from './modes'
import { RuntimeStyles, createStyles } from './styles'

export class LyricDomRenderer {
  /**
   * Live settings for the viewport's display mode, content, and layout.
   */
  readonly config: LyricDomRendererConfigManager
  /**
   * Source interaction and disposal notifications for this viewport.
   */
  readonly event = new Event<LyricDomRendererEventMap>()

  private readonly container: Container
  private readonly containerStyles: RuntimeStyles
  private readonly interactionStyles: RuntimeStyles
  private readonly scheduler: UpdateScheduler
  private readonly tracker: ChangeTracker<LyricDomRendererConfigKeys>
  private readonly context: RenderContext
  private mode: RenderMode
  private isDisposed = false
  private cancelTimeUpdate?: () => void
  private releaseStyles?: () => void

  constructor(
    private readonly player: LyricCorePlayer,
    config?: LyricDomRendererConfig,
  ) {
    this.config = new ConfigManager<LyricDomRendererConfigRequired, LyricDomRendererConfig>(DEFAULT, config)
    this.scheduler = new UpdateScheduler(this.flush)
    this.container = new Container(this.requestLayout)
    this.containerStyles = new RuntimeStyles(this.container.element)
    this.interactionStyles = new RuntimeStyles(this.container.element)
    this.updateContainer()
    this.updateInteraction()

    const container = this.container
    this.context = {
      get document() {
        return container.element.ownerDocument
      },
      player,
      config: this.config,
      container: this.container,
      requestUpdate: this.request,
      onLineClick: (line, index, event) => {
        const { enabled, click } = this.config.current.interaction.line
        if (!this.isDisposed && enabled && click.enabled) {
          this.event.emit('line-click', line, index, event)
        }
      },
      onLineContextMenu: (line, index, event) => {
        const { enabled, context } = this.config.current.interaction.line
        if (!this.isDisposed && enabled && context.enabled) {
          this.event.emit('line-context-menu', line, index, event)
        }
      },
    }

    this.mode = this.startMode()

    this.tracker = new ChangeTracker(player, this.request, () => {
      this.dispose()
    })
    this.config.event.add('update', this.handleConfigUpdate)

    this.flush()
  }

  private request = () => {
    if (!this.isDisposed) {
      this.scheduler.request()
    }
  }

  private requestLayout = () => {
    this.tracker.mark({ size: true })
    this.request()
  }

  private updateContainer() {
    this.containerStyles.update(buildContainerStyle(this.config.current.container))
  }

  private updateInteraction() {
    const { interaction } = this.config.current
    const element = this.container.element
    const selectable = interaction.line.enabled && interaction.line.selection.enabled
    if (!selectable && element.hasAttribute('line-selectable')) {
      this.clearSelection()
    }

    this.interactionStyles.update(buildInteractionStyle(interaction))
    element.toggleAttribute('line-interactive', interaction.line.enabled)
    element.toggleAttribute('line-interaction-background', interaction.line.background.enabled)
    element.toggleAttribute('line-selectable', selectable)
  }

  private clearSelection() {
    const element = this.container.element
    const selection = element.ownerDocument.getSelection()
    if (!selection || selection.isCollapsed) {
      return
    }

    for (let index = 0; index < selection.rangeCount; index++) {
      const range = selection.getRangeAt(index)
      if (!element.contains(range.startContainer) || !element.contains(range.endContainer)) {
        return
      }
    }

    // Hidden ranges still suppress line clicks after user-select changes to none.
    selection.removeAllRanges()
  }

  private handleConfigUpdate = (keys: Set<LyricDomRendererConfigKeys>) => {
    // Event dispatch may already have captured this listener when disposal runs.
    if (this.isDisposed) {
      return
    }

    if (keys.has('container') || keys.has('interaction')) {
      if (keys.has('container')) {
        this.updateContainer()
      }
      if (keys.has('interaction')) {
        this.updateInteraction()
      }
      keys = new Set(
        [...keys].filter((key) => {
          return key !== 'container' && !key.startsWith('container.') && key !== 'interaction' && !key.startsWith('interaction.')
        }),
      )
      if (keys.size === 0) {
        return
      }
    }

    if (keys.has('mode')) {
      // Construct first so a failed switch keeps the current mode mounted.
      const next = this.startMode()
      this.mode.dispose()
      this.mode = next
      this.tracker.mark({ lyric: true })
    }

    this.tracker.mark({ config: keys })
    this.request()
  }

  private startMode(): RenderMode {
    const { mode } = this.config.current
    const instance = createMode(mode, this.context)
    this.container.element.setAttribute(MODE_ATTRIBUTE, mode)
    return instance
  }

  private flush = () => {
    this.mode.update(this.tracker.take())
    this.updateTime()
  }

  private updateTime = () => {
    const lyricTime = this.player.currentTime + this.player.currentOffset
    const next = this.mode.updateTime(lyricTime)
    this.cancelTimeUpdate?.()
    this.cancelTimeUpdate = undefined

    const view = this.context.document.defaultView
    const delay = this.player.currentPlaying ? next - lyricTime : Infinity
    if (this.isDisposed || !view || !Number.isFinite(delay)) {
      return
    }

    if (delay <= 0) {
      const frame = view.requestAnimationFrame(this.updateTime)
      this.cancelTimeUpdate = () => {
        view.cancelAnimationFrame(frame)
      }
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
   * Binds styles to the current root and schedules a layout measurement even if the viewport size is unchanged.
   */
  refresh() {
    if (this.isDisposed) {
      return
    }

    // Acquire first to preserve stylesheet order when refreshing within the same root.
    const release = createStyles(this.element)
    this.releaseStyles?.()
    this.releaseStyles = release
    this.requestLayout()
  }

  /**
   * Releases the viewport, mode, and player subscriptions.
   * Player disposal also triggers this cleanup, which emits `dispose` once.
   */
  dispose() {
    if (this.isDisposed) {
      return
    }

    this.isDisposed = true
    this.tracker.dispose()
    this.config.event.remove('update', this.handleConfigUpdate)
    this.scheduler.dispose()
    this.cancelTimeUpdate?.()
    this.cancelTimeUpdate = undefined

    this.mode.dispose()
    this.containerStyles.dispose()
    this.interactionStyles.dispose()
    this.container.dispose()
    this.releaseStyles?.()
    this.releaseStyles = undefined

    this.event.emit('dispose')
    this.event.clear()
  }
}
