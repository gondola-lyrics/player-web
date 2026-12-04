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
  private alignment?: ListModeConfigRequired['layout']['align']
  private styleInitialized = false
  private layoutDirty = true
  private blurDirty = true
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
    this.alignment = undefined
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
    if (this.styleInitialized && !changes.config.has('common.content.style') && !changes.config.has('modes.list.content.style')) {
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
    } else if (
      changes.config.has('common.content.unit') ||
      changes.config.has('modes.list.content.unit') ||
      changes.config.has('common.content.word') ||
      changes.config.has('modes.list.content.word')
    ) {
      const display = resolveContentDisplay(this.context.config, 'list')
      for (const line of this.lines) {
        const changed = line.updateConfig(display)
        this.layoutDirty ||= changed
        timeCuesChanged ||= changed
      }
    }

    if (timeCuesChanged) {
      this.timeline.replace(this.lines.flatMap((line) => line.timeCues))
    }
  }

  private updateAlignment(align: ListModeConfigRequired['layout']['align']) {
    if (align === this.alignment) {
      return
    }

    for (const line of this.lines) {
      line.element.setAttribute('position', align)
    }
    this.alignment = align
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

  private updateLayout(changes: RenderChanges<LyricDomRendererConfigKeys>, list: ListModeConfigRequired, follow: boolean) {
    const height = this.element.clientHeight
    const layoutChanged = this.layoutDirty || changes.size || changes.config.has('modes.list.layout')
    if (layoutChanged) {
      for (const line of this.lines) {
        line.measureWords()
      }

      const gap = Number.isFinite(list.layout.gap) ? Math.max(0, list.layout.gap) : DEFAULT.layout.gap
      this.layout.measure(this.lines, gap)
      this.layoutDirty = height === 0
    }

    const anchorChanged = changes.config.has('modes.list.scroll.anchor') || changes.config.has('modes.list.scroll.follow')
    this.layout.position(this.scroll.index, height, list.scroll, {
      follow,
      browsing: this.scroll.isBrowsing,
      immediate: layoutChanged || anchorChanged,
    })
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
    this.updateAlignment(list.layout.align)
    this.updateLineState(activeIndexes, currentIndexes, changes.time)
    this.updateLayout(changes, list, follow)
    this.updateBlur(changes.lyric || changes.time)
    this.timeline.sync()
  }

  updateTime(lyricTime: number): number {
    const next = this.timeline.updateTime(lyricTime, this.context.player.currentPlaying)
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
