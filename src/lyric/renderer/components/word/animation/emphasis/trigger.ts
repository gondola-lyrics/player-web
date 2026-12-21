import type { TimeRange } from '@gondola-lyrics/model/common'
import type { EnrichedLine, EnrichedWord } from '@gondola-lyrics/model/enriched'
import type { WordEmphasisConfigRequired } from '@root/lyric/renderer/components/word/config'

import { EnrichedLineType, EnrichedWordType } from '@gondola-lyrics/model/enriched'

import { countGraphemes, hasIdeographic } from '@root/lyric/utils'

const LEADING_SPACE_RE = /^\s/
const TRAILING_SPACE_RE = /\s$/
const PUNCTUATION_ONLY_RE = /^[\p{P}\p{S}]+$/u

/**
 * Resolved emphasis animation variant for a word unit.
 */
export type EmphasisVariant = 'none' | 'full' | 'wave'

/**
 * Active emphasis variant excluding `'none'`.
 */
export type ActiveEmphasisVariant = Exclude<EmphasisVariant, 'none'>

/**
 * Single word or grouped syllable unit evaluated together for vocal emphasis.
 */
export interface EmphasisUnit {
  /**
   * Indices into the line's `words` array belonging to this unit (all `EnrichedWordType.NORMAL`).
   */
  readonly wordIndices: readonly number[]
  /**
   * Source words belonging to this unit.
   */
  readonly words: readonly EnrichedWord[]
  /**
   * Concatenated text across all words in the unit.
   */
  readonly text: string
  /**
   * Combined `[minStart, maxEnd]` range when every word has a complete valid time range.
   */
  readonly range: TimeRange | undefined
  /**
   * True when this unit contains the last normal word in the line.
   */
  readonly isLastWord: boolean
}

const hasCompleteRange = (range: TimeRange | undefined): range is { start: number; end: number } => {
  return range !== undefined && range.end !== undefined && Number.isFinite(range.start) && Number.isFinite(range.end) && range.end >= range.start
}

const hasWordsEmphasis = (words: readonly EnrichedWord[] | undefined): boolean => {
  if (!words) {
    return false
  }

  for (const word of words) {
    if (word.type === EnrichedWordType.NORMAL && word.emphasis !== undefined) {
      return true
    }
  }

  return false
}

const combineWordRanges = (words: readonly EnrichedWord[]): TimeRange | undefined => {
  if (words.length === 0) {
    return undefined
  }

  let start = Infinity
  let end = -Infinity
  for (const word of words) {
    if (!hasCompleteRange(word.time)) {
      return undefined
    }

    if (word.time.start < start) {
      start = word.time.start
    }
    if (word.time.end > end) {
      end = word.time.end
    }
  }

  return { start, end }
}

const hasExplicitConflict = (group: readonly EnrichedWord[], next: EnrichedWord): boolean => {
  if (next.emphasis?.derived !== false) {
    return false
  }

  for (const word of group) {
    if (word.emphasis?.derived === false && word.emphasis.value !== next.emphasis.value) {
      return true
    }
  }

  return false
}

/**
 * Checks whether any normal word in the lyric lines or background vocals carries an `emphasis` annotation.
 */
export const hasModelEmphasis = (lines: readonly EnrichedLine[]): boolean => {
  for (const line of lines) {
    if (line.type !== EnrichedLineType.NORMAL) {
      continue
    }

    if (hasWordsEmphasis(line.content?.words)) {
      return true
    }

    for (const background of line.backgrounds) {
      if (hasWordsEmphasis(background.content?.words)) {
        return true
      }
    }
  }

  return false
}

/**
 * Groups timed normal words into emphasis units while preserving per-syllable mask timing.
 *
 * When `mergeAdjacent` is enabled, contiguous non-CJK syllables without intervening whitespace merge into one unit.
 */
