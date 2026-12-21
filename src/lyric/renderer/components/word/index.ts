import type { TimeRange } from '@gondola-lyrics/model/common'
import type { EnrichedWord } from '@gondola-lyrics/model/enriched'
import type { TimeCue } from '@root/lyric/renderer/timeline'
import type { EmphasisPadding, EmphasisUnit, MaskWord } from './animation'
import type { WordEffects } from './config'

import { buildClassName, buildRootVariableKey } from '@root/lyric/renderer/style/css'
import { countGraphemes, segmentGraphemes } from '@root/lyric/utils'

import { EmphasisAnimation, FloatAnimation, MaskAnimationHost, computeEmphasisPadding, evaluateEmphasisUnit, groupWordUnits } from './animation'
import { DEFAULT, resolveWordEmphasisConfig } from './config'

const WIPE_PADDING_INLINE = buildRootVariableKey('wipe-padding-inline')
const WIPE_PADDING_BLOCK = buildRootVariableKey('wipe-padding-block')
const DEFAULT_WIPE_INLINE_EM = 0.25

const finiteOr = (value: number, fallback: number): number => {
  return Number.isFinite(value) ? value : fallback
}

interface WordElementOptions {
  readonly document: Document
  readonly source: EnrichedWord
  readonly floatRange: TimeRange | undefined
  readonly block: TimeRange | undefined
  readonly effects: WordEffects
  readonly splitChars: boolean
  readonly replaceFloat: boolean
  readonly emphasisPadding?: EmphasisPadding
}

/**
 * Renders one timed lyric word cell with a stationary mask surface, optional grapheme split, and word-level float animation.
 */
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
  /**
   * Non-whitespace character spans participating in emphasis animation when split.
   */
  readonly chars: readonly HTMLSpanElement[]
  readonly float?: FloatAnimation

  constructor(options: WordElementOptions) {
    const { document, source, floatRange, block, effects, splitChars, replaceFloat, emphasisPadding } = options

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
    if (splitChars) {
      for (const segment of segmentGraphemes(source.text)) {
        const char = document.createElement('span')
        char.className = buildClassName('char')
        char.textContent = segment
        this.word.appendChild(char)
        // Keep whitespace wrapped for layout measurement, but exclude it from emphasis transforms and center offsets.
        if (segment.trim().length > 0) {
          chars.push(char)
        }
      }
    } else {
      this.word.textContent = source.text
    }
    this.chars = chars

    this.wipe.appendChild(this.word)
    this.element.appendChild(this.wipe)

    const floatFrom = finiteOr(effects.float.from, DEFAULT.float.from)
    const floatTo = finiteOr(effects.float.to, DEFAULT.float.to)
    const floatPadding = floatRange && effects.float.enabled ? Math.max(Math.abs(floatFrom), Math.abs(floatTo)) : 0

    if (floatRange && effects.float.enabled && !replaceFloat) {
      this.float = new FloatAnimation(this.word, floatRange, block, effects.float)
    }

    if (emphasisPadding) {
      if (emphasisPadding.inlineEm > DEFAULT_WIPE_INLINE_EM) {
        this.wipe.style.setProperty(WIPE_PADDING_INLINE, `${emphasisPadding.inlineEm}em`)
      }
      if (floatPadding > 0 && emphasisPadding.blockEm > 0) {
        this.wipe.style.setProperty(WIPE_PADDING_BLOCK, `max(${floatPadding}px, ${emphasisPadding.blockEm}em)`)
      } else if (emphasisPadding.blockEm > 0) {
        this.wipe.style.setProperty(WIPE_PADDING_BLOCK, `${emphasisPadding.blockEm}em`)
      } else if (floatPadding > 0) {
        this.wipe.style.setProperty(WIPE_PADDING_BLOCK, `${floatPadding}px`)
      }
    } else if (floatPadding > 0) {
      this.wipe.style.setProperty(WIPE_PADDING_BLOCK, `${floatPadding}px`)
    }
  }

  /**
   * Cancels the word-level float animation and clears its resting inline offset.
   */
  dispose() {
    this.float?.dispose()
  }
}

/**
 * Manages timed word elements, grouped vocal emphasis animations, and per-syllable highlight masks for one lyric text container.
 */
