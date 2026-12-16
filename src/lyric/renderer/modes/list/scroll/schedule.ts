import type {
  ListScrollAnimationConfig,
  ListScrollCascadeScheduleConfig,
  ListScrollConfigRequired,
  ListScrollSpringAdaptiveConfig,
  ListScrollSpringCompressConfig,
  ListScrollSpringRetargetMode,
  ListScrollStaggerScheduleConfig,
} from './config'

import { DEFAULT } from './config'
import { MIN_SPRING_DAMPING_RATIO, MIN_SPRING_RESPONSE, estimateBatchDurationMs, fitSpringResponseForDuration } from './spring'

const BROWSE_DURATION = 200
const BROWSE_SPRING_RESPONSE = 250
const BROWSE_SPRING_DAMPING_RATIO = 1
const SHORT_LINE_NEAR_END_MS = 400
const SHORT_LINE_COMPRESS_WINDOW_MS = 800
const SHORT_LINE_NEAR_END_CAP_MS = 300
const SHORT_LINE_HEADROOM_MS = 450

export type ListLayoutReason = 'follow' | 'browse' | 'resume' | 'background' | 'immediate'

export interface ScrollRowTiming {
  /**
   * Line start time in milliseconds, when available.
   */
  readonly start?: number

  /**
   * Line end time in milliseconds, when available.
   */
  readonly end?: number
}

export interface SpringProfile {
  /**
   * Analytic spring natural response period in milliseconds.
   */
  readonly response: number

  /**
   * Analytic spring damping ratio.
   */
  readonly dampingRatio: number
}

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
   * How in-flight spring rows handle this target update.
   */
  retarget: ListScrollSpringRetargetMode

  /**
   * Finite batch settling deadline in milliseconds when `retarget` is `'batch'` and spring motion is active.
   */
  batchDuration?: number

  /**
   * Shared start delay in milliseconds, including background clearance, inherited by rows without an override.
   */
  delay: number

  /**
   * Delays in milliseconds by row index that replace the shared delay and already include background clearance.
   * Omitted when staggering is inactive.
   */
  rowDelays?: readonly number[]

  /**
   * Trailing visible row index monitored by `lead.gate: 'motion'` until its motion settles.
   */
  blockerIndex?: number
}

export interface RowVisibilitySpan {
  /**
   * Row start in CSS pixels within the arranged list, before the viewport offset.
   */
  readonly top: number

  /**
   * Current logical height in CSS pixels occupied by this row.
   */
  readonly size: number
}

export interface VisibleRowRange {
  /**
   * First row index whose current-to-target vertical span intersects the viewport.
   */
  readonly first: number

  /**
   * Last row index whose current-to-target vertical span intersects the viewport.
   */
  readonly last: number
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

  /**
   * Cached per-row timing boundaries in milliseconds for adaptive spring mapping.
   */
  timings?: readonly ScrollRowTiming[]

  /**
   * Current lyric playback time in milliseconds (`currentTime + currentOffset`) used for short-line compression.
   */
  lyricTime?: number

  /**
   * End-of-line backoff in milliseconds deducted from remaining row duration while lead tracking is active.
   */
  leadBackoff?: number

  /**
   * Whether to compute `blockerIndex` for motion-gated lead transitions.
   */
  trackBlocker?: boolean

  /**
   * Arranged row vertical extents used to scan visible rows for viewport-origin or unbounded cascades.
   */
  rows?: readonly RowVisibilitySpan[]

  /**
   * Target vertical viewport offset in CSS pixels paired with `rows`.
   */
  offset?: number

  /**
   * Viewport height in CSS pixels used for visible row intersection.
   */
  viewportHeight?: number

