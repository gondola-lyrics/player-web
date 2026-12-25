import type { EnrichedLine, EnrichedLineBackground } from '@gondola-lyrics/model/enriched'
import type { WordEffects } from '@root/lyric/renderer/components/word/config'
import type { TimeCue } from '@root/lyric/renderer/timeline'
import type { AnnotationConfig } from './annotation/config'
import type { BackgroundConfigRequired } from './background/config'
import type { ContentConfigRequired, ContentSlot, ContentUnit } from './config'
import type { InterludeConfigRequired } from './interlude/config'

import { isTimeInTimeRange } from '@gondola-lyrics/model/common'
import { EnrichedLineType, getEnrichedLineContentText, hasEnrichedLineWords } from '@gondola-lyrics/model/enriched'

import { TimedWords } from '@root/lyric/renderer/components/word'
import { isSameWordEffects, needsWordRebuild } from '@root/lyric/renderer/components/word/config'
import { buildClassName } from '@root/lyric/renderer/style/css'

import { AnnotationElement, resolveAnnotationText } from './annotation'
import { DEFAULT_SORT } from './config'
import { InterludeElement } from './interlude'

export type LineInteractionHandler = (line: EnrichedLine | EnrichedLineBackground, index: number, event: MouseEvent) => void

export interface LineInteractions {
  click: LineInteractionHandler
  contextMenu: LineInteractionHandler
}

interface ContentStateHidden {
  readonly main: boolean
  readonly roman: boolean
  readonly translate: boolean
}

export interface ContentHiddenStates {
  readonly normal: ContentStateHidden
  readonly played: ContentStateHidden
}

export interface ContentDisplay {
  /**
   * Preferred display unit, with whole-line text as the fallback for sources without word data.
   */
  unit: ContentUnit
  sort: readonly ContentSlot[]
  annotation: AnnotationConfig
  background: BackgroundConfigRequired
  interlude: InterludeConfigRequired
  reducedMotion: boolean
  effects: WordEffects
  hidden: ContentHiddenStates
}

export interface ContentChanges {
  layout: boolean
  timeCues: boolean
  readWords?: boolean
}

const isZeroOpacity = (opacity: number | undefined): boolean => {
  return typeof opacity === 'number' && Number.isFinite(opacity) && opacity <= 0
}

const resolveAnnotationOpacity = (
  annotation: AnnotationConfig,
  kind: 'roman' | 'translate',
  state: 'normal' | 'played',
  fallback: number,
): number => {
  return annotation[kind]?.style?.states?.[state]?.opacity ?? annotation.style?.states?.[state]?.opacity ?? fallback
}

const resolveStateHidden = (content: ContentConfigRequired, state: 'normal' | 'played'): ContentStateHidden => {
  const mainOpacity = content.style.states[state].opacity
  return {
    main: isZeroOpacity(mainOpacity),
    roman: isZeroOpacity(resolveAnnotationOpacity(content.annotation, 'roman', state, mainOpacity)),
    translate: isZeroOpacity(resolveAnnotationOpacity(content.annotation, 'translate', state, mainOpacity)),
  }
}

const resolveSort = (sort: readonly ContentSlot[]): ContentSlot[] => {
  const slots = new Set(sort.filter((slot) => DEFAULT_SORT.includes(slot)))
  return [...slots, ...DEFAULT_SORT.filter((slot) => !slots.has(slot))]
}

/**
 * Normalizes a content configuration snapshot into the display settings consumed by line components.
 */
export const resolveContentDisplay = (content: ContentConfigRequired, reducedMotion = false, hasModelEmphasis = false): ContentDisplay => {
  return {
    unit: content.unit,
    sort: resolveSort(content.sort),
    background: content.background,
    interlude: content.interlude,
    reducedMotion,
    annotation: content.annotation,
    effects: {
      mask: content.word.mask.enabled,
      float: content.word.float,
      emphasis: content.word.emphasis,
      activeColor: content.style.states.active.color,
      reducedMotion,
      hasModelEmphasis,
    },
    hidden: {
      normal: resolveStateHidden(content, 'normal'),
      played: resolveStateHidden(content, 'played'),
    },
  }
}

export class LineContentElement {
  readonly element: HTMLDivElement

  private readonly text: HTMLDivElement | null
  private readonly interlude?: InterludeElement
  private readonly cues: TimeCue[] = []
  private readonly annotations = new Map<'roman' | 'translate', AnnotationElement>()
  private words?: TimedWords | null
  private heldActive = false
  private lyricTime = -Infinity
  private playing = false
  private renderedActive?: boolean
  private renderedPlayed?: boolean
  private browsing = false
  private normalHidden = false
  private playedHidden = false
  private hidden = false

