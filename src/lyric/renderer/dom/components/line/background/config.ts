import type { DeepRequired } from '@root/utils'

/**
 * Group visibility and motion for background vocals and their annotations.
 */
export interface BackgroundConfig {
  /**
   * Automatic collapsing and transitions for inactive background groups.
   */
  collapse?: {
    /**
     * Collapses backgrounds outside their group's activation while following timed lyrics.
     * Manual browsing and lyrics without timing always show the full group.
     *
     * @default true
     */
    enabled?: boolean
    /**
     * Transitions between collapsed and expanded states, independent of word effects.
     */
    transition?: {
      /**
       * Enables background transitions unless reduced motion is requested.
       * Disabling transitions preserves automatic collapsing.
       *
       * @default true
       */
      enabled?: boolean
      /**
       * Motion when a group becomes visible.
       */
      enter?: {
        /**
         * Duration in milliseconds, with values at or below zero applying immediately.
         *
         * @default 550
         */
        duration?: number
        /**
         * CSS timing function for the group's position, scale, and opacity.
         *
         * @default 'cubic-bezier(0.16, 1, 0.3, 1)'
         */
        easing?: string
      }
      /**
       * Motion after the main source and every background have released their highlights.
       */
      exit?: {
        /**
         * Duration in milliseconds, with values at or below zero applying immediately.
         *
         * @default 420
         */
        duration?: number
        /**
         * CSS timing function for vertical return and scale, with an earlier fade keeping the main line clear.
         *
         * @default 'cubic-bezier(0.333333, 0, 0.666667, 0.333333)'
         */
        easing?: string
      }
    }
  }
}

export type BackgroundConfigRequired = DeepRequired<BackgroundConfig>

export const DEFAULT: BackgroundConfigRequired = Object.freeze({
  collapse: Object.freeze({
    enabled: true,
    transition: Object.freeze({
      enabled: true,
      enter: Object.freeze({ duration: 550, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }),
      exit: Object.freeze({ duration: 420, easing: 'cubic-bezier(0.333333, 0, 0.666667, 0.333333)' }),
    }),
  }),
})
