import type { TimeRange } from '@gondola-lyrics/model/common'
import type { EnrichedWord } from '@gondola-lyrics/model/enriched'
import type { TimeCue } from '@root/lyric/renderer/timeline'
import type { ActiveEmphasisVariant, EmphasisPadding, EmphasisUnit, MaskWord, ResolvedGlowColor } from './animation'
import type { WordEffects } from './config'

import { buildClassName, buildRootVariableKey } from '@root/lyric/renderer/style/css'
import { countGraphemes, segmentGraphemes } from '@root/lyric/utils'

import {
  DEFAULT_WIPE_INLINE_EM,
  EmphasisAnimation,
  FloatAnimation,
  MaskAnimationHost,
  computeEmphasisPadding,
  evaluateEmphasisUnit,
  groupWordUnits,
  resolveGlowColor,
} from './animation'
import { DEFAULT, resolveWordEmphasisConfig } from './config'

const WIPE_PADDING_INLINE = buildRootVariableKey('wipe-padding-inline')
const WIPE_PADDING_BLOCK = buildRootVariableKey('wipe-padding-block')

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

interface EmphasisGroupRecord {
  readonly elements: readonly WordElement[]
  readonly animation: EmphasisAnimation
  readonly charCount: number
  readonly variant: ActiveEmphasisVariant
  padding: EmphasisPadding
}

/**
 * Result of an in-place emphasis configuration update on existing `TimedWords` DOM nodes.
 */
export interface WordEmphasisUpdateResult {
  readonly layout: boolean
  readonly timeCues: boolean
  readonly readWords: boolean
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

  private readonly floatPadding: number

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
    this.floatPadding = floatRange && effects.float.enabled ? Math.max(Math.abs(floatFrom), Math.abs(floatTo)) : 0

    if (floatRange && effects.float.enabled && !replaceFloat) {
      this.float = new FloatAnimation(this.word, floatRange, block, effects.float)
    }

