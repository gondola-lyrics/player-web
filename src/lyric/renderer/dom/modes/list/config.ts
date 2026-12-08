import type { DeepRequired } from '@root/utils'
import type { ContentConfig, ContentConfigRequired } from '@root/lyric/renderer/dom/components/line/config'

/**
 * Positions each main line and its attached backgrounds as one vocal group.
 */
export interface ListDuetConfig {
  /**
   * Uses main-line alignment declarations and optional singer inference; disabling it aligns every group left.
   * Background alignment declarations never override their main line.
   *
   * @default true
   */
  enabled?: boolean
  /**
   * Infers missing main-line alignment when the lyric declares multiple distinct agents.
   * Lead singers alternate sides on identity changes, while GROUP agents stay left without advancing alternation.
   * A first singer whose source type is `other` starts on the right.
   *
   * @default true
   */
  inferFromAgents?: boolean
  /**
   * Opposite-side padding as a percentage of the list width when any group is right-aligned.
   * Values are clamped to 0–50; non-finite values fall back to the default, and explicit center alignment keeps the full width.
   *
   * @default 15
   */
  inset?: number
}

/**
 * Blurs rows by their distance from the nearest highlighted main or background source.
 * Manual browsing, disabled following, and lyrics without a focus remain clear.
 */
export interface ListBlurConfig {
  /**
   * Enables distance-based row blur.
   *
   * @default true
   */
  enabled?: boolean
  /**
   * Maximum blur radius in CSS pixels, clamped to zero or greater.
   *
   * @default 4.5
   */
  max?: number
  /**
   * Gaussian distance scale in rows; larger values keep more neighboring rows clear.
   * Non-positive or non-finite values fall back to the default.
   *
   * @default 2.2
   */
  spread?: number
  /**
   * Filter transitions independent of scroll timing and disabled for reduced motion.
   */
  animation?: {
    /**
     * Transition duration in milliseconds, with values at or below zero applying changes immediately.
     * Lyric replacement and clock repositioning always apply immediately.
     *
     * @default 250
     */
    duration?: number
    /**
     * CSS timing function passed directly to the browser.
     *
     * @default 'ease'
     */
    easing?: string
  }
}

/**
 * Scroll transitions for automatic following and manual browsing.
 */
export interface ListScrollAnimationConfig {
  /**
   * Enables scroll transitions unless reduced motion is requested.
   *
   * @default true
   */
  enabled?: boolean
  /**
   * `'uniform'` starts all row transitions together.
   *
   * @default 'uniform'
   */
  mode?: 'uniform'
  /**
   * Automatic scroll duration in milliseconds, with values at or below zero disabling transitions.
   * Manual browsing uses 200 ms while transitions are enabled.
   *
   * @default 500
   */
  duration?: number
  /**
   * CSS timing function passed directly to the browser.
   *
   * @default 'ease'
   */
  easing?: string
  /**
   * Timing for rows that move together.
   */
  uniform?: {
    /**
     * Delay in milliseconds before automatic scrolling starts.
     *
     * @default 0
     */
    delay?: number
  }
}

/**
 * Content overrides, row layout, and scrolling for list display.
 */
export interface ListModeConfig {
  /**
   * Each omitted field inherits from `common.content`.
   */
  content?: ContentConfig
  /**
   * Row spacing and duet positioning.
   */
  layout?: {
    /**
     * Space between lyric rows in CSS pixels, clamped to zero or greater.
     *
     * @default 24
     */
    gap?: number
    /**
     * Main-line positioning shared by all attached background vocals and annotations.
     */
    duet?: ListDuetConfig
  }
  /**
   * Row effects driven by the list's focus and browsing state.
   */
  effect?: {
    /**
     * Keeps focused rows sharp while progressively blurring their neighbors.
     */
    blur?: ListBlurConfig
  }
  /**
   * Automatic following, manual browsing, and scroll transitions.
   */
  scroll?: {
    /**
     * Follows the first active row when line or word timing is available.
     *
     * @default true
     */
    follow?: boolean
    /**
     * Target position for the center of the main text or interlude, clamped to 0–100% of viewport height.
     *
     * @default 50
     */
    anchor?: number
    /**
     * Automatic return to the playback anchor after manual browsing.
     */
    resume?: {
      /**
       * Resumes automatic following after manual browsing while `follow` is enabled.
       *
       * @default true
       */
      enabled?: boolean
      /**
       * Delay in milliseconds after manual input ends, clamped to zero or greater.
       *
       * @default 3000
       */
      delay?: number
    }
    /**
     * Scroll transitions for automatic following and manual browsing.
     */
    animation?: ListScrollAnimationConfig
  }
}

export type ListModeConfigRequired = DeepRequired<ListModeConfig>

export const DEFAULT: ListModeConfigRequired = Object.freeze({
  // Keep overrides empty so per-field resolution can inherit shared settings.
  content: Object.freeze({}) as ContentConfigRequired,
  layout: Object.freeze({ gap: 24, duet: Object.freeze({ enabled: true, inferFromAgents: true, inset: 15 }) }),
  effect: Object.freeze({
    blur: Object.freeze({
      enabled: true,
      max: 4.5,
      spread: 2.2,
      animation: Object.freeze({ duration: 250, easing: 'ease' }),
    }),
  }),
  scroll: Object.freeze({
    follow: true,
    anchor: 50,
    resume: Object.freeze({ enabled: true, delay: 3000 }),
    animation: Object.freeze({
      enabled: true,
      mode: 'uniform',
      duration: 500,
      easing: 'ease',
      uniform: Object.freeze({ delay: 0 }),
    }),
  }),
})
