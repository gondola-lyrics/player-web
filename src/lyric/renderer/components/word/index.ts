import type { TimeRange } from '@gondola-lyrics/model/common'
import type { EnrichedWord } from '@gondola-lyrics/model/enriched'
import type { TimeCue } from '@root/lyric/renderer/timeline'
import type { MaskWord } from './animation'
import type { WordEffects } from './config'

import { EnrichedWordType } from '@gondola-lyrics/model/enriched'

import { buildClassName, buildRootVariableKey } from '@root/lyric/renderer/style/css'
import { segmentGraphemes } from '@root/lyric/utils'

import { EmphasisAnimation, FloatAnimation, MaskAnimationHost, computeEmphasisPadding } from './animation'
import { DEFAULT, resolveWordEmphasisConfig } from './config'

const WIPE_PADDING_INLINE = buildRootVariableKey('wipe-padding-inline')
const WIPE_PADDING_BLOCK = buildRootVariableKey('wipe-padding-block')
const DEFAULT_WIPE_INLINE_EM = 0.25

const finiteOr = (value: number, fallback: number): number => {
  return Number.isFinite(value) ? value : fallback
}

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

  constructor(
    document: Document,
    source: EnrichedWord,
    block: TimeRange | undefined,
    background: boolean,
    isLastWord: boolean,
    effects: WordEffects,
  ) {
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

    const emphasisConfig = resolveWordEmphasisConfig(effects.emphasis)
    const emphasize = !effects.reducedMotion && emphasisConfig.enabled && Boolean(source.time && source.emphasis?.value)
    const chars: HTMLSpanElement[] = []
    if (emphasize) {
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

    const hasEmphasis = Boolean(source.time && chars.length > 0)
    const replaceFloat = hasEmphasis && emphasisConfig.effects.lift.enabled && emphasisConfig.effects.lift.mode === 'replace'
    const floatFrom = finiteOr(effects.float.from, DEFAULT.float.from)
    const floatTo = finiteOr(effects.float.to, DEFAULT.float.to)
    const floatPadding = source.time && effects.float.enabled ? Math.max(Math.abs(floatFrom), Math.abs(floatTo)) : 0

    if (source.time && effects.float.enabled && !replaceFloat) {
      this.float = new FloatAnimation(this.word, source.time, block, effects.float)
    }

    if (source.time && hasEmphasis) {
      const baseline = replaceFloat && effects.float.enabled ? { from: floatFrom, to: floatTo } : { from: 0, to: 0 }
      this.emphasis = new EmphasisAnimation(this.word, chars, source.time, block, background, isLastWord, emphasisConfig, baseline)

      const padding = computeEmphasisPadding(emphasisConfig, chars.length, background)
      if (padding.inlineEm > DEFAULT_WIPE_INLINE_EM) {
        this.wipe.style.setProperty(WIPE_PADDING_INLINE, `${padding.inlineEm}em`)
      }
      if (floatPadding > 0 && padding.blockEm > 0) {
        this.wipe.style.setProperty(WIPE_PADDING_BLOCK, `max(${floatPadding}px, ${padding.blockEm}em)`)
      } else if (padding.blockEm > 0) {
        this.wipe.style.setProperty(WIPE_PADDING_BLOCK, `${padding.blockEm}em`)
      } else if (floatPadding > 0) {
        this.wipe.style.setProperty(WIPE_PADDING_BLOCK, `${floatPadding}px`)
      }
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

    let lastNormalIndex = -1
    for (let index = words.length - 1; index >= 0; index--) {
      if (words[index]!.type === EnrichedWordType.NORMAL) {
        lastNormalIndex = index
        break
      }
    }

    for (const [index, word] of words.entries()) {
      if (word.type !== EnrichedWordType.NORMAL) {
        fragment.append(word.text)
        continue
      }

      const element = new WordElement(document, word, range, background, index === lastNormalIndex, effects)
      this.words.push(element)
      if (effects.mask && word.time) {
        masked.push({ wipe: element.wipe, word: element.word, range: word.time })
      }

      fragment.appendChild(element.element)
    }

    text.replaceChildren(fragment)
    if (masked.length > 0) {
      this.mask = new MaskAnimationHost(masked, range)
      this.cues.push(...this.mask.cues)
    }
  }

  /**
   * Synchronizes word lift, vocal emphasis, and highlight masks with the source's activation and playback state.
   */
  updateState(active: boolean, lyricTime: number, playing: boolean, timeChanged = false) {
    this.mask?.updateState(active, lyricTime)
    for (const word of this.words) {
      word.float?.updateState(active, lyricTime, playing, timeChanged)
      word.emphasis?.updateState(active, lyricTime, playing, timeChanged)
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
