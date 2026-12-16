import type { ListScrollConfigRequired, ListScrollLeadConfig } from './config'
import type { ScrollRowTiming } from './schedule'

import { DEFAULT } from './config'
import { resolveSpringProfile } from './schedule'
import { estimateBatchDurationMs, estimateContinuousLeadMs } from './spring'

const SEEK_TOLERANCE_MS = 100
const MAX_AUTO_LEAD_MS = 3000

export interface ScrollLeadUpdateOptions {
  /**
   * Cached per-row timing boundaries in milliseconds.
   */
  readonly timings: readonly ScrollRowTiming[]

  /**
   * Current lyric playback time in milliseconds (`currentTime + currentOffset`).
   */
  readonly lyricTime: number

  /**
   * Whether playback is currently advancing.
   */
  readonly playing: boolean

  /**
   * Fallback anchor supplied by `LyricPlayer` when lead tracking is disabled or timing is unavailable.
   */
  readonly fallbackAnchor: number

  /**
   * Normalized lead tracking configuration.
   */
  readonly lead: ListScrollConfigRequired['lead']

  /**
   * Normalized scroll animation configuration used for automatic lead estimation.
   */
  readonly animation: ListScrollConfigRequired['animation']

  /**
   * Whether the trailing visible row of the previous scroll wave is still moving.
   */
  readonly transitionBusy: boolean

  /**
   * Forces a fresh position lookup from `lyricTime` (e.g. seek, song change, offset change, or resume from browse).
   */
  readonly reset?: boolean
}

export interface ScrollLeadResult {
  /**
   * Resolved zero-based row anchor for automatic following.
   */
  readonly anchor: number

  /**
   * Earliest lyric time in milliseconds when the next lead state transition can occur, or `Infinity`.
   */
  readonly nextLyricTime: number

  /**
   * True when `anchor` changed compared to the previous tracked anchor.
   */
  readonly changed: boolean
}

const nonNegative = (value: number | undefined, fallback: number): number => {
  return value === undefined || !Number.isFinite(value) ? fallback : Math.max(0, value)
}

const isFiniteTime = (value: number | undefined): value is number => {
  return value !== undefined && Number.isFinite(value)
}

const findNextTimedIndex = (timings: readonly ScrollRowTiming[], from: number): number | undefined => {
  for (let index = Math.max(0, from); index < timings.length; index++) {
    if (isFiniteTime(timings[index]?.start)) {
      return index
    }
  }

  return undefined
}

/**
 * Applies defaults and numeric bounds to lead tracking settings without mutating the caller's configuration.
 */
export const resolveScrollLead = (config: ListScrollLeadConfig | undefined): ListScrollConfigRequired['lead'] => {
  const defaults = DEFAULT.lead
  const mode = config?.mode
  const gate = config?.gate

  return {
    mode: mode === 'fixed' || mode === 'auto' ? mode : defaults.mode,
    time: nonNegative(config?.time, defaults.time),
    backoff: nonNegative(config?.backoff, defaults.backoff),
    gate: gate === 'lock' || gate === 'motion' ? gate : defaults.gate,
  }
}

/**
 * Estimates lead time in milliseconds for advancing into `targetIndex`.
 */
export const estimateScrollLeadMs = (
  lead: ListScrollConfigRequired['lead'],
  animation: ListScrollConfigRequired['animation'],
  timings: readonly ScrollRowTiming[],
  targetIndex: number,
): number => {
  if (lead.mode === 'none') {
    return 0
  }

  if (lead.mode === 'fixed') {
    return lead.time
  }

  if (!animation.enabled) {
    return 0
  }

  if (animation.driver.mode === 'transition') {
    return Math.min(MAX_AUTO_LEAD_MS, animation.driver.transition.duration)
  }

  const spring = animation.driver.spring
  const profile = resolveSpringProfile(spring, timings, targetIndex)
  const rawLead =
    spring.retarget === 'batch'
      ? estimateBatchDurationMs(profile.response, profile.dampingRatio)
      : estimateContinuousLeadMs(profile.response, profile.dampingRatio)

  return Math.min(MAX_AUTO_LEAD_MS, Math.max(0, rawLead))
}

/**
 * Pure time-driven anchor tracker that advances scroll focus ahead of playback without mutating `LyricPlayer`.
 */
export class ScrollLeadTracker {
  private anchor?: number
  private nextCandidate?: number
  private lockedUntil = -Infinity
  private lastLyricTime?: number
  private pendingMotionGate = false