  constructor(
    document: Document,
    private readonly line: EnrichedLine | EnrichedLineBackground,
    private readonly index: number,
    display: ContentDisplay,
    private readonly interactions: LineInteractions,
    private readonly onActiveChange: (index: number) => void,
    private readonly background = false,
    onInterludeOutroFade?: (index: number) => void,
  ) {
    this.element = document.createElement('div')
    this.text = null

    if ('type' in line && line.type === EnrichedLineType.INSTRUMENTAL) {
      this.element.className = buildClassName('interlude')
      this.interlude = new InterludeElement(this.element, line.time, display.interlude, () => {
        onInterludeOutroFade?.(this.index)
      })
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

    if (!this.interlude) {
      this.element.addEventListener('click', this.handleClick)
      this.element.addEventListener('contextmenu', this.handleContextMenu)
    }
  }

  private syncState(timeChanged = false) {
    const held = this.heldActive && (!this.background || this.lyricTime >= (this.line.time?.start ?? Infinity))
    const active = held || isTimeInTimeRange(this.line.time, this.lyricTime)
    const played = !active && this.lyricTime >= (this.line.time?.end ?? Infinity)
    const activeChanged = active !== this.renderedActive

    if (activeChanged) {
      this.element.toggleAttribute('active', active)
      this.text?.toggleAttribute('active', active)
      this.renderedActive = active
    }
    if (played !== this.renderedPlayed) {
      this.element.toggleAttribute('played', played)
      this.text?.toggleAttribute('played', played)
      this.renderedPlayed = played
    }

    this.syncHidden()

    // Update word effects after active attributes settle so mask opacity variables and computed text color reflect the active state.
    this.words?.updateState(active, this.lyricTime, this.playing, timeChanged)
    this.interlude?.updateState(active, this.lyricTime, this.playing, timeChanged)

    if (activeChanged) {
      this.onActiveChange(this.index)
    }
  }

  private isStateHidden(hidden: ContentStateHidden): boolean {
    return hidden.main && (!this.annotations.has('roman') || hidden.roman) && (!this.annotations.has('translate') || hidden.translate)
  }

  private syncHidden() {
    if (this.interlude) {
      return
    }

    const hidden = !this.renderedActive && (this.renderedPlayed && !this.browsing ? this.playedHidden : this.normalHidden)
    if (hidden === this.hidden) {
      return
    }

    this.hidden = hidden
    this.element.inert = hidden
  }

  private handleClick = (event: MouseEvent) => {
    if (event.defaultPrevented || this.hidden) {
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
    if (this.hidden) {
      return
    }

    this.interactions.contextMenu(this.line, this.index, event)
  }

  private updateText({ unit, effects }: ContentDisplay, lyricTime?: number, playing?: boolean): ContentChanges {
    if (!this.text) {
      return { layout: false, timeCues: false }
    }

    if (unit === 'word' && hasEnrichedLineWords(this.line)) {
      if (isSameWordEffects(this.words?.effects, effects)) {
        return { layout: false, timeCues: false }
      }

      if (this.words && !needsWordRebuild(this.words.effects, effects)) {
        return this.words.updateEmphasis(effects, this.renderedActive === true, lyricTime ?? this.lyricTime, playing ?? this.playing)
      }

      this.words?.dispose()
      this.text.className = buildClassName('syllable')
      this.words = new TimedWords(this.text, this.line.content!.words, this.line.time, this.background, effects)
    } else {
      if (this.words === null) {
        return { layout: false, timeCues: false }
      }

      this.words?.dispose()
      this.words = null
      this.text.className = buildClassName('plain')
      this.text.textContent = getEnrichedLineContentText(this.line.content)
    }

    return { layout: true, timeCues: true }
  }

  /**
   * Updates annotation rows independently of timed words and reports layout and timeline changes separately.
   */
  updateConfig(display: ContentDisplay, lyricTime?: number, playing?: boolean): ContentChanges {
    if (this.interlude) {
      return this.interlude.updateConfig(display.interlude, display.reducedMotion)
    }

    const textChanges = this.updateText(display, lyricTime, playing)
    let layout = textChanges.layout
    const timeCues = textChanges.timeCues
    const readWords = textChanges.readWords
    if (!this.text) {
      return { layout, timeCues, readWords }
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

    this.normalHidden = this.isStateHidden(display.hidden.normal)
    this.playedHidden = this.isStateHidden(display.hidden.played)
    this.syncHidden()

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

    return { layout, timeCues, readWords }
  }

  /**
   * Timeline entries for the source's state and any timed word or interlude effects.
   */
  get timeCues(): TimeCue[] {
    return [...this.cues, ...(this.words?.cues ?? []), ...(this.interlude?.timeCues ?? [])]
  }

  /**
   * Timeline entries driving interlude dot animation frames, if this source is an interlude.
   */
  get interludeTimeCues(): TimeCue[] {
    return this.interlude?.timeCues ?? []
  }

  /**
   * Timeline entries driving frame-stepped emphasis animations (such as spring drivers).
   */
  get emphasisTimeCues(): TimeCue[] {
    return this.words?.emphasisCues ?? []
  }

  /**
   * Whether this source renders an instrumental interlude dot indicator.
   */
  get isInterlude(): boolean {
    return this.interlude !== undefined
  }

  /**
   * Whether an interlude row currently reserves its natural vertical footprint.
   */
  get interludeExpanded(): boolean {
    return this.interlude?.isExpanded ?? true
  }

  /**
   * Whether an interlude row's exit animation has completely faded all dots to zero opacity.
   */
  get isInterludeOutroFaded(): boolean {
    return this.interlude?.isOutroFaded ?? false
  }

  /**
   * Updates the collapsed state of an interlude source without mutating natural measurements.
   */
  updateInterlude(expanded: boolean): boolean {
    return this.interlude?.updateCollapse(expanded) ?? false
  }

  /**
   * Includes both display holds and the source's independent timing.
   */
  get isActive(): boolean {
    return this.renderedActive === true
  }

  /**
   * Synchronizes manual browsing state so played sources mirror the normal style's visibility.
   */
  updateBrowsing(browsing: boolean) {
    if (browsing === this.browsing) {
      return
    }

    this.browsing = browsing
    this.syncHidden()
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

  readWords() {
    this.words?.read()
  }

  applyWords() {
    this.words?.apply()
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
    if (!this.interlude) {
      this.element.removeEventListener('click', this.handleClick)
      this.element.removeEventListener('contextmenu', this.handleContextMenu)
    }
    this.words?.dispose()
    this.words = null
    this.interlude?.dispose()
    for (const annotation of this.annotations.values()) {
      annotation.dispose()
    }
    this.annotations.clear()
    this.cues.length = 0
    this.element.remove()
  }
}
