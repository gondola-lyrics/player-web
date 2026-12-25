import type { EnrichedLine } from '@gondola-lyrics/model/enriched'
import type { TimeCue } from '@root/lyric/renderer/timeline'
import type { ContentChanges, ContentDisplay, LineInteractions } from './content'

import { EnrichedLineType } from '@gondola-lyrics/model/enriched'

import { buildClassName } from '@root/lyric/renderer/style/css'

import { LineContentElement } from './content'
import { BackgroundElement } from './background'

export interface LineVisualStyle {
  /**
   * Vertical offset in CSS pixels applied via the independent `translate` property.
   * Pass `null` to clear the inline offset.
   */
  translateY?: number | null

  /**
   * Gaussian blur radius in CSS pixels applied via `filter`.
   * Values at or below zero or `null` clear the inline filter.
   */
  blur?: number | null

  /**
   * Row-level opacity multiplier clamped to 0–1 and applied via `opacity`.
   * Pass `null` to clear the inline opacity.
   */
  opacity?: number | null

  /**
   * Uniform row scale factor applied via the independent `scale` property.
   * Pass `null` to clear the inline scale.
   */
  scale?: number | null

  /**
   * Inline `transition-delay` list matching the active mode's transition properties.
   * Pass `null` to clear the inline override.
   */
  transitionDelay?: string | null

  /**
   * Hints GPU layer promotion while time-driven JS motion updates `translate` each frame.
   */
  promoting?: boolean
}

export interface LineStyleTarget {
  /**
   * Last vertical offset written through `updateStyle`, if any.
   */
  readonly renderedTranslateY: number | undefined

  /**
   * Applies a partial set of non-inherited visual styles directly to the row wrapper.
   */
  updateStyle(style: Readonly<LineVisualStyle>): void
}

export class LineElement implements LineStyleTarget {
  readonly element: HTMLDivElement

  private readonly main: LineContentElement
  private readonly backgrounds: LineContentElement[] = []
  private readonly background?: BackgroundElement
  private readonly cues: TimeCue[] = []
  private active?: boolean
  private played?: boolean
  private current?: boolean
  private renderedY?: number
  private blur = 0
  private opacity: number | null = null
  private scale: number | null = null
  private transitionDelay: string | null = null
  private promoting = false

  constructor(
    document: Document,
    private readonly line: EnrichedLine,
    index: number,
    display: ContentDisplay,
    interactions: LineInteractions,
    onActiveChange: (index: number) => void,
    onInterludeOutroFade?: (index: number) => void,
  ) {
    this.element = document.createElement('div')
    this.element.className = buildClassName('wrapper')

    this.main = new LineContentElement(document, line, index, display, interactions, onActiveChange, false, onInterludeOutroFade)
    this.element.appendChild(this.main.element)

    if (line.type !== EnrichedLineType.INSTRUMENTAL && line.backgrounds.length > 0) {
      this.background = new BackgroundElement(document, display.background)
      this.element.appendChild(this.background.element)
      for (const background of line.backgrounds) {
        const content = new LineContentElement(document, background, index, display, interactions, onActiveChange, true)
        this.backgrounds.push(content)
        this.background.element.appendChild(content.element)
      }
    }

    if (line.time?.end !== undefined) {
      this.cues.push({
        range: { start: line.time.end },
        update: (lyricTime, playing) => {
          this.syncPlayed(lyricTime, playing)
          return false
        },
      })
    }
  }

  private syncPlayed(lyricTime: number, playing: boolean) {
    const played = this.active !== true && lyricTime >= (this.line.time?.end ?? Infinity)
    if (played === this.played) {
      return
    }

    this.element.toggleAttribute('played', played)
    this.played = played
    for (const background of this.backgrounds) {
      background.updateState(!played, lyricTime, playing, false)
    }
  }

