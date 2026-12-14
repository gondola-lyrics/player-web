import type { ListScrollAnimationConfig, ListScrollConfigRequired, ListScrollStaggerScheduleConfig } from './config'

import { DEFAULT } from './config'

const BROWSE_DURATION = 200
const BROWSE_SPRING_RESPONSE = 250
const BROWSE_SPRING_DAMPING_RATIO = 1

export const MIN_SPRING_RESPONSE = 10
export const MIN_SPRING_DAMPING_RATIO = 0.1

export type ListLayoutReason = 'follow' | 'browse' | 'resume' | 'background' | 'immediate'

export interface RowTimingPlan {
  /**
   * Keeps motion or background clearance active, even when motion duration is zero.
   */
  animate: boolean

  /**
   * Indicates whether configured scroll motion itself is active, independent of pending background clearance.
   */
  scrolling: boolean

  /**
   * Uses the dedicated manual-browsing transition duration without rewriting inherited container variables.
   */
  browse: boolean

  /**
   * CSS transition duration in milliseconds, excluding the start delay.
   */
  duration: number

  /**
   * CSS timing function for transition motion; blur uses separate timing.
   */
  easing: string

  /**
   * Analytic spring natural response period in milliseconds for this layout reason.
   */
  response: number

  /**
   * Analytic spring damping ratio for this layout reason.
   */
  dampingRatio: number

  /**
   * Shared start delay in milliseconds, including background clearance, inherited by rows without an override.
   */
  delay: number

  /**
   * Delays in milliseconds by row index that replace the shared delay and already include background clearance.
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

const positiveFloor = (value: number | undefined, fallback: number, min: number): number => {
  return value === undefined || !Number.isFinite(value) ? fallback : Math.max(min, value)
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
 * Returns whether scroll motion itself is active for the normalized animation configuration.
 */
export const isScrollMotionEnabled = (config: ListScrollConfigRequired['animation']): boolean => {
  if (!config.enabled) {
    return false
  }

  if (config.driver.mode === 'spring') {
    return true
  }

  return config.driver.transition.duration > 0
}

/**
 * Applies defaults and numeric bounds at consumption time without mutating the caller's configuration.
 */
export const resolveScrollAnimation = (config: ListScrollAnimationConfig): ListScrollConfigRequired['animation'] => {
  const defaults = DEFAULT.animation
  const driver = config.driver
  const transition = driver?.transition
  const spring = driver?.spring
  const schedule = config.schedule
  const scheduleMode = schedule?.mode

  return {
    enabled: config.enabled ?? defaults.enabled,

    driver: {
      mode: driver?.mode === 'spring' ? 'spring' : defaults.driver.mode,
      transition: {
        duration: nonNegative(transition?.duration, defaults.driver.transition.duration),
        easing: transition?.easing ?? defaults.driver.transition.easing,
      },
      spring: {
        response: positiveFloor(spring?.response, defaults.driver.spring.response, MIN_SPRING_RESPONSE),
        dampingRatio: positiveFloor(spring?.dampingRatio, defaults.driver.spring.dampingRatio, MIN_SPRING_DAMPING_RATIO),
      },
    },

    schedule: {
      mode: scheduleMode === 'ripple' || scheduleMode === 'cascade' ? scheduleMode : defaults.schedule.mode,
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
export const createRowTimingPlan = (config: ListScrollConfigRequired['animation'], options: RowTimingOptions): RowTimingPlan => {
  const { reason, anchor, previousAnchor, rowCount } = options
  const { mode, transition, spring } = config.driver

  const scrolling = reason !== 'immediate' && isScrollMotionEnabled(config)
  const browse = scrolling && reason === 'browse'
  const configuredDuration = browse ? BROWSE_DURATION : transition.duration
  const duration = scrolling && mode === 'transition' ? configuredDuration : 0

  const response = reason === 'browse' ? BROWSE_SPRING_RESPONSE : spring.response
  const dampingRatio = reason === 'browse' ? BROWSE_SPRING_DAMPING_RATIO : spring.dampingRatio

  const backgroundDelay = reason === 'immediate' ? 0 : nonNegative(options.backgroundDelay, 0)
  const schedule = config.schedule
  const scheduled = scrolling && reason === 'follow'
  const delay = Math.max(backgroundDelay, scheduled ? schedule[schedule.mode].delay : 0)

  const plan: RowTimingPlan = {
    animate: scrolling || delay > 0,
    scrolling,
    browse,
    duration,
    easing: transition.easing,
    response,
    dampingRatio,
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
