import type { DeepRequired } from '@root/utils'
import type { ContentConfig } from '@root/renderer/dom/components/line/config'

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
   * CSS timing function, falling back to `'ease'` if unsupported.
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
   * Row spacing and horizontal text alignment.
   */
  layout?: {
    /**
     * Space between lyric rows in CSS pixels, clamped to zero or greater.
     *
     * @default 24
     */
    gap?: number
    /**
     * Horizontal alignment of lyric text within each row.
     *
     * @default 'left'
     */
    align?: 'left' | 'center' | 'right'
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

export type ListModeConfigRequired = DeepRequired<Omit<ListModeConfig, 'content'>> & {
  /**
   * Content overrides whose omitted fields inherit from `common.content`.
   */
  content: ContentConfig
}

export const DEFAULT: ListModeConfigRequired = Object.freeze({
  content: Object.freeze({}),
  layout: Object.freeze({ gap: 24, align: 'left' }),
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
