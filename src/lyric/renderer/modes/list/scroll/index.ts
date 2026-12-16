import type { ListScrollConfigRequired, ListScrollDriverMode } from './config'
import type { LayoutRow, ListMotionDriver } from './driver'
import type { ListLayoutReason, ScrollRowTiming } from './schedule'

import { DEFAULT } from './config'
import { createListMotionDriver } from './driver'
import { ScrollInput } from './input'
import { createRowTimingPlan, isScrollMotionEnabled, resolveScrollAnimation } from './schedule'

export type { ListLayoutReason, ScrollRowTiming } from './schedule'
export type {
  ListScrollAnimationConfig,
  ListScrollCascadeOrigin,
  ListScrollCascadeScheduleConfig,
  ListScrollConfig,
  ListScrollConfigRequired,
  ListScrollDriverConfig,
  ListScrollDriverMode,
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
   * Cached per-row timing boundaries in milliseconds used for adaptive spring mapping.
   */
  timings?: readonly ScrollRowTiming[]

  /**
   * Current lyric playback time in milliseconds used for short-line duration compression.
   */
  lyricTime?: number
}

/**
 * Coordinates manual browsing input, automatic anchor following, and row vertical motion drivers.
 */
export class ListScroll {
  private readonly input: ScrollInput
  private driver: ListMotionDriver

  private offset: number | undefined
  private anchorIndex?: number
  private positionedVersion = -1

  private delayUntil = 0
  private animationConfig?: ListScrollConfigRequired['animation']
  private animation = DEFAULT.animation

  constructor(
    element: HTMLElement,
    private readonly content: HTMLElement,
    requestUpdate: () => void,
    private readonly requestFrame: () => void,
  ) {
    this.input = new ScrollInput(element, requestUpdate)
    this.driver = createListMotionDriver(DEFAULT.animation.driver.mode, content, requestFrame)
  }

  private now(): number {
    return this.content.ownerDocument.defaultView?.performance.now() ?? performance.now()
  }

  private updateBackgroundDelay(reason: ListLayoutReason, delay: number): number {
    const now = this.now()

    if (reason === 'immediate') {
      this.delayUntil = 0
    } else if (Number.isFinite(delay) && delay > 0) {
      this.delayUntil = Math.max(this.delayUntil, now + delay)
    }

    return Math.max(0, this.delayUntil - now)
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
   * Synchronizes manual browsing state and the automatic following anchor.
   */
  update(activeIndex: number | undefined, lineCount: number, resume: ListScrollConfigRequired['resume']) {
    this.input.update(activeIndex, lineCount, resume)
  }

  /**
   * Aligns the active anchor row with the viewport anchor and drives row motion toward target positions.
   */
  position(layout: ScrollLayout, height: number, config: ListScrollConfigRequired, options: ScrollPositionOptions) {
    const rows = layout.rows
    const index = this.input.index
    const row = rows[index]
    if (!row || height <= 0) {
      return
    }

    if (layout.version !== this.positionedVersion) {
      // Backgrounds or layout changes can move rows even when the selected row's offset value stays unchanged.
      this.offset = undefined
      this.positionedVersion = layout.version
    }

    const anchor = Number.isFinite(config.anchor) ? Math.min(100, Math.max(0, config.anchor)) : DEFAULT.anchor
    const desired = (height * anchor) / 100 - row.anchor
    const offset = options.follow ? desired : Math.min(0, Math.max(height - layout.height, desired))

    let backgroundDelay = this.updateBackgroundDelay(options.reason, options.delay)
    const wasScrolling = isScrollMotionEnabled(this.animation)
    const configChanged = config.animation !== this.animationConfig
    if (configChanged) {
      this.animation = resolveScrollAnimation(config.animation)
      this.animationConfig = config.animation
    }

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
      return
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
      return
    }

    const reason = driverChanged && targetUnchanged && options.reason === 'follow' ? 'resume' : options.reason
    const cascade = animation.schedule.cascade
    const needsCurrentPositions =
      !stationary && scrolling && reason === 'follow' && animation.schedule.mode === 'cascade' && (cascade.origin === 'viewport' || !cascade.bounded)
    const plan = createRowTimingPlan(animation, {
      reason,
      anchor: index,
      previousAnchor: targetUnchanged ? index : previousAnchor,
      rowCount: rows.length,
      backgroundDelay,
      timings: options.timings,
      lyricTime: options.lyricTime,
      rows,
      offset,
      viewportHeight: height,
      currentPositions: needsCurrentPositions ? this.driver.peekPositions(rows) : undefined,
    })

    if (stationary) {
      this.driver.syncConfig(rows, animation, plan)
      return
    }

    this.driver.apply(rows, offset, animation, plan)
    this.offset = offset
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
    this.delayUntil = 0
    this.animationConfig = undefined
    this.animation = DEFAULT.animation
  }

  /**
   * Releases input listeners, timers, and driver state.
   */
  dispose(rows: readonly LayoutRow[] = []) {
    this.clear(rows)
    this.input.dispose()
  }
}