    this.applyPadding(emphasisPadding)
  }

  /**
   * Updates inline and block `.wipe` safety padding variables for the active emphasis and float configuration.
   */
  applyPadding(emphasisPadding?: EmphasisPadding) {
    if (emphasisPadding && emphasisPadding.inlineEm > DEFAULT_WIPE_INLINE_EM) {
      this.wipe.style.setProperty(WIPE_PADDING_INLINE, `${emphasisPadding.inlineEm}em`)
    } else {
      this.wipe.style.removeProperty(WIPE_PADDING_INLINE)
    }

    const blockEm = emphasisPadding?.blockEm ?? 0
    if (this.floatPadding > 0 && blockEm > 0) {
      this.wipe.style.setProperty(WIPE_PADDING_BLOCK, `max(${this.floatPadding}px, ${blockEm}em)`)
    } else if (blockEm > 0) {
      this.wipe.style.setProperty(WIPE_PADDING_BLOCK, `${blockEm}em`)
    } else if (this.floatPadding > 0) {
      this.wipe.style.setProperty(WIPE_PADDING_BLOCK, `${this.floatPadding}px`)
    } else {
      this.wipe.style.removeProperty(WIPE_PADDING_BLOCK)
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
  private readonly emphasisGroups: EmphasisGroupRecord[] = []
  private readonly mask?: MaskAnimationHost
  private currentEffects: WordEffects

  constructor(
    text: HTMLElement,
    words: readonly EnrichedWord[],
    range: TimeRange | undefined,
    private readonly background: boolean,
    effects: WordEffects,
  ) {
    this.currentEffects = effects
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

      // Only wrap emphasized multi-syllable units in a nowrap group so non-emphasized long sequences can wrap naturally.
      let groupContainer: HTMLSpanElement | null = null
      if (emphasize && unit.words.length > 1) {
        groupContainer = document.createElement('span')
        groupContainer.className = buildClassName('word-group')
      }

      const groupElements: WordElement[] = []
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

        groupElements.push(element)
        groupWords.push(element.word)
        groupChars.push(...element.chars)
        ;(groupContainer ?? fragment).appendChild(element.element)
      }

      if (groupContainer) {
        fragment.appendChild(groupContainer)
      }

      if (activeVariant && emphasisPadding && unit.range && groupChars.length > 0) {
        const baseline = replaceFloat && effects.float.enabled ? { from: floatFrom, to: floatTo } : { from: 0, to: 0 }
        const animation = new EmphasisAnimation(
          groupWords,
          groupChars,
          unit.range,
          range,
          background,
          unit.isLastWord,
          emphasisConfig,
          activeVariant,
          baseline,
          effects.activeColor,
        )
        this.emphasisGroups.push({
          elements: groupElements,
          animation,
          charCount: animatedCharCount,
          variant: activeVariant,
          padding: emphasisPadding,
        })
      }

      index = unit.wordIndices[unit.wordIndices.length - 1]! + 1
    }

    text.replaceChildren(fragment)
    if (masked.length > 0) {
      this.mask = new MaskAnimationHost(masked, range)
    }

    this.rebuildCues()
  }

  private rebuildCues() {
    this.emphasisCues.length = 0
    this.cues.length = 0

    for (const group of this.emphasisGroups) {
      if (group.animation.cues.length > 0) {
        this.emphasisCues.push(...group.animation.cues)
      }
    }

    if (this.emphasisCues.length > 0) {
      this.cues.push(...this.emphasisCues)
    }

    if (this.mask) {
      this.cues.push(...this.mask.cues)
    }
  }

  private resolveSharedGlowColor(active: boolean): ResolvedGlowColor | undefined {
    if (!active || this.emphasisGroups.length === 0) {
      return undefined
    }

    const { glow } = this.currentEffects.emphasis.effects
    if (!glow.enabled || glow.radius <= 0 || glow.opacity <= 0) {
      return undefined
    }

    return resolveGlowColor(glow.color, this.currentEffects.activeColor, this.emphasisGroups[0]!.elements[0]?.word)
  }

  /**
   * Current word effects configuration snapshot applied to this instance.
   */
  get effects(): WordEffects {
    return this.currentEffects
  }

  /**
   * Updates emphasis animation parameters and `.wipe` safety padding in place without rebuilding word DOM nodes.
   */
  updateEmphasis(effects: WordEffects, active: boolean, lyricTime: number, playing: boolean): WordEmphasisUpdateResult {
    this.currentEffects = effects
    const emphasisConfig = resolveWordEmphasisConfig(effects.emphasis)
    const sharedGlowColor = this.resolveSharedGlowColor(active)
    let layout = false
    let timeCues = false
    let readWords = false

    for (const group of this.emphasisGroups) {
      const nextPadding = computeEmphasisPadding(emphasisConfig, group.charCount, this.background, group.variant)
      if (nextPadding.inlineEm !== group.padding.inlineEm || nextPadding.blockEm !== group.padding.blockEm) {
        for (const element of group.elements) {
          element.applyPadding(nextPadding)
        }
        group.padding = nextPadding
        layout = true
      }

      if (group.animation.updateConfig(emphasisConfig, effects.activeColor)) {
        timeCues = true
      }
      if (group.animation.needsRead) {
        readWords = true
      }

      // Resample immediately while active so parameter tweaks (including while paused) appear without waiting for a seek.
      if (active) {
        group.animation.updateState(true, lyricTime, playing, true, sharedGlowColor)
      }
    }

    if (timeCues) {
      this.rebuildCues()
    }

    return { layout, timeCues, readWords }
  }

  /**
   * Synchronizes word lift, vocal emphasis, and highlight masks with the source's activation and playback state.
   */
  updateState(active: boolean, lyricTime: number, playing: boolean, timeChanged = false) {
    // Resolve shared glow color once before inline style writes to avoid per-word style recalculations.
    const sharedGlowColor = this.resolveSharedGlowColor(active)
    this.mask?.updateState(active, lyricTime)
    for (const word of this.words) {
      word.float?.updateState(active, lyricTime, playing, timeChanged)
    }
    for (const group of this.emphasisGroups) {
      group.animation.updateState(active, lyricTime, playing, timeChanged, sharedGlowColor)
    }
  }

  /**
   * Reads highlight and spring emphasis layout metrics without mutating styles.
   */
  read() {
    this.mask?.read()
    for (const group of this.emphasisGroups) {
      group.animation.read()
    }
  }

  /**
   * Applies highlight geometry and deferred spring width scaling collected by `read()`.
   */
  apply() {
    this.mask?.apply()
    for (const group of this.emphasisGroups) {
      group.animation.apply()
    }
  }

  /**
   * Recomputes highlight and spring emphasis geometry after the font or available width changes.
   */
  measure() {
    this.read()
    this.apply()
  }

  /**
   * Cancels native and spring animations before the caller replaces the text nodes.
   */
  dispose() {
    for (const word of this.words) {
      word.dispose()
    }
    for (const group of this.emphasisGroups) {
      group.animation.dispose()
    }
  }
}