  private seek(timings: readonly ScrollRowTiming[], lyricTime: number, fallbackAnchor: number) {
    let current: number | undefined
    let firstTimed: number | undefined

    for (let index = 0; index < timings.length; index++) {
      const start = timings[index]?.start
      if (!isFiniteTime(start)) {
        continue
      }

      if (firstTimed === undefined) {
        firstTimed = index
      }

      if (start <= lyricTime + SEEK_TOLERANCE_MS && (current === undefined || start >= timings[current]!.start!)) {
        current = index
      }
    }

    if (firstTimed === undefined) {
      this.anchor = fallbackAnchor
      this.nextCandidate = undefined
      this.lockedUntil = -Infinity
      this.pendingMotionGate = false
      this.lastLyricTime = lyricTime
      return
    }

    if (current === undefined) {
      this.anchor = firstTimed
      this.nextCandidate = firstTimed
    } else {
      const start = timings[current]!.start!
      const active = lyricTime > start || Math.abs(start - lyricTime) <= SEEK_TOLERANCE_MS
      this.anchor = current
      this.nextCandidate = active ? findNextTimedIndex(timings, current + 1) : current
    }

    this.lockedUntil = -Infinity
    this.pendingMotionGate = false
    this.lastLyricTime = lyricTime
  }

  private computeNextWake(options: ScrollLeadUpdateOptions): number {
    const { timings, lyricTime, playing, lead, animation } = options
    if (!playing || this.anchor === undefined || this.nextCandidate === undefined || this.pendingMotionGate) {
      return Infinity
    }

    const next = this.nextCandidate
    const nextStart = timings[next]?.start
    if (!isFiniteTime(nextStart)) {
      return Infinity
    }

    const leadMs = estimateScrollLeadMs(lead, animation, timings, next)
    const leadWake = nextStart - leadMs

    let backoffWake = -Infinity
    if (next !== this.anchor) {
      const currentEnd = timings[this.anchor]?.end
      if (isFiniteTime(currentEnd)) {
        backoffWake = currentEnd - lead.backoff
      }
    }

    const lockWake = next !== this.anchor && lead.gate === 'lock' && this.lockedUntil > lyricTime ? this.lockedUntil : -Infinity
    // All gating conditions must hold simultaneously, so waking at the latest threshold prevents idle frame spinning.
    const wakeAt = Math.max(leadWake, backoffWake, lockWake)

    return Number.isFinite(wakeAt) && wakeAt > lyricTime ? wakeAt : Infinity
  }

  /**
   * Advances or resets lead-time tracking for `lyricTime` and returns the resolved anchor and next wake timestamp.
   */
  update(options: ScrollLeadUpdateOptions): ScrollLeadResult {
    const { timings, lyricTime, playing, fallbackAnchor, lead, animation, transitionBusy, reset } = options
    if (lead.mode === 'none') {
      this.reset()
      return { anchor: fallbackAnchor, nextLyricTime: Infinity, changed: false }
    }

    const previousAnchor = this.anchor
    const rewound = this.lastLyricTime !== undefined && lyricTime < this.lastLyricTime
    const outOfBounds = this.anchor !== undefined && this.anchor >= timings.length
    if (reset || this.anchor === undefined || rewound || outOfBounds) {
      this.seek(timings, lyricTime, fallbackAnchor)
    }

    this.lastLyricTime = lyricTime
    this.pendingMotionGate = false

    if (playing && this.anchor !== undefined) {
      while (this.nextCandidate !== undefined) {
        const next = this.nextCandidate
        const nextStart = timings[next]?.start
        if (!isFiniteTime(nextStart)) {
          this.nextCandidate = findNextTimedIndex(timings, next + 1)
          continue
        }

        const leadMs = estimateScrollLeadMs(lead, animation, timings, next)
        if (lyricTime + leadMs < nextStart) {
          break
        }

        if (next === this.anchor) {
          this.nextCandidate = findNextTimedIndex(timings, next + 1)
          continue
        }

        const currentEnd = timings[this.anchor]?.end
        if (isFiniteTime(currentEnd) && lyricTime < currentEnd - lead.backoff) {
          break
        }

        if (lead.gate === 'motion' && transitionBusy) {
          this.pendingMotionGate = true
          break
        }

        if (lead.gate === 'lock' && lyricTime < this.lockedUntil) {
          break
        }

        this.anchor = next
        const following = findNextTimedIndex(timings, next + 1)
        this.nextCandidate = following

        if (lead.gate === 'lock') {
          const rawLock = lyricTime + leadMs + lead.backoff
          const followingStart = following !== undefined ? timings[following]?.start : undefined
          this.lockedUntil = isFiniteTime(followingStart) && followingStart > lyricTime ? Math.min(rawLock, followingStart) : rawLock
        } else {
          this.lockedUntil = -Infinity
        }

        if (lead.gate === 'motion') {
          // Yield after one motion-gated advance so the driver can start and arm its trailing-row blocker.
          break
        }
      }
    }

    const resolvedAnchor = this.anchor ?? fallbackAnchor
    const nextLyricTime = this.computeNextWake(options)

    return {
      anchor: resolvedAnchor,
      nextLyricTime,
      changed: previousAnchor !== undefined && resolvedAnchor !== previousAnchor,
    }
  }

  /**
   * Clears tracked anchor, lock window, and playback history.
   */
  reset() {
    this.anchor = undefined
    this.nextCandidate = undefined
    this.lockedUntil = -Infinity
    this.lastLyricTime = undefined
    this.pendingMotionGate = false
  }
}
