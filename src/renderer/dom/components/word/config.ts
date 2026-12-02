import type { DeepRequired } from '@root/utils'

interface WordEffectConfig {
  /**
   * Applies this effect to timed segments in word display mode.
   *
   * @default true
   */
  enabled?: boolean
}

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
   * Raises the word as its timing progresses.
   */
  float?: WordFloatConfig
  /**
   * Accents the characters of words marked for vocal emphasis.
   */
  emphasis?: WordEffectConfig
}

export interface WordEffects {
  readonly mask: boolean
  readonly float: Readonly<Required<WordFloatConfig>>
  readonly emphasis: boolean
}

export const DEFAULT: DeepRequired<WordConfig> = Object.freeze({
  mask: Object.freeze({ enabled: true }),
  float: Object.freeze({ enabled: true, from: 0, to: -2 }),
  emphasis: Object.freeze({ enabled: true }),
})