export const groupWordUnits = (words: readonly EnrichedWord[], mergeAdjacent: boolean): EmphasisUnit[] => {
  let lastNormalIndex = -1
  for (let index = words.length - 1; index >= 0; index--) {
    if (words[index]!.type === EnrichedWordType.NORMAL) {
      lastNormalIndex = index
      break
    }
  }

  const units: EmphasisUnit[] = []
  let currentWords: EnrichedWord[] = []
  let currentIndices: number[] = []

  const flush = () => {
    if (currentWords.length === 0) {
      return
    }

    units.push({
      wordIndices: currentIndices,
      words: currentWords,
      text: currentWords.map((word) => word.text).join(''),
      range: combineWordRanges(currentWords),
      isLastWord: currentIndices.includes(lastNormalIndex),
    })
    currentWords = []
    currentIndices = []
  }

  for (const [index, word] of words.entries()) {
    if (word.type !== EnrichedWordType.NORMAL) {
      flush()
      continue
    }

    if (!mergeAdjacent) {
      currentWords = [word]
      currentIndices = [index]
      flush()
      continue
    }

    // Keep whitespace-only, untimed, or CJK words as standalone units so syllables never glue across CJK phrases.
    const standalone = word.text.trim().length === 0 || !hasCompleteRange(word.time) || hasIdeographic(word.text)
    if (standalone) {
      flush()
      currentWords = [word]
      currentIndices = [index]
      flush()
      continue
    }

    if (LEADING_SPACE_RE.test(word.text) || (currentWords.length > 0 && hasExplicitConflict(currentWords, word))) {
      flush()
    }

    currentWords.push(word)
    currentIndices.push(index)

    if (TRAILING_SPACE_RE.test(word.text)) {
      flush()
    }
  }

  flush()
  return units
}

/**
 * Evaluates whether a word unit qualifies for vocal emphasis and selects the `'full'` or `'wave'` variant.
 */
export const evaluateEmphasisUnit = (
  unit: EmphasisUnit,
  config: Readonly<WordEmphasisConfigRequired>,
  modelHasEmphasis: boolean,
): EmphasisVariant => {
  if (!config.enabled || !hasCompleteRange(unit.range)) {
    return 'none'
  }

  const trimmed = unit.text.trim()
  if (trimmed.length === 0) {
    return 'none'
  }

  let explicitTrue = false
  let explicitFalse = false
  for (const word of unit.words) {
    if (word.emphasis?.derived === false) {
      if (word.emphasis.value) {
        explicitTrue = true
      } else {
        explicitFalse = true
      }
    }
  }

  // Explicit source exclusions (`derived === false, value === false`) always suppress emphasis.
  if (explicitFalse && !explicitTrue) {
    return 'none'
  }

  const ideographic = hasIdeographic(trimmed)
  if (ideographic && config.trigger.cjk === 'none') {
    return 'none'
  }

  const useModel = config.trigger.source === 'model' || (config.trigger.source === 'auto' && modelHasEmphasis)

  let qualified = false
  if (explicitTrue) {
    qualified = true
  } else if (useModel) {
    qualified = unit.words.some((word) => word.emphasis?.value === true)
  } else {
    const duration = unit.range.end - unit.range.start
    const charCount = countGraphemes(trimmed)
    if (ideographic) {
      // Multi-character CJK phrases always qualify for wave lift; sustained single characters also qualify above minDuration.
      qualified = config.trigger.cjk === 'wave' ? charCount > 1 || duration >= config.trigger.minDuration : duration >= config.trigger.minDuration
    } else {
      qualified =
        duration >= config.trigger.minDuration &&
        charCount >= config.trigger.minChars &&
        charCount <= config.trigger.maxChars &&
        !PUNCTUATION_ONLY_RE.test(trimmed)
    }
  }

  if (!qualified) {
    return 'none'
  }

  return ideographic && config.trigger.cjk === 'wave' ? 'wave' : 'full'
}
