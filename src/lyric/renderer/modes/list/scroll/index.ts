import type { ListScrollConfigRequired, ListScrollDriverMode } from './config'
import type { LayoutRow, ListMotionDriver } from './driver'
import type { ListLayoutReason, RowTimingPlan, ScrollRowTiming } from './schedule'
import type { ScrollLeadResult } from './tracker'

import { DEFAULT } from './config'
import { createListMotionDriver } from './driver'
import { ScrollInput } from './input'
import { createRowTimingPlan, isScrollMotionEnabled, resolveScrollAnimation } from './schedule'
import { ScrollLeadTracker, resolveScrollLead } from './tracker'

export type { ListLayoutReason, ScrollRowTiming } from './schedule'
export type { ScrollLeadResult } from './tracker'
export type {
  ListScrollAnimationConfig,
  ListScrollCascadeOrigin,
  ListScrollCascadeScheduleConfig,
  ListScrollConfig,
  ListScrollConfigRequired,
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
} from './config'

export interface ScrollLayoutRow extends LayoutRow {
  /**
   * Main text or interlude center in CSS pixels within the arranged list.
   */
  readonly anchor: number

  /**
   * Current logical height in CSS pixels occupied by this row, excluding collapsed backgrounds.
   */
  readonly size: number
}

export interface ScrollLayout {
  /**
   * Arranged rows ordered by lyric index.
   */
  readonly rows: readonly ScrollLayoutRow[]

  /**
   * Total arranged content height in CSS pixels.
   */
  readonly height: number

  /**
   * Monotonic layout revision incremented whenever row measurements or positions change.
   */
  readonly version: number
}

export interface ScrollPositionOptions {
  /**
   * Lets the playback anchor position the list beyond its edges.
   */
  follow: boolean

  /**
   * Determines whether to stagger, use browsing duration, or cancel pending motion.
   */
  reason: ListLayoutReason

  /**
   * New background fade wait in milliseconds; extends the pending deadline without shortening it.
   */
  delay: number

  /**
   * Row indices whose background groups expanded in this update, clearing pending exit clearance so spacing opens immediately.
   */
  expandingBackgrounds?: readonly number[]

  /**
   * Cached per-row timing boundaries in milliseconds used for adaptive spring mapping.
   */
  timings?: readonly ScrollRowTiming[]

  /**
   * Current lyric playback time in milliseconds used for short-line duration compression.
   */
  lyricTime?: number
}

export interface ScrollLeadSyncOptions {
  /**
   * Active row reported by `LyricPlayer`, or `undefined` when automatic following is suspended.
   */
  readonly activeIndex: number | undefined

  /**
   * Total number of lyric rows.
   */
  readonly lineCount: number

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
   * Live scroll configuration.
   */
  readonly config: ListScrollConfigRequired

  /**
   * Forces a fresh lead lookup from `lyricTime` (seek, lyric replacement, clock jump, or browse return).
   */
  readonly reset?: boolean
}

/**
 * Coordinates manual browsing input, automatic anchor following, and row vertical motion drivers.
 */
export class ListScroll {
  private readonly input: ScrollInput
  private readonly tracker = new ScrollLeadTracker()
  private driver: ListMotionDriver

  private offset: number | undefined
  private anchorIndex?: number
  private positionedVersion = -1

  private delayUntil = 0
  private animationConfig?: ListScrollConfigRequired['animation']
  private animation = DEFAULT.animation
  private animationDirty = false
  private leadConfig?: ListScrollConfigRequired['lead']
  private lead = DEFAULT.lead

  constructor(
    element: HTMLElement,
    private readonly content: HTMLElement,
    requestUpdate: () => void,
    private readonly requestFrame: () => void,
    isBrowsable?: (index: number) => boolean,
  ) {
    this.input = new ScrollInput(element, requestUpdate, isBrowsable)
    this.driver = createListMotionDriver(DEFAULT.animation.driver.mode, content, requestFrame)
  }

  private now(): number {
    return this.content.ownerDocument.defaultView?.performance.now() ?? performance.now()
  }

  private updateBackgroundDelay(reason: ListLayoutReason, delay: number, hasExpanding: boolean): number {
    const now = this.now()

    if (reason === 'immediate' || hasExpanding) {
      // Do not stall new background expansion spacing behind an earlier row's collapse fade.
      this.delayUntil = 0
    } else if (Number.isFinite(delay) && delay > 0) {
      this.delayUntil = Math.max(this.delayUntil, now + delay)
    }

    return Math.max(0, this.delayUntil - now)
  }

