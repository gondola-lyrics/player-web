import type { RenderChanges } from '@root/lyric/renderer/types'
import type { LyricRendererConfigKeys } from '@root/lyric/renderer/config'
import type { RenderContext } from '@root/lyric/renderer/context'
import type { RenderMode } from '@root/lyric/renderer/modes/types'
import type { ListModeConfigRequired } from './config'
import type { ListLayoutReason } from './schedule'

import { TimingLevel } from '@gondola-lyrics/model/common'

import { buildClassName } from '@root/lyric/renderer/css'
import { LineElement } from '@root/lyric/renderer/components/line'
import { resolveContentDisplay } from '@root/lyric/renderer/components/line/content'
import { RenderTimeline } from '@root/lyric/renderer/timeline'

import { DEFAULT } from './config'
import { resolveLinePositions } from './alignment'
import { ListBlur } from './blur'
import { ListLayout } from './layout'
import { ListScroll } from './scroll'
import { LAYOUT_STYLE_KEYS, buildListStyle } from './style'

export class ListMode implements RenderMode {
  private readonly element: HTMLDivElement
  private readonly content: HTMLDivElement
  private readonly observer: ResizeObserver

  private readonly layout: ListLayout
  private readonly scroll: ListScroll
  private readonly blur: ListBlur
  private readonly timeline = new RenderTimeline()

  private fonts: FontFaceSet
  private motionView: Window | null = null
  private reducedMotion?: MediaQueryList

  private lines: LineElement[] = []
  private duet?: ListModeConfigRequired['layout']['duet']

  private styleInitialized = false
  private layoutDirty = true
  private positionsDirty = true
  private positionDelay = 0
  private backgroundsDirty = true
  private blurDirty = true

  private viewportHeight = 0
  private following = false
  private browsing = false
  private isDisposed = false

  constructor(private readonly context: RenderContext) {
    this.element = context.document.createElement('div')
    this.element.className = buildClassName('container')

    this.content = context.document.createElement('div')
    this.content.className = buildClassName('list-content')
    this.element.appendChild(this.content)
    context.container.element.appendChild(this.element)

    this.layout = new ListLayout(this.content)
    this.scroll = new ListScroll(this.element, context.requestUpdate)
    this.blur = new ListBlur(this.content)
    this.observer = new ResizeObserver(this.handleSizeChange)
    this.fonts = context.document.fonts
    this.fonts.addEventListener('loadingdone', this.handleSizeChange)
  }

  private handleSizeChange = () => {
    if (!this.isDisposed) {
      this.layoutDirty = true
      this.context.requestUpdate()
    }
  }

  private handleActiveChange = () => {
    this.blurDirty = true
    this.backgroundsDirty = true
  }

  private handleMotionChange = () => {
    if (!this.isDisposed) {
      this.context.requestUpdate()
    }
  }

  private rebuildLines() {
    this.observer.disconnect()
    this.layout.clear()
    for (const line of this.lines) {
      line.dispose()
    }

    const { document, player, config, onLineClick, onLineContextMenu } = this.context
    const display = resolveContentDisplay(config, 'list')
    this.lines = player.currentInfo.lines.map((line, index) => {
      return new LineElement(
        document,
        line,
        index,
        display,
        {
          click: onLineClick,
          contextMenu: onLineContextMenu,
        },
        this.handleActiveChange,
      )
    })
    this.content.replaceChildren(...this.lines.map((line) => line.element))
    this.duet = undefined
    for (const line of this.lines) {
      this.observer.observe(line.element)
    }

    this.scroll.reset(0)
    this.layoutDirty = true
  }

  private syncFonts() {
    const fonts = this.context.document.fonts
    if (fonts === this.fonts) {
      return
    }

    this.fonts.removeEventListener('loadingdone', this.handleSizeChange)
    this.fonts = fonts
    this.fonts.addEventListener('loadingdone', this.handleSizeChange)
    this.layoutDirty = true
  }

