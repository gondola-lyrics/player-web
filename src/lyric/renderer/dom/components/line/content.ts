import type { EnrichedLine, EnrichedLineBackground } from '@gondola-lyrics/model/enriched'
import type { WordEffects } from '@root/lyric/renderer/dom/components/word/config'
import type { LyricDomRendererConfigManager, LyricDomRendererMode } from '@root/lyric/renderer/dom/config'
import type { LyricDomRendererEventMap } from '@root/lyric/renderer/dom/events'
import type { TimeCue } from '@root/lyric/renderer/dom/timeline'
import type { ContentUnit } from './config'

import { isTimeInTimeRange } from '@gondola-lyrics/model/common'
import { EnrichedLineType, getEnrichedLineContentText, hasEnrichedLineWords } from '@gondola-lyrics/model/enriched'

import { buildClassName } from '@root/lyric/renderer/dom/css'
import { TimedWords } from '@root/lyric/renderer/dom/components/word'

export interface LineInteractions {
  click: LyricDomRendererEventMap['line-click']
  contextMenu: LyricDomRendererEventMap['line-context-menu']
}

export interface ContentDisplay {
  /**
   * Preferred display unit, with whole-line text as the fallback for sources without word data.
   */
  unit: ContentUnit
  effects: WordEffects
}

/**
 * Resolves the mode's display settings with per-field fallbacks to the shared configuration.
 */
export const resolveContentDisplay = (config: LyricDomRendererConfigManager, mode: LyricDomRendererMode): ContentDisplay => {
  return {
    unit: config.resolve(`modes.${mode}.content.unit`, 'common.content.unit'),
    effects: {
      mask: config.resolve(`modes.${mode}.content.word.mask.enabled`, 'common.content.word.mask.enabled'),
      float: {
        enabled: config.resolve(`modes.${mode}.content.word.float.enabled`, 'common.content.word.float.enabled'),
        from: config.resolve(`modes.${mode}.content.word.float.from`, 'common.content.word.float.from'),
        to: config.resolve(`modes.${mode}.content.word.float.to`, 'common.content.word.float.to'),
      },
      emphasis: config.resolve(`modes.${mode}.content.word.emphasis.enabled`, 'common.content.word.emphasis.enabled'),
    },
  }
}

export class LineContentElement {
  readonly element: HTMLDivElement

  private readonly text: HTMLDivElement | null
  private readonly cues: TimeCue[] = []
  private words?: TimedWords | null
  private heldActive = false
  private lyricTime = -Infinity
  private playing = false
  private renderedActive?: boolean
  private renderedPlayed?: boolean

  constructor(
    document: Document,
    private readonly line: EnrichedLine | EnrichedLineBackground,
    private readonly index: number,
    display: ContentDisplay,
    private readonly interactions: LineInteractions,
    private readonly onActiveChange: () => void,
    private readonly background = false,
  ) {
    this.element = document.createElement('div')
    this.text = null

    if ('type' in line && line.type === EnrichedLineType.INSTRUMENTAL) {
      this.element.className = buildClassName('interlude')
      this.element.textContent = '···'
      this.element.setAttribute('aria-label', 'Instrumental')
    } else {
      this.element.className = buildClassName('normal')
      this.element.classList.toggle(buildClassName('background'), background)

      const language = line.languages.find((language) => language.trim().length > 0)
      if (language) {
        this.element.lang = language
      }

      this.text = document.createElement('div')
      this.element.appendChild(this.text)
    }

    this.updateConfig(display)
    if (line.time) {
      this.cues.push({
        range: line.time,
        update: (lyricTime, playing) => {
          this.lyricTime = lyricTime
          this.playing = playing
          this.syncState()
          return false
        },
      })
    }

    this.element.addEventListener('click', this.handleClick)
    this.element.addEventListener('contextmenu', this.handleContextMenu)
  }