  private resolveExpansionDelays(expanding: readonly number[] | undefined, plan: RowTimingPlan, direction: number, rowCount: number): number[] {
    if (!expanding || expanding.length === 0 || !plan.scrolling) {
      return []
    }

    return expanding.map((rowIndex) => {
      const currentDelay = plan.rowDelays ? (plan.rowDelays[rowIndex] ?? plan.delay) : plan.delay
      const nextDelay = rowIndex + 1 < rowCount ? (plan.rowDelays ? (plan.rowDelays[rowIndex + 1] ?? plan.delay) : plan.delay) : currentDelay

      return direction > 0 ? currentDelay : nextDelay
    })
  }

  private switchDriver(mode: ListScrollDriverMode, rows: readonly LayoutRow[], preservePositions: boolean) {
    if (preservePositions && rows.length > 0) {
      const positions = this.driver.readPositions(rows)
      this.driver.clear(rows)
      this.driver = createListMotionDriver(mode, this.content, this.requestFrame)
      this.driver.seedPositions(rows, positions)
      return
    }

    this.driver.clear(rows)
    this.driver = createListMotionDriver(mode, this.content, this.requestFrame)
  }

  private syncAnimation(config: ListScrollConfigRequired['animation']): boolean {
    if (config !== this.animationConfig) {
      this.animation = resolveScrollAnimation(config)
      this.animationConfig = config
      this.animationDirty = true
    }

    return this.animationDirty
  }

  private syncLeadConfig(config: ListScrollConfigRequired['lead']) {
    if (config !== this.leadConfig) {
      this.lead = resolveScrollLead(config)
      this.leadConfig = config
    }
  }

  /**
   * Zero-based row used as the viewport anchor.
   */
  get index(): number {
    return this.input.index
  }

  /**
   * Whether the user is manually browsing away from the playback anchor.
   */
  get isBrowsing(): boolean {
    return this.input.isBrowsing
  }

  /**
   * Whether the active motion driver still requires host animation frames.
   */
  get isAnimating(): boolean {
    return this.driver.isActive
  }

  /**
   * Whether the trailing visible row tracked for motion-gated lead transitions is still moving.
   */
  isMoving(): boolean {
    return this.driver.isMoving()
  }

  /**
   * Synchronizes manual browsing state and the automatic following anchor, applying lead tracking when enabled.
   */
  update(options: ScrollLeadSyncOptions): ScrollLeadResult {
    const { activeIndex, lineCount, timings, lyricTime, playing, config, reset } = options
    this.syncAnimation(config.animation)
    this.syncLeadConfig(config.lead)

    if (activeIndex === undefined) {
      this.tracker.reset()
      this.input.update(undefined, lineCount, config.resume)
      return { anchor: this.input.index, nextLyricTime: Infinity, changed: false }
    }

    if (this.lead.mode === 'none') {
      this.tracker.reset()
      this.input.update(activeIndex, lineCount, config.resume)
      return { anchor: this.input.index, nextLyricTime: Infinity, changed: false }
    }

    if (this.input.isBrowsing) {
      this.input.update(activeIndex, lineCount, config.resume)
      return { anchor: this.input.index, nextLyricTime: Infinity, changed: false }
    }

    const result = this.tracker.update({
      timings,
      lyricTime,
      playing,
      fallbackAnchor: activeIndex,
      lead: this.lead,
      animation: this.animation,
      transitionBusy: this.driver.isMoving(),
      reset,
    })
    this.input.update(result.anchor, lineCount, config.resume)
    return result
  }

  /**
   * Advances lead-time anchor tracking during frame or timer wakeups without mutating `LyricPlayer`.
   */
  advanceLead(lyricTime: number, playing: boolean, timings: readonly ScrollRowTiming[], config: ListScrollConfigRequired): ScrollLeadResult {
    this.syncAnimation(config.animation)
    this.syncLeadConfig(config.lead)

    if (this.input.isBrowsing || timings.length === 0 || this.lead.mode === 'none') {
      return { anchor: this.input.index, nextLyricTime: Infinity, changed: false }
    }

    const result = this.tracker.update({
      timings,
      lyricTime,
      playing,
      fallbackAnchor: this.input.index,
      lead: this.lead,
      animation: this.animation,
      transitionBusy: this.driver.isMoving(),
    })

    if (result.changed) {
      this.input.update(result.anchor, timings.length, config.resume)
    }

    return result
  }

