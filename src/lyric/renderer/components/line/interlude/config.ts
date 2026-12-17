import type { DeepRequired } from '@root/utils'

/**
 * Appearance and layout of the dots rendered inside an interlude row.
 */
export interface InterludeDotConfig {
  /**
   * Number of dots displayed, rounded down and clamped to 1–8.
   *
   * @default 3
   */
  count?: number

  /**
   * Dot diameter in CSS pixels, clamped to at least 1 px.
   *
   * @default 12
   */
  size?: number

  /**
   * Horizontal spacing between adjacent dots in CSS pixels, clamped to zero or greater.
   *
   * @default 8
   */
  gap?: number

  /**
   * CSS fill color applied to each dot.
   *
   * @default 'currentColor'
   */
  color?: string

  /**
   * Base and lit dot opacity bounds, each clamped to 0–1.
   */
  opacity?: {
    /**
     * Opacity of dots before their progress turn arrives, or while an uncollapsed interlude is inactive.
     *
     * @default 0.1
     */
    idle?: number

    /**
     * Peak opacity of illuminated dots.
     *
     * @default 1
     */
    active?: number
  }
}

/**
 * Multi-phase timing and motion parameters for interlude dot animations.
 */
export interface InterludeAnimationConfig {
  /**
   * Enables frame-driven enter, progress, breathing pulse, and exit animations unless reduced motion is requested.
   *
   * @default true
   */
  enabled?: boolean

  /**
   * Initial wait in milliseconds after the interlude start timestamp before dots fade in.
   *
   * @default 200
   */
  delay?: number

  /**
   * Staggered dot fade-in and hold before progressive illumination begins.
   */
  enter?: {
    /**
     * Fade-in duration per dot in milliseconds, clamped to zero or greater.
     *
     * @default 800
     */
    duration?: number

    /**
     * Additional start delay in milliseconds for each subsequent dot, clamped to zero or greater.
     *
     * @default 60
     */
    step?: number

    /**
     * Hold duration in milliseconds after the effective start before progressive dot lighting begins.
     *
     * @default 1000
     */
    hold?: number
  }

  /**
   * Rhythmic breathing scale oscillation across the body of the interlude.
   */
  pulse?: {
    /**
     * Enables rhythmic breathing scale motion.
     *
     * @default true
     */
    enabled?: boolean

    /**
     * Peak scale factor reached by breathing and exit anticipation, clamped to zero or greater.
     *
     * @default 1.3
     */
    scale?: number

    /**
     * Target full-cycle breathing period in milliseconds used to fit an integer number of cycles.
     *
     * @default 4000
     */
    period?: number

    /**
     * Outward pivot offset as a multiple of dot diameter; zero scales each dot around its own center.
     *
     * @default 1.3
     */
    spread?: number
  }

  /**
   * End-of-interlude anticipation swell, shrink, and fade-out before the next vocal line begins.
   */
  exit?: {
    /**
     * Enables exit anticipation, shrinking, and fade-out.
     *
     * @default true
     */
    enabled?: boolean

    /**
     * Lead time in milliseconds before the interlude end timestamp when the exit sequence begins.
     *
     * @default 1800
     */
    lead?: number

    /**
     * Duration in milliseconds of the anticipation swell toward `pulse.scale`.
     *
     * @default 1000
     */
    swell?: number

    /**
     * Duration in milliseconds of the final shrink after the swell finishes.
     *
     * @default 500
     */
    shrink?: number

    /**
     * Duration in milliseconds of the final opacity fade after the swell finishes.
     *
     * @default 300
     */
    fade?: number

    /**
     * Target scale factor at the end of the shrink phase, clamped to zero or greater.
     *
     * @default 0.2
     */
    scale?: number
  }
}

/**
 * Appearance, collapsing, and multi-phase animation settings for instrumental interlude rows.
 */
export interface InterludeConfig {
  /**
   * Collapses inactive interlude rows to zero logical height and zero extra row gap while following timed lyrics.
   *
   * @default true
   */
  collapse?: boolean