  /**
   * Optional in-memory current row Y offsets in CSS pixels so rows entering or leaving the viewport are included.
   */
  currentPositions?: readonly (number | undefined)[]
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

const resolveCascadeSchedule = (
  config: ListScrollCascadeScheduleConfig | undefined,
  defaults: Required<ListScrollCascadeScheduleConfig>,
): Required<ListScrollCascadeScheduleConfig> => {
  return {
    ...resolveStaggerSchedule(config, defaults),
    origin: config?.origin === 'viewport' ? 'viewport' : defaults.origin,
    bounded: config?.bounded ?? defaults.bounded,
  }
}

/**
 * Returns the first and last row indices whose current-to-target vertical span intersects `[0, viewportHeight]`.
 */
export const resolveVisibleRowRange = (
  rows: readonly RowVisibilitySpan[] | undefined,
  offset: number | undefined,
  viewportHeight: number | undefined,
  currentPositions?: readonly (number | undefined)[],
): VisibleRowRange | undefined => {
  if (!rows || rows.length === 0 || offset === undefined || !Number.isFinite(offset) || viewportHeight === undefined || viewportHeight <= 0) {
    return undefined
  }

  let first = -1
  let last = -1
  for (let index = 0; index < rows.length; index++) {
    const row = rows[index]!
    const targetY = row.top + offset
    const current = currentPositions?.[index]
    const currentY = current !== undefined && Number.isFinite(current) ? current : targetY
    const minY = Math.min(currentY, targetY)
    const maxY = Math.max(currentY, targetY) + row.size

    if (maxY > 0 && minY < viewportHeight) {
      if (first === -1) {
        first = index
      }
      last = index
    }
  }

  return first === -1 ? undefined : { first, last }
}

const resolveSpringAdaptive = (
  config: ListScrollSpringAdaptiveConfig | undefined,
  defaults: Required<ListScrollSpringAdaptiveConfig>,
): Required<ListScrollSpringAdaptiveConfig> => {
  return {
    enabled: config?.enabled ?? defaults.enabled,
    minGap: nonNegative(config?.minGap, defaults.minGap),
    maxGap: nonNegative(config?.maxGap, defaults.maxGap),
    minResponse: positiveFloor(config?.minResponse, defaults.minResponse, MIN_SPRING_RESPONSE),
    maxResponse: positiveFloor(config?.maxResponse, defaults.maxResponse, MIN_SPRING_RESPONSE),
    minDampingRatio: positiveFloor(config?.minDampingRatio, defaults.minDampingRatio, MIN_SPRING_DAMPING_RATIO),
    maxDampingRatio: positiveFloor(config?.maxDampingRatio, defaults.maxDampingRatio, MIN_SPRING_DAMPING_RATIO),
  }
}

const resolveSpringCompress = (
  config: ListScrollSpringCompressConfig | undefined,
  defaults: Required<ListScrollSpringCompressConfig>,
): Required<ListScrollSpringCompressConfig> => {
  return {
    enabled: config?.enabled ?? defaults.enabled,
    minDuration: positiveFloor(config?.minDuration, defaults.minDuration, MIN_SPRING_RESPONSE),
    cancelStagger: config?.cancelStagger ?? defaults.cancelStagger,
  }
}

/**
 * Resolves the effective spring response and damping ratio for an automatic follow transition to `anchor`.
 * Falls back to fixed spring parameters when adaptive mapping is disabled or gap boundaries are unavailable.
 */
export const resolveSpringProfile = (
  spring: ListScrollConfigRequired['animation']['driver']['spring'],
  timings: readonly ScrollRowTiming[] | undefined,
  anchor: number,
): SpringProfile => {
  const adaptive = spring.adaptive
  if (!adaptive.enabled || !timings || anchor <= 0) {
    return { response: spring.response, dampingRatio: spring.dampingRatio }
  }

  const currentStart = timings[anchor]?.start
  const previousEnd = timings[anchor - 1]?.end
  if (currentStart === undefined || previousEnd === undefined || !Number.isFinite(currentStart) || !Number.isFinite(previousEnd)) {
    return { response: spring.response, dampingRatio: spring.dampingRatio }
  }

  // Overlapping lines yield a negative gap that clamps to t = 0 for the quickest response.
  const gap = currentStart - previousEnd
  const span = adaptive.maxGap - adaptive.minGap
  const t = span > 0 ? Math.min(1, Math.max(0, (gap - adaptive.minGap) / span)) : 0

  return {
    response: adaptive.minResponse + (adaptive.maxResponse - adaptive.minResponse) * t,
    dampingRatio: adaptive.maxDampingRatio - (adaptive.maxDampingRatio - adaptive.minDampingRatio) * t,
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
        retarget: spring?.retarget === 'batch' ? 'batch' : defaults.driver.spring.retarget,
        adaptive: resolveSpringAdaptive(spring?.adaptive, defaults.driver.spring.adaptive),
        compress: resolveSpringCompress(spring?.compress, defaults.driver.spring.compress),
      },
    },