  /**
   * Aligns the active anchor row with the viewport anchor and drives row motion toward target positions.
   * Returns per-row start delays matching `options.expandingBackgrounds` so background reveals stay aligned with row spacing motion.
   */
  position(layout: ScrollLayout, height: number, config: ListScrollConfigRequired, options: ScrollPositionOptions): number[] {
    const rows = layout.rows
    const index = this.input.index
    const row = rows[index]
    if (!row || height <= 0) {
      return []
    }

    if (layout.version !== this.positionedVersion) {
      // Backgrounds or layout changes can move rows even when the selected row's offset value stays unchanged.
      this.offset = undefined
      this.positionedVersion = layout.version
    }

    const anchor = Number.isFinite(config.anchor) ? Math.min(100, Math.max(0, config.anchor)) : DEFAULT.anchor
    const desired = (height * anchor) / 100 - row.anchor
    const offset = options.follow ? desired : Math.min(0, Math.max(height - layout.height, desired))

    const expanding = options.expandingBackgrounds
    const hasExpanding = expanding !== undefined && expanding.length > 0
    let backgroundDelay = this.updateBackgroundDelay(options.reason, options.delay, hasExpanding)
    const wasScrolling = isScrollMotionEnabled(this.animation)
    const configChanged = this.syncAnimation(config.animation)
    this.animationDirty = false
    this.syncLeadConfig(config.lead)

    const animation = this.animation
    const scrolling = isScrollMotionEnabled(animation)
    const driverChanged = animation.driver.mode !== this.driver.mode
    const previousAnchor = this.anchorIndex
    this.anchorIndex = index

    if (options.reason === 'immediate' || (!scrolling && backgroundDelay === 0)) {
      if (driverChanged) {
        this.switchDriver(animation.driver.mode, rows, false)
      }
      this.driver.snap(rows, offset)
      this.offset = offset
      return []
    }

    const targetUnchanged = offset === this.offset
    if (driverChanged) {
      this.switchDriver(animation.driver.mode, rows, true)
      this.offset = undefined
      backgroundDelay = Math.max(0, this.delayUntil - this.now())
    } else if (wasScrolling && !scrolling && backgroundDelay > 0) {
      this.driver.freeze(rows)
      this.offset = undefined
      backgroundDelay = Math.max(0, this.delayUntil - this.now())
    }

    const stationary = offset === this.offset
    // Status refreshes must not replace delays or active springs belonging to an in-flight target.
    if (stationary && !configChanged) {
      return []
    }

    const reason = driverChanged && targetUnchanged && options.reason === 'follow' ? 'resume' : options.reason
    const resolvedPrevious = targetUnchanged ? index : previousAnchor
    const direction = resolvedPrevious === undefined ? 0 : Math.sign(index - resolvedPrevious)
    const cascade = animation.schedule.cascade
    const trackBlocker = this.lead.mode !== 'none' && this.lead.gate === 'motion'
    const needsCascadePositions = animation.schedule.mode === 'cascade' && (cascade.origin === 'viewport' || !cascade.bounded)
    const needsCurrentPositions = !stationary && scrolling && reason === 'follow' && (needsCascadePositions || trackBlocker)
    const plan = createRowTimingPlan(animation, {
      reason,
      anchor: index,
      previousAnchor: resolvedPrevious,
      rowCount: rows.length,
      backgroundDelay,
      timings: options.timings,
      lyricTime: options.lyricTime,
      leadBackoff: this.lead.mode !== 'none' ? this.lead.backoff : 0,
      trackBlocker,
      rows,
      offset,
      viewportHeight: height,
      currentPositions: needsCurrentPositions ? this.driver.peekPositions(rows) : undefined,
    })

    if (stationary) {
      this.driver.syncConfig(rows, animation, plan)
      return []
    }

    this.driver.apply(rows, offset, animation, plan)
    this.offset = offset
    return this.resolveExpansionDelays(expanding, plan, direction, rows.length)
  }

  /**
   * Advances time-driven scroll motion at monotonic timestamp `now` (ms) and returns whether another frame is required.
   */
  step(now: number): boolean {
    return this.driver.step(now)
  }

  /**
   * Ends manual browsing and cancels its resume timer.
   */
  reset(index?: number) {
    this.input.reset(index)
  }

  /**
   * Clears driver-owned row attributes and cached targets after a geometry remeasurement without cancelling browsing input.
   */
  resetMotion(rows: readonly LayoutRow[]) {
    this.driver.clear(rows)
    this.anchorIndex = undefined
    this.offset = undefined
    this.positionedVersion = -1
  }

  /**
   * Clears timing, driver state, and anchor history so a new lyric cannot inherit pending motion.
   */
  clear(rows: readonly LayoutRow[]) {
    this.resetMotion(rows)
    this.tracker.reset()
    this.delayUntil = 0
    this.animationConfig = undefined
    this.animation = DEFAULT.animation
    this.animationDirty = false
    this.leadConfig = undefined
    this.lead = DEFAULT.lead
  }

  /**
   * Releases input listeners, timers, and driver state.
   */
  dispose(rows: readonly LayoutRow[] = []) {
    this.clear(rows)
    this.input.dispose()
  }
}
