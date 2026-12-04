import type { DeepRequired } from '@root/utils'

interface WordEffectConfig {
  /**
   * Applies this effect to timed segments in word display mode.
   *
   * @default true
   */
  enabled?: boolean
}

/**
 * Lifts over the word's duration, with a minimum of 1000 ms.
 * Returns to `from` over 1000 ms when the source line becomes inactive.
 */
export interface WordFloatConfig extends WordEffectConfig {
  /**
   * Vertical offset before the word starts and after it settles, in CSS pixels.
   * Negative values move the text upward.
   *
   * @default 0
   */
  from?: number
  /**
   * Vertical offset at full lift, in CSS pixels.
   * Negative values move the text upward.
   *
   * @default -2
   */
  to?: number
}

/**
 * Effects for timed source segments in word display mode.
 */
export interface WordConfig {
  /**
   * Sweeps the highlight across each timed source segment.
   */
  mask?: WordEffectConfig
  /**
   * Moves each word between the configured offsets and returns it when its source line becomes inactive.
   */
  float?: WordFloatConfig
  /**
   * Accents the characters of words marked for vocal emphasis.
   */
  emphasis?: WordEffectConfig
}

export type WordConfigRequired = DeepRequired<WordConfig>

export interface WordEffects {
  readonly mask: boolean
  readonly float: Readonly<WordConfigRequired['float']>
  readonly emphasis: boolean
}

export const DEFAULT: WordConfigRequired = Object.freeze({
  mask: Object.freeze({ enabled: true }),
  float: Object.freeze({ enabled: true, from: 0, to: -2 }),
  emphasis: Object.freeze({ enabled: true }),
})