  private syncState(timeChanged = false) {
    const held = this.heldActive && (!this.background || this.lyricTime >= (this.line.time?.start ?? Infinity))
    const active = held || isTimeInTimeRange(this.line.time, this.lyricTime)
    const played = !active && this.lyricTime >= (this.line.time?.end ?? Infinity)
    this.words?.updateState(active, this.lyricTime, this.playing, timeChanged)

    if (active !== this.renderedActive) {
      this.element.toggleAttribute('active', active)
      this.text?.toggleAttribute('active', active)
      this.renderedActive = active
      this.onActiveChange()
    }
    if (played !== this.renderedPlayed) {
      this.element.toggleAttribute('played', played)
      this.text?.toggleAttribute('played', played)
      this.renderedPlayed = played
    }
  }

  private handleClick = (event: MouseEvent) => {
    if (event.defaultPrevented) {
      return
    }

    // Let users select lyric text without triggering the line's click action.
    const selection = this.element.ownerDocument.getSelection()
    if (event.detail > 0 && selection && !selection.isCollapsed) {
      for (let index = 0; index < selection.rangeCount; index++) {
        if (selection.getRangeAt(index).intersectsNode(this.element)) {
          return
        }
      }
    }

    this.interactions.click(this.line, this.index, event)
  }

  private handleContextMenu = (event: MouseEvent) => {
    this.interactions.contextMenu(this.line, this.index, event)
  }

  /**
   * Returns true when the text representation or timed word effects were rebuilt.
   */
  updateConfig({ unit, effects }: ContentDisplay): boolean {
    if (!this.text) {
      return false
    }

    if (unit === 'word' && hasEnrichedLineWords(this.line)) {
      const previous = this.words?.effects
      if (
        previous &&
        previous.mask === effects.mask &&
        previous.float.enabled === effects.float.enabled &&
        previous.float.from === effects.float.from &&
        previous.float.to === effects.float.to &&
        previous.emphasis === effects.emphasis
      ) {
        return false
      }

      this.words?.dispose()
      this.text.className = buildClassName('syllable')
      this.words = new TimedWords(this.text, this.line.content!.words, this.line.time, this.background, effects)
    } else {
      if (this.words === null) {
        return false
      }

      this.words?.dispose()
      this.words = null
      this.text.className = buildClassName('plain')
      this.text.textContent = getEnrichedLineContentText(this.line.content)
    }

    return true
  }

  /**
   * Timeline entries for the source's state and any timed word effects.
   */
  get timeCues(): TimeCue[] {
    return [...this.cues, ...(this.words?.cues ?? [])]
  }

  /**
   * Includes both display holds and the source's independent timing.
   */
  get isActive(): boolean {
    return this.renderedActive === true
  }

  /**
   * Combines a display hold with the source's own timing using lyric time in milliseconds.
   * Background holds apply only after the source starts.
   */
  updateState(heldActive: boolean, lyricTime: number, playing: boolean, timeChanged = false) {
    this.heldActive = heldActive
    this.lyricTime = lyricTime
    this.playing = playing
    this.syncState(timeChanged)
  }

  measureWords() {
    this.words?.measure()
  }

  /**
   * Measures in layout coordinates so word effects preserve the scroll anchor.
   */
  measure(): {
    /**
     * Untransformed height of the source element in CSS pixels.
     */
    height: number
    /**
     * Center of the text or interlude in CSS pixels from the source element's top edge.
     */
    anchorY: number
  } {
    const anchorY = this.text ? this.text.offsetTop + this.text.offsetHeight / 2 : this.element.offsetHeight / 2
    return { height: this.element.offsetHeight, anchorY }
  }

  dispose() {
    this.element.removeEventListener('click', this.handleClick)
    this.element.removeEventListener('contextmenu', this.handleContextMenu)
    this.words?.dispose()
    this.words = null
    this.cues.length = 0
    this.element.remove()
  }
}