  /**
   * Combines layout and timeline changes from the main source and all backgrounds.
   */
  updateConfig(display: ContentDisplay, lyricTime?: number, playing?: boolean): ContentChanges {
    this.background?.updateConfig(display.background)
    const changes = this.main.updateConfig(display, lyricTime, playing)
    for (const background of this.backgrounds) {
      const changed = background.updateConfig(display, lyricTime, playing)
      changes.layout ||= changed.layout
      changes.timeCues ||= changed.timeCues
      changes.readWords = Boolean(changes.readWords || changed.readWords)
    }

    return changes
  }

  /**
   * Timeline entries for every source, including background vocals that start before the main line.
   */
  get timeCues(): TimeCue[] {
    return [...this.cues, ...this.main.timeCues, ...this.backgrounds.flatMap((background) => background.timeCues)]
  }

  /**
   * Whether the main text source itself is currently highlighted.
   */
  get isMainActive(): boolean {
    return this.main.isActive
  }

  /**
   * Keeps the whole row clear while its main text or any background source is highlighted.
   */
  get isFocused(): boolean {
    return this.main.isActive || this.backgrounds.some((background) => background.isActive)
  }

  /**
   * Synchronizes manual browsing visibility when played rows fall back to the normal style.
   */
  updateBrowsing(browsing: boolean) {
    this.main.updateBrowsing(browsing)
    for (const background of this.backgrounds) {
      background.updateBrowsing(browsing)
    }
  }

  /**
   * Resolves visibility after all sources have synchronized their highlights.
   */
  updateBackground(showAll: boolean, immediate: boolean): boolean {
    return this.background?.updateState(this.isFocused, showAll, immediate) ?? false
  }

  /**
   * Synchronizes an expanding background's start delay with the list's row spacing schedule.
   */
  updateBackgroundEnterDelay(delay: number) {
    this.background?.updateEnterDelay(delay)
  }

  /**
   * Whether the list reserves space for the group's background vocals.
   */
  get backgroundExpanded(): boolean {
    return this.background?.isExpanded ?? false
  }

  /**
   * Whether this row renders an instrumental interlude dot indicator.
   */
  get isInterlude(): boolean {
    return this.main.isInterlude
  }

  /**
   * Whether this row currently reserves its natural interlude footprint (always true for normal vocal rows).
   */
  get interludeExpanded(): boolean {
    return this.main.interludeExpanded
  }

  /**
   * Whether an interlude row's exit fade has reached zero opacity.
   */
  get isInterludeOutroFaded(): boolean {
    return this.main.isInterludeOutroFaded
  }

  /**
   * Timeline cues driving interlude dot animation frames for this row.
   */
  get interludeTimeCues(): TimeCue[] {
    return this.main.interludeTimeCues
  }

  /**
   * Timeline cues driving frame-stepped emphasis animations for this row and its backgrounds.
   */
  get emphasisTimeCues(): TimeCue[] {
    if (this.backgrounds.length === 0) {
      return this.main.emphasisTimeCues
    }

    return [...this.main.emphasisTimeCues, ...this.backgrounds.flatMap((background) => background.emphasisTimeCues)]
  }

  /**
   * Updates the collapsed state of an interlude row and returns whether row layout changed.
   */
  updateInterlude(expanded: boolean): boolean {
    return this.main.updateInterlude(expanded)
  }

  /**
   * Keeps following rows outside the backgrounds until their fade finishes.
   */
  get backgroundExitDelay(): number {
    return this.background?.exitDelay ?? 0
  }

  /**
   * Last vertical offset written through `updateStyle`, if any.
   */
  get renderedTranslateY(): number | undefined {
    return this.renderedY
  }