  /**
   * Dot count, geometry, color, and opacity bounds.
   */
  dot?: InterludeDotConfig

  /**
   * Multi-phase enter, progressive lighting, breathing pulse, and exit animations.
   */
  animation?: InterludeAnimationConfig
}

export type InterludeConfigRequired = DeepRequired<InterludeConfig>

const MIN_DOT_COUNT = 1
const MAX_DOT_COUNT = 8
const MIN_DOT_SIZE = 1
const MIN_PULSE_PERIOD = 1

const finiteOr = (value: number | undefined, fallback: number): number => {
  return value === undefined || !Number.isFinite(value) ? fallback : value
}

const nonNegative = (value: number | undefined, fallback: number): number => {
  return Math.max(0, finiteOr(value, fallback))
}

const clamp01 = (value: number | undefined, fallback: number): number => {
  return Math.min(1, Math.max(0, finiteOr(value, fallback)))
}

/**
 * Applies numeric bounds to an interlude configuration snapshot without mutating the input.
 */
export const resolveInterludeConfig = (config: InterludeConfigRequired): InterludeConfigRequired => {
  const { dot, animation } = config

  return {
    collapse: config.collapse,
    dot: {
      count: Math.min(MAX_DOT_COUNT, Math.max(MIN_DOT_COUNT, Math.floor(finiteOr(dot.count, DEFAULT.dot.count)))),
      size: Math.max(MIN_DOT_SIZE, finiteOr(dot.size, DEFAULT.dot.size)),
      gap: nonNegative(dot.gap, DEFAULT.dot.gap),
      color: dot.color || DEFAULT.dot.color,
      opacity: {
        idle: clamp01(dot.opacity.idle, DEFAULT.dot.opacity.idle),
        active: clamp01(dot.opacity.active, DEFAULT.dot.opacity.active),
      },
    },
    animation: {
      enabled: animation.enabled,
      delay: nonNegative(animation.delay, DEFAULT.animation.delay),
      enter: {
        duration: nonNegative(animation.enter.duration, DEFAULT.animation.enter.duration),
        step: nonNegative(animation.enter.step, DEFAULT.animation.enter.step),
        hold: nonNegative(animation.enter.hold, DEFAULT.animation.enter.hold),
      },
      pulse: {
        enabled: animation.pulse.enabled,
        scale: nonNegative(animation.pulse.scale, DEFAULT.animation.pulse.scale),
        period: Math.max(MIN_PULSE_PERIOD, finiteOr(animation.pulse.period, DEFAULT.animation.pulse.period)),
        spread: nonNegative(animation.pulse.spread, DEFAULT.animation.pulse.spread),
      },
      exit: {
        enabled: animation.exit.enabled,
        lead: nonNegative(animation.exit.lead, DEFAULT.animation.exit.lead),
        swell: nonNegative(animation.exit.swell, DEFAULT.animation.exit.swell),
        shrink: nonNegative(animation.exit.shrink, DEFAULT.animation.exit.shrink),
        fade: nonNegative(animation.exit.fade, DEFAULT.animation.exit.fade),
        scale: nonNegative(animation.exit.scale, DEFAULT.animation.exit.scale),
      },
    },
  }
}

export const DEFAULT: InterludeConfigRequired = Object.freeze({
  collapse: true,
  dot: Object.freeze({
    count: 3,
    size: 12,
    gap: 8,
    color: 'currentColor',
    opacity: Object.freeze({
      idle: 0.1,
      active: 1,
    }),
  }),
  animation: Object.freeze({
    enabled: true,
    delay: 200,
    enter: Object.freeze({
      duration: 800,
      step: 60,
      hold: 1000,
    }),
    pulse: Object.freeze({
      enabled: true,
      scale: 1.3,
      period: 4000,
      spread: 1.3,
    }),
    exit: Object.freeze({
      enabled: true,
      lead: 1800,
      swell: 1000,
      shrink: 500,
      fade: 300,
      scale: 0.2,
    }),
  }),
})
