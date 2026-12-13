import type { EnrichedLine } from '@gondola-lyrics/model/enriched'
import type { TimeCue } from '@root/lyric/renderer/timeline'
import type { ContentChanges, ContentDisplay, LineInteractions } from './content'

import { EnrichedLineType } from '@gondola-lyrics/model/enriched'

import { buildClassName, buildLineVariableKey } from '@root/lyric/renderer/style/css'

import { LineContentElement } from './content'
import { BackgroundElement } from './background'

const BLUR_FILTER = buildLineVariableKey('line-blur-filter')

export class LineElement {
  readonly element: HTMLDivElement

  private readonly main: LineContentElement
  private readonly backgrounds: LineContentElement[] = []
  private readonly background?: BackgroundElement
  private readonly cues: TimeCue[] = []
  private active?: boolean
  private played?: boolean
  private current?: boolean
  private blur = 0

  constructor(
    document: Document,
    private readonly line: EnrichedLine,
    index: number,
    display: ContentDisplay,
    interactions: LineInteractions,
    onActiveChange: (index: number) => void,
  ) {
    this.element = document.createElement('div')
    this.element.className = buildClassName('wrapper')

    this.main = new LineContentElement(document, line, index, display, interactions, onActiveChange)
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
  updateConfig(display: ContentDisplay): ContentChanges {
    this.background?.updateConfig(display.background)
    const changes = this.main.updateConfig(display)
    for (const background of this.backgrounds) {
      const changed = background.updateConfig(display)
      changes.layout ||= changed.layout
      changes.timeCues ||= changed.timeCues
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
   * Keeps the whole row clear while its main text or any background source is highlighted.
   */
  get isFocused(): boolean {
    return this.main.isActive || this.backgrounds.some((background) => background.isActive)
  }

  /**
   * Resolves visibility after all sources have synchronized their highlights.
   */
  updateBackground(showAll: boolean, immediate: boolean): boolean {
    return this.background?.updateState(this.isFocused, showAll, immediate) ?? false
  }

  /**
   * Whether the list reserves space for the group's background vocals.
   */
  get backgroundExpanded(): boolean {
    return this.background?.isExpanded ?? false
  }

  /**
   * Keeps following rows outside the backgrounds until their fade finishes.
   */
  get backgroundExitDelay(): number {
    return this.background?.exitDelay ?? 0
  }

  /**
   * Updates the row filter only when its target radius changes, releasing it at zero.
   */
  updateBlur(radius: number) {
    if (radius === this.blur) {
      return
    }

    this.blur = radius
    if (radius > 0) {
      this.element.style.setProperty(BLUR_FILTER, `blur(${radius}px)`)
    } else {
      this.element.style.removeProperty(BLUR_FILTER)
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