  /**
   * Applies non-inherited row visual styles in one cached pass without invalidating descendant word styles.
   */
  updateStyle(style: Readonly<LineVisualStyle>) {
    const inline = this.element.style

    if (style.translateY !== undefined) {
      if (style.translateY === null) {
        if (this.renderedY !== undefined || inline.translate !== '') {
          inline.translate = ''
          this.renderedY = undefined
        }
      } else if (Number.isFinite(style.translateY) && style.translateY !== this.renderedY) {
        inline.translate = `0 ${style.translateY}px`
        this.renderedY = style.translateY
      }
    }

    if (style.blur !== undefined) {
      const next = style.blur === null || !Number.isFinite(style.blur) || style.blur <= 0 ? 0 : style.blur
      if (next !== this.blur) {
        this.blur = next
        inline.filter = next > 0 ? `blur(${next}px)` : ''
      }
    }

    if (style.opacity !== undefined) {
      const next = style.opacity === null || !Number.isFinite(style.opacity) ? null : Math.min(1, Math.max(0, style.opacity))
      if (next !== this.opacity) {
        this.opacity = next
        inline.opacity = next === null ? '' : String(next)
      }
    }

    if (style.scale !== undefined) {
      const next = style.scale === null || !Number.isFinite(style.scale) ? null : Math.max(0, style.scale)
      if (next !== this.scale) {
        this.scale = next
        inline.scale = next === null ? '' : String(next)
      }
    }

    if (style.transitionDelay !== undefined) {
      const next = style.transitionDelay || null
      if (next !== this.transitionDelay) {
        this.transitionDelay = next
        inline.transitionDelay = next ?? ''
      }
    }

    if (style.promoting !== undefined && style.promoting !== this.promoting) {
      this.promoting = style.promoting
      inline.willChange = style.promoting ? 'translate' : ''
    }
  }

  /**
   * Applies the list's row state and samples each source at the offset-adjusted lyric time in milliseconds.
   */
  updateState(active: boolean, current: boolean, lyricTime: number, playing: boolean, timeChanged = false) {
    const played = !active && lyricTime >= (this.line.time?.end ?? Infinity)
    if (active !== this.active) {
      this.element.toggleAttribute('active', active)
      this.active = active
    }
    if (played !== this.played) {
      this.element.toggleAttribute('played', played)
      this.played = played
    }

    if (current !== this.current) {
      if (current) {
        this.element.setAttribute('aria-current', 'true')
      } else {
        this.element.removeAttribute('aria-current')
      }
      this.current = current
    }

    this.main.updateState(active, lyricTime, playing, timeChanged)
    // Background vocals keep their own start but share the main line's release.
    for (const background of this.backgrounds) {
      background.updateState(!played, lyricTime, playing, timeChanged)
    }
  }

  /**
   * Reads main and background mask geometry without writing styles.
   */
  readWords() {
    this.main.readWords()
    for (const background of this.backgrounds) {
      background.readWords()
    }
  }

  /**
   * Applies main and background mask geometry collected by `readWords()`.
   */
  applyWords() {
    this.main.applyWords()
    for (const background of this.backgrounds) {
      background.applyWords()
    }
  }

  /**
   * Refreshes the main and background masks after fonts or wrapping change.
   */
  measureWords() {
    this.readWords()
    this.applyWords()
  }

  /**
   * Measures in layout coordinates so animations preserve the row's scroll anchor.
   */
  measure(): {
    /**
     * Full row height in CSS pixels, including background vocals.
     */
    height: number
    /**
     * Natural background height, including spacing, excluded from a collapsed row's footprint.
     */
    backgroundHeight: number
    /**
     * Center of the main text or interlude in CSS pixels from the row's top edge.
     */
    anchorY: number
  } {
    const { anchorY } = this.main.measure()
    return {
      height: this.element.offsetHeight,
      backgroundHeight: this.background?.element.offsetHeight ?? 0,
      anchorY: this.main.element.offsetTop + anchorY,
    }
  }

  dispose() {
    this.main.dispose()
    for (const background of this.backgrounds) {
      background.dispose()
    }

    this.backgrounds.length = 0
    this.cues.length = 0
    this.element.remove()
  }
}
