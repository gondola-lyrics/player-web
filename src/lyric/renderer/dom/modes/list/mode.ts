import type { RenderChanges } from '@root/lyric/renderer/common/types'
import type { LyricDomRendererConfigKeys } from '@root/lyric/renderer/dom/config'
import type { RenderContext } from '@root/lyric/renderer/dom/context'
import type { RenderMode } from '@root/lyric/renderer/dom/modes/types'
import type { ListModeConfigRequired } from './config'

import { TimingLevel } from '@gondola-lyrics/model/common'

import { buildClassName } from '@root/lyric/renderer/dom/css'
import { LineElement } from '@root/lyric/renderer/dom/components/line'
import { resolveContentDisplay } from '@root/lyric/renderer/dom/components/line/content'
import { RenderTimeline } from '@root/lyric/renderer/dom/timeline'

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

  private rebuildLines() {
    this.observer.disconnect()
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

  private updateStyle(changes: RenderChanges<LyricDomRendererConfigKeys>) {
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

  private syncContent(changes: RenderChanges<LyricDomRendererConfigKeys>) {
    this.syncFonts()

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

  private positionLines(immediate = false) {
    const list = this.context.config.current.modes.list
    if (this.positionsDirty) {
      const gap = Number.isFinite(list.layout.gap) ? Math.max(0, list.layout.gap) : DEFAULT.layout.gap
      this.layout.arrange(gap)
      this.positionsDirty = false
    }

    this.layout.position(this.scroll.index, this.viewportHeight, list.scroll, {
      follow: this.following,
      browsing: this.scroll.isBrowsing,
      immediate,
      delay: this.positionDelay,
    })
    this.positionDelay = 0
  }

  private updateLayout(changes: RenderChanges<LyricDomRendererConfigKeys>) {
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

    const isChangeAnchor = changes.config.has('modes.list.scroll.anchor') || changes.config.has('modes.list.scroll.follow')
    const isChangeBackground =
      changes.config.has('common.content.background.collapse.transition') || changes.config.has('modes.list.content.background.collapse.transition')
    const isEnableBackgroundCollapseTransition =
      this.context.config.resolve(
        'modes.list.content.background.collapse.transition.enabled',
        'common.content.background.collapse.transition.enabled',
      ) ||
      this.context.config.resolve(
        'modes.list.content.background.collapse.transition.exit.duration',
        'common.content.background.collapse.transition.exit.duration',
      ) <= 0
    const isStopBackground = isChangeBackground && isEnableBackgroundCollapseTransition
    this.positionLines(layoutChanged || isChangeAnchor || changes.time || isStopBackground)
  }

  private updateBlur(immediate = false) {
    this.blur.update(this.lines, this.context.config.current.modes.list.effect.blur, {
      follow: this.following,
      browsing: this.scroll.isBrowsing,
      immediate,
    })
    this.blurDirty = false
  }

  update(changes: RenderChanges<LyricDomRendererConfigKeys>) {
    if (this.isDisposed) {
      return
    }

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
    this.updateAlignment()
    this.updateLineState(activeIndexes, currentIndexes, changes.time)
    this.updateBackgrounds(changes.lyric || changes.time || changes.size || this.layoutDirty || changes.config.has('modes.list.layout'))
    this.updateLayout(changes)
    this.updateBlur(changes.lyric || changes.time)
    this.timeline.sync()
  }

  updateTime(lyricTime: number): number {
    const next = this.timeline.updateTime(lyricTime, this.context.player.currentPlaying)
    if (this.backgroundsDirty) {
      this.updateBackgrounds()
      if (this.positionsDirty) {
        this.positionLines()
      }
    }
    if (this.blurDirty) {
      this.updateBlur()
    }
    return next
  }

  dispose() {
    this.isDisposed = true
    this.observer.disconnect()
    this.fonts.removeEventListener('loadingdone', this.handleSizeChange)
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