  private syncMotionPreference() {
    const view = this.context.document.defaultView
    if (view === this.motionView) {
      return
    }

    this.reducedMotion?.removeEventListener('change', this.handleMotionChange)

    this.motionView = view
    this.reducedMotion = view?.matchMedia('(prefers-reduced-motion: reduce)')
    this.reducedMotion?.addEventListener('change', this.handleMotionChange)
  }

  private updateStyle(changes: RenderChanges<LyricRendererConfigKeys>) {
    if (
      this.styleInitialized &&
      !changes.config.has('common.content') &&
      !changes.config.has('modes.list.content') &&
      !changes.config.has('modes.list.layout.duet')
    ) {
      return
    }

    const changed = this.context.container.updateStyle(buildListStyle(this.context.config))
    this.styleInitialized = true
    if (LAYOUT_STYLE_KEYS.some((key) => changed.has(key))) {
      this.layoutDirty = true
    }
  }

  private syncContent(changes: RenderChanges<LyricRendererConfigKeys>) {
    this.syncFonts()
    this.syncMotionPreference()

    let timeCuesChanged = changes.lyric
    if (changes.lyric) {
      this.rebuildLines()
    } else if (changes.config.has('common.content') || changes.config.has('modes.list.content')) {
      const display = resolveContentDisplay(this.context.config, 'list')
      for (const line of this.lines) {
        const changed = line.updateConfig(display)
        this.layoutDirty ||= changed.layout
        timeCuesChanged ||= changed.timeCues
      }
    }

    if (timeCuesChanged) {
      this.timeline.replace(this.lines.flatMap((line) => line.timeCues))
    }
  }

  private updateAlignment() {
    const { player, config } = this.context
    const duet = config.current.modes.list.layout.duet
    if (duet === this.duet) {
      return
    }

    const positions = resolveLinePositions(player.currentInfo, duet)
    for (const [index, line] of this.lines.entries()) {
      const position = positions[index]!
      if (line.element.getAttribute('position') !== position) {
        line.element.setAttribute('position', position)
      }
    }
    this.content.toggleAttribute('duet', positions.includes('right'))
    this.duet = duet
    this.layoutDirty = true
  }

  private updateLineState(activeIndexes: readonly number[], currentIndexes: readonly number[], timeChanged: boolean) {
    const active = new Set(activeIndexes)
    const current = new Set(currentIndexes)
    const lyricTime = this.context.player.currentTime + this.context.player.currentOffset
    const playing = this.context.player.currentPlaying

    for (const [index, line] of this.lines.entries()) {
      line.updateState(active.has(index), current.has(index), lyricTime, playing, timeChanged)
    }
  }

  private updateBackgrounds(immediate = false) {
    const showAll = !this.following || this.scroll.isBrowsing
    for (const line of this.lines) {
      const changed = line.updateBackground(showAll, immediate)
      if (changed) {
        this.positionsDirty = true
        this.positionDelay = Math.max(this.positionDelay, line.backgroundExitDelay)
      }
    }
    this.backgroundsDirty = false
  }

  private resolvePositionReason(wasBrowsing: boolean, previousAnchor: number): ListLayoutReason {
    if (this.browsing) {
      return 'browse'
    }

    if (wasBrowsing) {
      return 'resume'
    }

    if (this.positionsDirty && this.scroll.index === previousAnchor) {
      return 'background'
    }

    return 'follow'
  }

  private positionLines(reason: ListLayoutReason) {
    const list = this.context.config.current.modes.list
    if (this.positionsDirty) {
      const gap = Number.isFinite(list.layout.gap) ? Math.max(0, list.layout.gap) : DEFAULT.layout.gap
      this.layout.arrange(gap)
      this.positionsDirty = false
    }

    this.layout.position(this.scroll.index, this.viewportHeight, list.scroll, {
      follow: this.following,
      reason: this.reducedMotion?.matches ? 'immediate' : reason,
      delay: this.positionDelay,
    })
    this.positionDelay = 0
  }

