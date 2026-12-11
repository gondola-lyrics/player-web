import type { ConfigManager, DeepRequired, NestedKeys } from '@root/utils'
import type { ContentConfig } from '@root/lyric/renderer/components/line/config'
import type { RendererInteractionConfig } from '@root/lyric/renderer/components/line/interaction/config'

import { DEFAULT as CONTENT_DEFAULT } from '@root/lyric/renderer/components/line/config'
import { DEFAULT as INTERACTION_DEFAULT } from '@root/lyric/renderer/components/line/interaction/config'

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

export type ListScrollDriverMode = 'transition' | 'spring'
export type ListScrollScheduleMode = 'uniform' | 'ripple' | 'cascade'

/**
 * CSS motion shared by all rows, independently of their start times.
 */
export interface ListScrollTransitionConfig {
  /**
   * Duration in milliseconds; non-finite values use the default and non-positive values disable scroll animation.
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
}

/**
 * Analytic spring motion shared by all rows, independently of their start times.
 */
export interface ListScrollSpringConfig {
  /**
   * Natural response period in milliseconds; non-finite values use the default and values clamp to at least 10 ms.
   * Manual browsing uses a tighter response while spring motion is enabled.
   *
   * @default 550
   */
  response?: number

  /**
   * Damping ratio controlling overshoot: below 1 overshoots, 1 is critically damped, and above 1 is overdamped.
   * Non-finite values use the default and values clamp to at least 0.1 so motion always converges.
   *
   * @default 0.85
   */
  dampingRatio?: number
}

/**
 * Controls how each row moves toward its target position.
 */
export interface ListScrollDriverConfig {
  /**
   * Invalid runtime values fall back to `'transition'`.
   *
   * @default 'transition'
   */
  mode?: ListScrollDriverMode

  /**
   * Used when `mode` is `'transition'`; omitted fields use their defaults.
   */
  transition?: ListScrollTransitionConfig

  /**
   * Used when `mode` is `'spring'`; omitted fields use their defaults.
   */
  spring?: ListScrollSpringConfig
}

/**
 * Shared start time for automatically following rows.
 */
export interface ListScrollUniformScheduleConfig {
  /**
   * Base wait in milliseconds before any staggering; negative values clamp to zero and non-finite values use the default.
   *
   * @default 0
   */
  delay?: number
}

/**
 * Caps staggering so distant rows do not accumulate unbounded delays.
 */
export interface ListScrollStaggerScheduleConfig extends ListScrollUniformScheduleConfig {
  /**
   * Maximum stagger step count, rounded down and clamped to zero or greater; zero disables staggering.
   * Non-finite values use the mode's default.
   *
   * @default 5 for ripple, 4 for cascade
   */
  range?: number

  /**
   * Additional milliseconds per stagger step; non-positive values disable staggering and non-finite values use the mode's default.
   *
   * @default 40 for ripple, 50 for cascade
   */
  step?: number
}

/**
 * Each mode retains its settings when another schedule is selected.
 */
export interface ListScrollScheduleConfig {
  /**
   * Selects the start order for automatic following; invalid runtime values fall back to `'uniform'`.
   *
   * @default 'uniform'
   */
  mode?: ListScrollScheduleMode

  /**
   * Starts all rows after the same base delay.
   */
  uniform?: ListScrollUniformScheduleConfig

  /**
   * Spreads starts symmetrically from the target anchor by row distance.
   */
  ripple?: ListScrollStaggerScheduleConfig

  /**
   * Starts upper rows first when moving up and lower rows first when moving down.
   */
  cascade?: ListScrollStaggerScheduleConfig
}

/**
 * Moves each main line, its backgrounds, and its annotations as one row.
 */
export interface ListScrollAnimationConfig {
  /**
   * Disabling animation preserves pending background clearance unless reduced motion is requested.
   *
   * @default true
   */
  enabled?: boolean

  /**
   * Motion settings shared by all rows, independent of their start order.
   */
  driver?: ListScrollDriverConfig

  /**
   * Applies only during automatic following; background clearance and scheduled delays use the later start time.
   */
  schedule?: ListScrollScheduleConfig
}

/**
 * Content, interaction, row layout, and scrolling settings for list display.
 */
export interface ListModeConfig {
  /**
   * Text display, appearance, annotations, background vocals, and word effects.
   */
  content?: ContentConfig

  /**
   * Source event switches, text selection, and pointer feedback.
   */
  interaction?: RendererInteractionConfig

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
export type ListModeConfigKeys = NestedKeys<ListModeConfig>
export type ListModeConfigManager = ConfigManager<ListModeConfigRequired, ListModeConfig>

export const DEFAULT: ListModeConfigRequired = Object.freeze({
  content: CONTENT_DEFAULT,
  interaction: INTERACTION_DEFAULT,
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
      driver: Object.freeze({
        mode: 'transition',
        transition: Object.freeze({ duration: 500, easing: 'ease' }),
        spring: Object.freeze({ response: 550, dampingRatio: 0.85 }),
      }),
      schedule: Object.freeze({
        mode: 'uniform',
        uniform: Object.freeze({ delay: 0 }),
        ripple: Object.freeze({ delay: 0, range: 5, step: 40 }),
        cascade: Object.freeze({ delay: 0, range: 4, step: 50 }),
      }),
    }),
  }),
})