    schedule: {
      mode: scheduleMode === 'ripple' || scheduleMode === 'cascade' ? scheduleMode : defaults.schedule.mode,
      uniform: { delay: nonNegative(schedule?.uniform?.delay, defaults.schedule.uniform.delay) },
      ripple: resolveStaggerSchedule(schedule?.ripple, defaults.schedule.ripple),
      cascade: resolveCascadeSchedule(schedule?.cascade, defaults.schedule.cascade),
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

  const springProfile =
    reason === 'browse'
      ? { response: BROWSE_SPRING_RESPONSE, dampingRatio: BROWSE_SPRING_DAMPING_RATIO }
      : reason === 'follow'
        ? resolveSpringProfile(spring, options.timings, anchor)
        : { response: spring.response, dampingRatio: spring.dampingRatio }

  const retarget: ListScrollSpringRetargetMode = reason === 'browse' ? 'continuous' : spring.retarget
  let response = springProfile.response
  let dampingRatio = springProfile.dampingRatio
  let batchDuration = scrolling && mode === 'spring' && retarget === 'batch' ? estimateBatchDurationMs(response, dampingRatio) : undefined
  let cancelStagger = false

  if (scrolling && mode === 'spring' && reason === 'follow' && spring.compress.enabled) {
    const anchorEnd = options.timings?.[anchor]?.end
    const lyricTime = options.lyricTime
    if (anchorEnd !== undefined && lyricTime !== undefined && Number.isFinite(anchorEnd) && Number.isFinite(lyricTime)) {
      const leadBackoff = nonNegative(options.leadBackoff, 0)
      const aheadMs = anchorEnd - lyricTime - leadBackoff
      const nearEnd = aheadMs < SHORT_LINE_NEAR_END_MS

      if (retarget === 'batch' && batchDuration !== undefined) {
        if (aheadMs < batchDuration) {
          const boundedMs = Math.max(spring.compress.minDuration, aheadMs <= 0 ? spring.compress.minDuration : aheadMs)
          const fitted = fitSpringResponseForDuration(dampingRatio, boundedMs)
          response = fitted.response
          dampingRatio = fitted.dampingRatio
          batchDuration = boundedMs
        }
      } else {
        const omega = (2 * Math.PI) / (response / 1000)
        const settleMs = (Math.log(100) / (omega * Math.min(Math.max(dampingRatio, MIN_SPRING_DAMPING_RATIO), 1))) * 1000
        if (nearEnd || (aheadMs < SHORT_LINE_COMPRESS_WINDOW_MS && settleMs > aheadMs)) {
          const rawTargetMs = nearEnd ? Math.min(SHORT_LINE_NEAR_END_CAP_MS, Math.max(0, aheadMs)) : aheadMs - SHORT_LINE_HEADROOM_MS
          const targetMs = Math.max(spring.compress.minDuration, rawTargetMs)
          const compressedOmega = Math.log(100) / (targetMs / 1000)
          response = Math.max(MIN_SPRING_RESPONSE, ((2 * Math.PI) / compressedOmega) * 1000)
          dampingRatio = 1
        }
      }

      if (spring.compress.cancelStagger && nearEnd) {
        cancelStagger = true
      }
    }
  }

  const backgroundDelay = reason === 'immediate' ? 0 : nonNegative(options.backgroundDelay, 0)
  const schedule = config.schedule
  const scheduled = scrolling && reason === 'follow' && !cancelStagger
  const delay = Math.max(backgroundDelay, scheduled ? schedule[schedule.mode].delay : 0)

  const direction = previousAnchor === undefined ? 0 : Math.sign(anchor - previousAnchor)
  const needsCascadeVisibility = scheduled && schedule.mode === 'cascade' && (schedule.cascade.origin === 'viewport' || !schedule.cascade.bounded)
  const trackBlocker = scrolling && mode === 'spring' && reason === 'follow' && options.trackBlocker === true
  const visible =
    needsCascadeVisibility || trackBlocker
      ? resolveVisibleRowRange(options.rows, options.offset, options.viewportHeight, options.currentPositions)
      : undefined
  const blockerIndex = trackBlocker ? (visible !== undefined ? (direction < 0 ? visible.first : visible.last) : anchor) : undefined

  const plan: RowTimingPlan = {
    animate: scrolling || delay > 0,
    scrolling,
    browse,
    duration,
    easing: transition.easing,
    response,
    dampingRatio,
    retarget,
    batchDuration,
    delay,
    blockerIndex,
  }

  if (!scheduled || schedule.mode === 'uniform') {
    return plan
  }

  const stagger = schedule[schedule.mode]
  const bounded = schedule.mode === 'cascade' ? schedule.cascade.bounded : true
  if (direction === 0 || stagger.step === 0 || (bounded && stagger.range === 0)) {
    return plan
  }

  if (schedule.mode === 'ripple') {
    const rowDelays = Array.from({ length: rowCount }, (_, index) => {
      const order = Math.abs(index - anchor)
      const scheduledDelay = stagger.delay + Math.min(order, stagger.range) * stagger.step

      return Math.max(backgroundDelay, scheduledDelay)
    })

    return { ...plan, rowDelays }
  }

  const cascade = schedule.cascade
  const useViewportOrigin = cascade.origin === 'viewport' && visible !== undefined

  // Clamp unbounded waves to the visible span so far off-screen rows do not accumulate multi-second delays.
  const maxSteps = cascade.bounded
    ? cascade.range
    : visible !== undefined
      ? useViewportOrigin
        ? Math.max(0, visible.last - visible.first - 1)
        : Math.max(0, direction > 0 ? visible.last - anchor + 1 : anchor - visible.first + 1)
      : cascade.range

  if (maxSteps === 0) {
    return plan
  }

  const rowDelays = Array.from({ length: rowCount }, (_, index) => {
    const order = useViewportOrigin
      ? Math.max(0, direction > 0 ? index - visible.first - 1 : visible.last - index - 1)
      : Math.max(0, (index - anchor) * direction + 1)
    const scheduledDelay = cascade.delay + Math.min(order, maxSteps) * cascade.step

    return Math.max(backgroundDelay, scheduledDelay)
  })

  return { ...plan, rowDelays }
}