export class TimedWords {
  /**
   * Combined timeline cues for highlight masks and frame-stepped emphasis animations.
   */
  readonly cues: TimeCue[] = []
  /**
   * Subset of cues belonging to frame-stepped emphasis drivers so active lines can wake them on state changes.
   */
  readonly emphasisCues: TimeCue[] = []
  private readonly words: WordElement[] = []
  private readonly emphases: EmphasisAnimation[] = []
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
    const emphasisConfig = resolveWordEmphasisConfig(effects.emphasis)
    const floatFrom = finiteOr(effects.float.from, DEFAULT.float.from)
    const floatTo = finiteOr(effects.float.to, DEFAULT.float.to)

    const units = groupWordUnits(words, emphasisConfig.trigger.mergeAdjacent)
    const unitByStart = new Map<number, EmphasisUnit>()
    for (const unit of units) {
      unitByStart.set(unit.wordIndices[0]!, unit)
    }

    let index = 0
    while (index < words.length) {
      const unit = unitByStart.get(index)
      if (!unit) {
        fragment.append(words[index]!.text)
        index++
        continue
      }

      const variant = effects.reducedMotion ? 'none' : evaluateEmphasisUnit(unit, emphasisConfig, effects.hasModelEmphasis)
      const hasActiveChannel =
        variant === 'wave'
          ? emphasisConfig.effects.lift.enabled
          : variant === 'full' &&
            (emphasisConfig.effects.scale.enabled ||
              emphasisConfig.effects.spread.enabled ||
              emphasisConfig.effects.glow.enabled ||
              emphasisConfig.effects.lift.enabled)
      const animatedCharCount = hasActiveChannel && unit.range ? countGraphemes(unit.text.trim()) : 0
      const activeVariant = variant !== 'none' && hasActiveChannel && unit.range !== undefined && animatedCharCount > 0 ? variant : null
      const emphasize = activeVariant !== null
      const replaceFloat = emphasize && emphasisConfig.effects.lift.enabled && emphasisConfig.effects.lift.mode === 'replace'
      const emphasisPadding = activeVariant ? computeEmphasisPadding(emphasisConfig, animatedCharCount, background, activeVariant) : undefined

      let groupContainer: HTMLSpanElement | null = null
      if (unit.words.length > 1) {
        groupContainer = document.createElement('span')
        groupContainer.className = buildClassName('word-group')
      }

      const groupWords: HTMLSpanElement[] = []
      const groupChars: HTMLSpanElement[] = []
      for (const source of unit.words) {
        // Grouped syllables share the merged word timing for float so halves of one word lift together.
        const floatRange = unit.words.length > 1 ? (unit.range ?? source.time) : source.time
        const element = new WordElement({
          document,
          source,
          floatRange,
          block: range,
          effects,
          splitChars: emphasize,
          replaceFloat,
          emphasisPadding,
        })
        this.words.push(element)
        if (effects.mask && source.time) {
          masked.push({ wipe: element.wipe, word: element.word, range: source.time })
        }

        groupWords.push(element.word)
        groupChars.push(...element.chars)
        ;(groupContainer ?? fragment).appendChild(element.element)
      }

      if (groupContainer) {
        fragment.appendChild(groupContainer)
      }

      if (activeVariant && unit.range && groupChars.length > 0) {
        const baseline = replaceFloat && effects.float.enabled ? { from: floatFrom, to: floatTo } : { from: 0, to: 0 }
        const emphasis = new EmphasisAnimation(
          groupWords,
          groupChars,
          unit.range,
          range,
          background,
          unit.isLastWord,
          emphasisConfig,
          activeVariant,
          baseline,
        )
        this.emphases.push(emphasis)
        if (emphasis.cues.length > 0) {
          this.emphasisCues.push(...emphasis.cues)
          this.cues.push(...emphasis.cues)
        }
      }

      index = unit.wordIndices[unit.wordIndices.length - 1]! + 1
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
    }
    for (const emphasis of this.emphases) {
      emphasis.updateState(active, lyricTime, playing, timeChanged)
    }
  }

  /**
   * Reads highlight and spring emphasis layout metrics without mutating styles.
   */
  read() {
    this.mask?.read()
    for (const emphasis of this.emphases) {
      emphasis.read()
    }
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
   * Cancels native and spring animations before the caller replaces the text nodes.
   */
  dispose() {
    for (const word of this.words) {
      word.dispose()
    }
    for (const emphasis of this.emphases) {
      emphasis.dispose()
    }
  }
}
