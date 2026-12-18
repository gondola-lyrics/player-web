import type { TimeRange } from '@gondola-lyrics/model/common'
import type { EnrichedWord } from '@gondola-lyrics/model/enriched'
import type { TimeCue } from '@root/lyric/renderer/timeline'
import type { MaskWord } from './animation'
import type { WordEffects } from './config'

import { EnrichedWordType } from '@gondola-lyrics/model/enriched'

import { buildClassName, buildRootVariableKey } from '@root/lyric/renderer/style/css'
import { segmentGraphemes } from '@root/lyric/utils'

import { MaskAnimationHost, FloatAnimation, EmphasisAnimation } from './animation'

const WIPE_PADDING_INLINE = buildRootVariableKey('wipe-padding-inline')
const WIPE_PADDING_BLOCK = buildRootVariableKey('wipe-padding-block')
const EMPHASIS_PADDING_INLINE = '0.55em'
const EMPHASIS_PADDING_BLOCK = '0.45em'

export class WordElement {
  readonly element: HTMLSpanElement
  /**
   * Stationary mask surface surrounding the moving text.
   */
  readonly wipe: HTMLSpanElement
  /**
   * Text layer containing the full segment or individual graphemes for emphasis.
   */
  readonly word: HTMLSpanElement
  readonly float?: FloatAnimation
  readonly emphasis?: EmphasisAnimation

  constructor(document: Document, source: EnrichedWord, block: TimeRange | undefined, background: boolean, effects: WordEffects) {
    this.element = document.createElement('span')
    this.element.className = buildClassName('cell')

    if (source.language) {
      this.element.lang = source.language
    }

    this.wipe = document.createElement('span')
    this.wipe.className = buildClassName('wipe')
    // Host reset styles must not subtract mask padding from the text's available width.
    this.wipe.style.boxSizing = 'content-box'
    this.word = document.createElement('span')
    this.word.className = buildClassName('word')

    const chars: HTMLSpanElement[] = []
    if (effects.emphasis && source.time && source.emphasis?.value) {
      for (const segment of segmentGraphemes(source.text)) {
        const char = document.createElement('span')
        char.className = buildClassName('char')
        char.textContent = segment
        this.word.appendChild(char)
        chars.push(char)
      }
    } else {
      this.word.textContent = source.text
    }

    this.wipe.appendChild(this.word)
    this.element.appendChild(this.wipe)

    let floatPadding = 0
    if (source.time && effects.float.enabled) {
      this.float = new FloatAnimation(this.word, source.time, block, effects.float)
      floatPadding = Math.max(Math.abs(this.float.from), Math.abs(this.float.to))
    }
    if (source.time && chars.length > 0) {
      this.emphasis = new EmphasisAnimation(chars, source.time, block, background)
      // Keep safety padding on the stationary wipe surface in em units so glow and scale adapt to font size.
      this.wipe.style.setProperty(WIPE_PADDING_INLINE, `max(0.25em, ${EMPHASIS_PADDING_INLINE})`)
      this.wipe.style.setProperty(WIPE_PADDING_BLOCK, floatPadding > 0 ? `max(${floatPadding}px, ${EMPHASIS_PADDING_BLOCK})` : EMPHASIS_PADDING_BLOCK)
    } else if (floatPadding > 0) {
      this.wipe.style.setProperty(WIPE_PADDING_BLOCK, `${floatPadding}px`)
    }
  }

  dispose() {
    this.float?.dispose()
    this.emphasis?.dispose()
  }
}

export class TimedWords {
  readonly cues: TimeCue[] = []
  private readonly words: WordElement[] = []
  private readonly mask?: MaskAnimationHost

  constructor(
    text: HTMLElement,
    words: readonly EnrichedWord[],
    range: TimeRange | undefined,
    background: boolean,
    readonly effects: WordEffects,
  ) {
    const document = text.ownerDocument
    const fragment = document.createDocumentFragment()
    const masked: MaskWord[] = []

    for (const word of words) {
      if (word.type !== EnrichedWordType.NORMAL) {
        fragment.append(word.text)
        continue
      }

      const element = new WordElement(document, word, range, background, effects)
      this.words.push(element)
      if (effects.mask && word.time) {
        masked.push({ wipe: element.wipe, word: element.word, range: word.time })
      }

      this.cues.push(...(element.emphasis?.cues ?? []))
      fragment.appendChild(element.element)
    }

    text.replaceChildren(fragment)
    if (masked.length > 0) {
      this.mask = new MaskAnimationHost(masked, range)
      this.cues.push(...this.mask.cues)
    }
  }

  /**
   * Synchronizes word lift and highlight masks with the source's activation and playback state.
   */
  updateState(active: boolean, lyricTime: number, playing: boolean, timeChanged = false) {
    this.mask?.updateState(active, lyricTime)
    for (const word of this.words) {
      word.float?.updateState(active, lyricTime, playing, timeChanged)
    }
  }

  /**
   * Reads highlight geometry without mutating mask styles.
   */
  read() {
    this.mask?.read()
  }

  /**
   * Applies highlight geometry collected by `read()`.
   */
  apply() {
    this.mask?.apply()
  }

  /**
   * Recomputes highlight geometry after the font or available width changes.
   */
  measure() {
    this.mask?.measure()
  }

  /**
   * Cancels native animations before the caller replaces the text nodes.
   */
  dispose() {
    for (const word of this.words) {
      word.dispose()
    }
  }
}
