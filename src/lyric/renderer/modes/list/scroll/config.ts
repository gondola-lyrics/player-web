import type { DeepRequired } from '@root/utils'

export type ListScrollDriverMode = 'transition' | 'spring'
export type ListScrollSpringRetargetMode = 'continuous' | 'batch'
export type ListScrollScheduleMode = 'uniform' | 'ripple' | 'cascade'
export type ListScrollCascadeOrigin = 'anchor' | 'viewport'
export type ListScrollLeadMode = 'none' | 'fixed' | 'auto'
export type ListScrollLeadGateMode = 'none' | 'lock' | 'motion'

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
 * Maps line-to-line silence gaps (`current.start - previous.end`) onto spring response and damping ranges.
 * Shorter gaps use a faster, tighter spring while longer gaps use a slower, softer spring.
 */
export interface ListScrollSpringAdaptiveConfig {
  /**
   * Uses fixed `spring.response` and `spring.dampingRatio` when disabled.
   *
   * @default false
   */
  enabled?: boolean

  /**
   * Lower gap bound in milliseconds mapped to `minResponse` and `maxDampingRatio`.
   * Negative values clamp to zero and non-finite values use the default.
   *
   * @default 200
   */
  minGap?: number

  /**
   * Upper gap bound in milliseconds mapped to `maxResponse` and `minDampingRatio`.
   * When less than or equal to `minGap`, mapping stays at the lower bound.
   *
   * @default 750
   */
  maxGap?: number

  /**
   * Response period in milliseconds for short gaps, clamped to at least 10 ms.
   *
   * @default 480
   */
  minResponse?: number

  /**
   * Response period in milliseconds for long gaps, clamped to at least 10 ms.
   *
   * @default 750
   */
  maxResponse?: number

  /**
   * Damping ratio for long gaps, clamped to at least 0.1.
   *
   * @default 0.78
   */
  minDampingRatio?: number

  /**
   * Damping ratio for short gaps, clamped to at least 0.1.
   *
   * @default 0.9
   */
  maxDampingRatio?: number
}

/**
 * Compresses spring timing when the target row has less remaining duration than the spring's natural settle time.
 */
export interface ListScrollSpringCompressConfig {
  /**
   * Enables short-line duration compression during automatic following.
   *
   * @default false
   */
  enabled?: boolean

  /**
   * Minimum compressed target duration in milliseconds, clamped to at least 10 ms.
   *
   * @default 200
   */
  minDuration?: number

  /**
   * Drops scheduled stagger delays when remaining row duration is critically short so all rows start together.
   *
   * @default true
   */
  cancelStagger?: boolean
}

/**
 * Analytic spring motion shared by all rows, independently of their start times.
 */
export interface ListScrollSpringConfig {
  /**
   * Natural response period in milliseconds; non-finite values use the default and values clamp to at least 10 ms.
   * Used when adaptive mapping is disabled, timing is unavailable, or motion is not automatic following.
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

  /**
   * How retargeting handles in-flight row springs:
   * - `'continuous'` preserves current position and instantaneous velocity;
   * - `'batch'` restarts from the current visual position with zero velocity and snaps at a finite settling deadline.
   * Invalid runtime values fall back to `'continuous'`.
   *
   * @default 'continuous'
   */
  retarget?: ListScrollSpringRetargetMode

  /**
   * Adapts spring response and damping to the silence gap before the target row during automatic following.
   */
  adaptive?: ListScrollSpringAdaptiveConfig

  /**
   * Compresses spring duration on short rows to prevent trailing lag during fast lyrics.
   */
  compress?: ListScrollSpringCompressConfig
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
 * Directional staggering that starts rows in the scroll direction from either the anchor or the leading viewport edge.
 */
export interface ListScrollCascadeScheduleConfig extends ListScrollStaggerScheduleConfig {
  /**
   * Origin from which cascade stagger steps are counted:
   * - `'anchor'` starts from the target anchor row;
   * - `'viewport'` starts from the leading visible row inside the viewport.
   * Invalid runtime values fall back to `'anchor'`.
   *
   * @default 'anchor'
   */
  origin?: ListScrollCascadeOrigin

  /**
   * Caps cascade stagger steps at `range` when enabled (with `range: 0` disabling staggering).
   * Disabling it lets every visible row expand the wave across the viewport while clamping off-screen rows.
   *
   * @default true
   */
  bounded?: boolean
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
  cascade?: ListScrollCascadeScheduleConfig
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
 * Automatic return to the playback anchor after manual browsing.
 */
export interface ListScrollResumeConfig {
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
 * Advances the scroll target ahead of playback without altering `LyricPlayer` timing or word highlights.
 */
export interface ListScrollLeadConfig {
  /**
   * Selects how lead time is computed for automatic following:
   * - `'none'` follows `LyricPlayer` active rows directly;
   * - `'fixed'` uses the configured `time` in milliseconds;
   * - `'auto'` estimates lead time from the active scroll motion parameters.
   * Invalid runtime values fall back to `'none'`.
   *
   * @default 'none'
   */
  mode?: ListScrollLeadMode

  /**
   * Fixed lead time in milliseconds used when `mode` is `'fixed'`; negative values clamp to zero.
   *
   * @default 0
   */
  time?: number

  /**
   * End-of-line backoff window in milliseconds; advancing early requires reaching `current.end - backoff`.
   * Negative values clamp to zero.
   *
   * @default 500
   */
  backoff?: number

  /**
   * Gate controlling rapid consecutive lead transitions:
   * - `'none'` applies no extra gate;
   * - `'lock'` holds a brief lock window after each lead advance;
   * - `'motion'` waits until the previous wave's trailing visible row finishes moving.
   * Invalid runtime values fall back to `'none'`.
   *
   * @default 'none'
   */
  gate?: ListScrollLeadGateMode
}

/**
 * Automatic following, manual browsing, and scroll transitions.
 */
export interface ListScrollConfig {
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
   * Lead-time tracking and transition gating for automatic following.
   */
  lead?: ListScrollLeadConfig

  /**
   * Automatic return to the playback anchor after manual browsing.
   */
  resume?: ListScrollResumeConfig

  /**
   * Scroll transitions for automatic following and manual browsing.
   */
  animation?: ListScrollAnimationConfig
}

export type ListScrollConfigRequired = DeepRequired<ListScrollConfig>

export const DEFAULT: ListScrollConfigRequired = Object.freeze({
  follow: true,
  anchor: 50,
  lead: Object.freeze({ mode: 'none', time: 0, backoff: 500, gate: 'none' }),
  resume: Object.freeze({ enabled: true, delay: 3000 }),
  animation: Object.freeze({
    enabled: true,
    driver: Object.freeze({
      mode: 'transition',
      transition: Object.freeze({ duration: 500, easing: 'ease' }),
      spring: Object.freeze({
        response: 550,
        dampingRatio: 0.85,
        retarget: 'continuous',
        adaptive: Object.freeze({
          enabled: false,
          minGap: 200,
          maxGap: 750,
          minResponse: 480,
          maxResponse: 750,
          minDampingRatio: 0.78,
          maxDampingRatio: 0.9,
        }),
        compress: Object.freeze({
          enabled: false,
          minDuration: 200,
          cancelStagger: true,
        }),
      }),
    }),
    schedule: Object.freeze({
      mode: 'uniform',
      uniform: Object.freeze({ delay: 0 }),
      ripple: Object.freeze({ delay: 0, range: 5, step: 40 }),
      cascade: Object.freeze({ delay: 0, range: 4, step: 50, origin: 'anchor', bounded: true }),
    }),
  }),
})
