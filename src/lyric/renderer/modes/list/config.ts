import type { ConfigManager, DeepRequired, NestedKeys } from '@root/utils'
import type { ContentConfig } from '@root/lyric/renderer/components/line/config'
import type { RendererInteractionConfig } from '@root/lyric/renderer/components/line/interaction/config'
import type { ListScrollConfig } from './scroll/config'

import { DEFAULT as CONTENT_DEFAULT } from '@root/lyric/renderer/components/line/config'
import { DEFAULT as INTERACTION_DEFAULT } from '@root/lyric/renderer/components/line/interaction/config'

import { DEFAULT as SCROLL_DEFAULT } from './scroll/config'

export type {
  ListScrollAnimationConfig,
  ListScrollCascadeOrigin,
  ListScrollCascadeScheduleConfig,
  ListScrollConfig,
  ListScrollDriverConfig,
  ListScrollDriverMode,
  ListScrollLeadConfig,
  ListScrollLeadGateMode,
  ListScrollLeadMode,
  ListScrollResumeConfig,
  ListScrollScheduleConfig,
  ListScrollScheduleMode,
  ListScrollSpringAdaptiveConfig,
  ListScrollSpringCompressConfig,
  ListScrollSpringConfig,
  ListScrollSpringRetargetMode,
  ListScrollStaggerScheduleConfig,
  ListScrollTransitionConfig,
  ListScrollUniformScheduleConfig,
} from './scroll/config'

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
  scroll?: ListScrollConfig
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
  scroll: SCROLL_DEFAULT,
})
