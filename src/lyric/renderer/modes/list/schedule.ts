import type { ListModeConfigRequired, ListScrollAnimationConfig, ListScrollStaggerScheduleConfig } from './config'

import { DEFAULT } from './config'

const BROWSE_DURATION = 200

export type ListLayoutReason = 'follow' | 'browse' | 'resume' | 'background' | 'immediate'

export interface RowTimingPlan {
  /**
   * Keeps CSS timing active for motion or background clearance, even with zero duration.
   */
  animate: boolean

  /**
   * Motion duration in milliseconds, excluding the start delay.
   */
  duration: number

  /**
   * CSS timing function for position changes; blur uses separate timing.
   */
  easing: string

  /**
   * Container delay in milliseconds, including background clearance, inherited by rows without an override.
   */
  delay: number

  /**
   * Delays in milliseconds by row index that replace the container delay and already include background clearance.
   * Omitted when staggering is inactive.
   */
  rowDelays?: readonly number[]
}

interface RowTimingOptions {
  /**
   * Selects the timing policy; only `'follow'` applies the configured schedule.
   */
  reason: ListLayoutReason

  /**
   * Zero-based target row used as the origin for staggered starts.
   */
  anchor: number

  /**
   * Zero-based previous anchor used to infer direction; omitting it disables staggering.
   */
  previousAnchor?: number

  /**
   * Number of rows included in the delay array, including rows outside the viewport.
   */
  rowCount: number

  /**
   * Remaining background fade wait in milliseconds, ignored for immediate positioning.
   */
  backgroundDelay: number
}

const nonNegative = (value: number | undefined, fallback: number): number => {
  return value === undefined || !Number.isFinite(value) ? fallback : Math.max(0, value)
}

const resolveStaggerSchedule = (
  config: ListScrollStaggerScheduleConfig | undefined,
  defaults: Required<ListScrollStaggerScheduleConfig>,
): Required<ListScrollStaggerScheduleConfig> => {
  return {
    delay: nonNegative(config?.delay, defaults.delay),
    range: Math.floor(nonNegative(config?.range, defaults.range)),
    step: nonNegative(config?.step, defaults.step),
  }
}

/**
 * Applies defaults and numeric bounds at consumption time without mutating the caller's configuration.
 */
export const resolveScrollAnimation = (config: ListScrollAnimationConfig): ListModeConfigRequired['scroll']['animation'] => {
  const defaults = DEFAULT.scroll.animation
  const transition = config.driver?.transition
  const schedule = config.schedule
  const mode = schedule?.mode

  return {
    enabled: config.enabled ?? defaults.enabled,

    driver: {
      mode: defaults.driver.mode,
      transition: {
        duration: nonNegative(transition?.duration, defaults.driver.transition.duration),
        easing: transition?.easing ?? defaults.driver.transition.easing,
      },
    },

    schedule: {
      mode: mode === 'ripple' || mode === 'cascade' ? mode : defaults.schedule.mode,
      uniform: { delay: nonNegative(schedule?.uniform?.delay, defaults.schedule.uniform.delay) },
      ripple: resolveStaggerSchedule(schedule?.ripple, defaults.schedule.ripple),
      cascade: resolveStaggerSchedule(schedule?.cascade, defaults.schedule.cascade),
    },
  }
}

/**
 * Combines normalized follow delays with background clearance using the later start time.
 * Other reasons bypass the schedule, and immediate positioning also bypasses background clearance.
 */
export const createRowTimingPlan = (config: ListModeConfigRequired['scroll']['animation'], options: RowTimingOptions): RowTimingPlan => {
  const { reason, anchor, previousAnchor, rowCount } = options
  const { transition } = config.driver

  const scrolling = reason !== 'immediate' && config.enabled && transition.duration > 0
  const configuredDuration = reason === 'browse' ? BROWSE_DURATION : transition.duration
  const duration = scrolling ? configuredDuration : 0

  const backgroundDelay = reason === 'immediate' ? 0 : nonNegative(options.backgroundDelay, 0)
  const schedule = config.schedule
  const scheduled = scrolling && reason === 'follow'
  const delay = Math.max(backgroundDelay, scheduled ? schedule[schedule.mode].delay : 0)

  const plan: RowTimingPlan = {
    animate: duration > 0 || delay > 0,
    duration,
    easing: transition.easing,
    delay,
  }

  if (!scheduled || schedule.mode === 'uniform') {
    return plan
  }

  const direction = previousAnchor === undefined ? 0 : Math.sign(anchor - previousAnchor)
  const stagger = schedule[schedule.mode]
  if (direction === 0 || stagger.range === 0 || stagger.step === 0) {
    return plan
  }

  const rowDelays = Array.from({ length: rowCount }, (_, index) => {
    const order = schedule.mode === 'ripple' ? Math.abs(index - anchor) : Math.max(0, (index - anchor) * direction + 1)
    const scheduledDelay = stagger.delay + Math.min(order, stagger.range) * stagger.step

    return Math.max(backgroundDelay, scheduledDelay)
  })

  return { ...plan, rowDelays }
}
