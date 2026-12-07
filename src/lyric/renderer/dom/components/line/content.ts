import type { EnrichedLine, EnrichedLineBackground } from '@gondola-lyrics/model/enriched'
import type { WordEffects } from '@root/lyric/renderer/dom/components/word/config'
import type { LyricDomRendererConfigManager, LyricDomRendererMode } from '@root/lyric/renderer/dom/config'
import type { LyricDomRendererEventMap } from '@root/lyric/renderer/dom/events'
import type { TimeCue } from '@root/lyric/renderer/dom/timeline'
import type { AnnotationConfig } from './annotation/config'
import type { BackgroundConfigRequired } from './background/config'
import type { ContentSlot, ContentUnit } from './config'

import { isTimeInTimeRange } from '@gondola-lyrics/model/common'
import { EnrichedLineType, getEnrichedLineContentText, hasEnrichedLineWords } from '@gondola-lyrics/model/enriched'

import { buildClassName } from '@root/lyric/renderer/dom/css'
import { TimedWords } from '@root/lyric/renderer/dom/components/word'

import { AnnotationElement, resolveAnnotationText } from './annotation'
import { DEFAULT_SORT } from './config'

export interface LineInteractions {
  click: LyricDomRendererEventMap['line-click']
  contextMenu: LyricDomRendererEventMap['line-context-menu']
}

export interface ContentDisplay {
  /**
   * Preferred display unit, with whole-line text as the fallback for sources without word data.
   */
  unit: ContentUnit
  sort: readonly ContentSlot[]
  annotation: AnnotationConfig
  background: BackgroundConfigRequired
  effects: WordEffects
}

export interface ContentChanges {
  layout: boolean
  timeCues: boolean
}

const resolveSort = (sort: readonly ContentSlot[]): ContentSlot[] => {
  const slots = new Set(sort.filter((slot) => DEFAULT_SORT.includes(slot)))
  return [...slots, ...DEFAULT_SORT.filter((slot) => !slots.has(slot))]
}

/**
 * Resolves the mode's display settings with per-field fallbacks to the shared configuration.
 */
export const resolveContentDisplay = (config: LyricDomRendererConfigManager, mode: LyricDomRendererMode): ContentDisplay => {
  return {
    unit: config.resolve(`modes.${mode}.content.unit`, 'common.content.unit'),
    sort: resolveSort(config.resolve(`modes.${mode}.content.sort`, 'common.content.sort')),
    background: {
      collapse: {
        enabled: config.resolve(`modes.${mode}.content.background.collapse.enabled`, 'common.content.background.collapse.enabled'),
        transition: {
          enabled: config.resolve(
            `modes.${mode}.content.background.collapse.transition.enabled`,
            'common.content.background.collapse.transition.enabled',
          ),
          enter: {
            duration: config.resolve(
              `modes.${mode}.content.background.collapse.transition.enter.duration`,
              'common.content.background.collapse.transition.enter.duration',
            ),
            easing: config.resolve(
              `modes.${mode}.content.background.collapse.transition.enter.easing`,
              'common.content.background.collapse.transition.enter.easing',
            ),
          },
          exit: {
            duration: config.resolve(
              `modes.${mode}.content.background.collapse.transition.exit.duration`,
              'common.content.background.collapse.transition.exit.duration',
            ),
            easing: config.resolve(
              `modes.${mode}.content.background.collapse.transition.exit.easing`,
              'common.content.background.collapse.transition.exit.easing',
            ),
          },
        },
      },
    },
    annotation: {
      enabled: config.resolve(`modes.${mode}.content.annotation.enabled`, 'common.content.annotation.enabled'),
      roman: {
        enabled: config.resolve(`modes.${mode}.content.annotation.roman.enabled`, 'common.content.annotation.roman.enabled'),
        language: config.resolve(`modes.${mode}.content.annotation.roman.language`, 'common.content.annotation.roman.language'),
        scheme: config.resolve(`modes.${mode}.content.annotation.roman.scheme`, 'common.content.annotation.roman.scheme'),
      },
      translate: {
        enabled: config.resolve(`modes.${mode}.content.annotation.translate.enabled`, 'common.content.annotation.translate.enabled'),
        language: config.resolve(`modes.${mode}.content.annotation.translate.language`, 'common.content.annotation.translate.language'),
      },
    },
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
  private readonly annotations = new Map<'roman' | 'translate', AnnotationElement>()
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
      const text = document.createElement('span')
      text.className = buildClassName('interlude-text')
      text.textContent = '···'
      this.element.appendChild(text)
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

  private updateText({ unit, effects }: ContentDisplay): boolean {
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
   * Updates annotation rows independently of timed words and reports layout and timeline changes separately.
   */
  updateConfig(display: ContentDisplay): ContentChanges {
    const timeCues = this.updateText(display)
    let layout = timeCues
    if (!this.text) {
      return { layout, timeCues }
    }

    for (const kind of ['roman', 'translate'] as const) {
      const content = resolveAnnotationText(this.line.annotation, kind, display.annotation)
      let row = this.annotations.get(kind)
      if (!content) {
        if (row) {
          row.dispose()
          this.annotations.delete(kind)
          layout = true
        }
        continue
      }

      if (!row) {
        row = new AnnotationElement(this.element.ownerDocument, kind)
        this.annotations.set(kind, row)
      }
      const changed = row.update(content)
      layout ||= changed
    }

    let index = 0
    for (const slot of display.sort) {
      const element = slot === 'main' ? this.text : this.annotations.get(slot)?.element
      if (element) {
        const current = this.element.children[index] ?? null
        if (current !== element) {
          this.element.insertBefore(element, current)
          // Equal-height reorders still move the main text's scroll anchor.
          layout = true
        }
        index++
      }
    }

    return { layout, timeCues }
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
    for (const annotation of this.annotations.values()) {
      annotation.dispose()
    }
    this.annotations.clear()
    this.cues.length = 0
    this.element.remove()
  }
}