  private hasStoppedBackgroundTransition(changes: RenderChanges<LyricRendererConfigKeys>): boolean {
    const changed =
      changes.config.has('common.content.background.collapse.transition') || changes.config.has('modes.list.content.background.collapse.transition')
    if (!changed) {
      return false
    }

    const enabled = this.context.config.resolve(
      'modes.list.content.background.collapse.transition.enabled',
      'common.content.background.collapse.transition.enabled',
    )
    if (!enabled) {
      return true
    }

    const duration = this.context.config.resolve(
      'modes.list.content.background.collapse.transition.exit.duration',
      'common.content.background.collapse.transition.exit.duration',
    )

    return Number.isFinite(duration) && duration <= 0
  }

  private updateLayout(changes: RenderChanges<LyricRendererConfigKeys>, reason: ListLayoutReason) {
    const layoutChanged = this.layoutDirty || changes.size || changes.config.has('modes.list.layout')
    if (layoutChanged) {
      this.viewportHeight = this.element.clientHeight
      for (const line of this.lines) {
        line.measureWords()
      }

      this.layout.measure(this.lines)
      this.layoutDirty = this.viewportHeight === 0
      this.positionsDirty = true
    }

    const anchorChanged = changes.config.has('modes.list.scroll.anchor') || changes.config.has('modes.list.scroll.follow')
    const immediate = layoutChanged || anchorChanged || changes.time || this.hasStoppedBackgroundTransition(changes)

    this.positionLines(immediate ? 'immediate' : reason)
  }

  private updateBlur(immediate = false) {
    this.blur.update(this.lines, this.context.config.current.modes.list.effect.blur, {
      follow: this.following,
      browsing: this.scroll.isBrowsing,
      immediate,
    })
    this.blurDirty = false
  }

  /**
   * Preserves manual browsing across playback updates and keeps automatic return free of stagger delays.
   */
  update(changes: RenderChanges<LyricRendererConfigKeys>) {
    if (this.isDisposed) {
      return
    }

    const wasBrowsing = this.browsing
    const previousAnchor = this.scroll.index
    this.updateStyle(changes)

    const { currentInfo, activeIndexes, currentIndexes } = this.context.player
    const list = this.context.config.current.modes.list
    const timed = currentInfo.timing === TimingLevel.LINE || currentInfo.timing === TimingLevel.WORD
    const follow = list.scroll.follow && timed
    this.following = follow
    this.syncContent(changes)

    if (changes.seek) {
      this.scroll.reset()
    }

    const activeIndex = follow ? (activeIndexes[0] ?? 0) : undefined
    this.scroll.update(activeIndex, this.lines.length, list.scroll.resume)
    this.browsing = this.scroll.isBrowsing

    this.updateAlignment()
    this.updateLineState(activeIndexes, currentIndexes, changes.time)
    this.updateBackgrounds(changes.lyric || changes.time || changes.size || this.layoutDirty || changes.config.has('modes.list.layout'))

    const reason = this.resolvePositionReason(wasBrowsing, previousAnchor)
    this.updateLayout(changes, reason)
    this.updateBlur(changes.lyric || changes.time)
    this.timeline.sync()
  }

  /**
   * Advances source highlights without applying follow delays to background-only layout changes.
   */
  updateTime(lyricTime: number): number {
    const next = this.timeline.updateTime(lyricTime, this.context.player.currentPlaying)
    if (this.backgroundsDirty) {
      this.updateBackgrounds()
      if (this.positionsDirty) {
        this.positionLines('background')
      }
    }

    if (this.blurDirty) {
      this.updateBlur()
    }

    return next
  }

  /**
   * Releases document subscriptions and row state before removing the list.
   */
  dispose() {
    this.isDisposed = true
    this.observer.disconnect()
    this.fonts.removeEventListener('loadingdone', this.handleSizeChange)
    this.reducedMotion?.removeEventListener('change', this.handleMotionChange)
    this.scroll.dispose()
    this.layout.clear()
    this.timeline.replace([])

    for (const line of this.lines) {
      line.dispose()
    }

    this.lines = []
    this.element.remove()
  }
}
