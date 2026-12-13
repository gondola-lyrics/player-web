import type { LineElement } from '@root/lyric/renderer/components/line'
import type { ListModeConfigRequired, ListScrollDriverMode } from './config'
import type { LayoutRow, ListMotionDriver } from './driver'
import type { ListLayoutReason } from './schedule'

import { DEFAULT } from './config'
import { createListMotionDriver } from './driver'
import { createRowTimingPlan, isScrollMotionEnabled, resolveScrollAnimation } from './schedule'

interface RowPosition extends LayoutRow {
  /**
   * Supplies the background expansion state used to reserve the row's logical height.
   */
  line: LineElement

  /**
   * Natural height in CSS pixels with all background space included.
   */
  height: number

  /**
   * CSS pixels removed from the row's footprint while its background is collapsed.
   */
  backgroundHeight: number

  /**
   * Main text or interlude center in CSS pixels relative to the row's top.
   */
  anchorY: number

  /**
   * Row start in CSS pixels within the arranged list, before the viewport offset.
   */
  top: number

  /**
   * Main text or interlude center in CSS pixels within the arranged list.
   */
  anchor: number
}

interface PositionOptions {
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
}

export class ListLayout {
  private rows: RowPosition[] = []
  private height = 0
  private offset: number | undefined
  private anchorIndex?: number

  private delayUntil = 0
  private animationConfig?: ListModeConfigRequired['scroll']['animation']
  private animation = DEFAULT.scroll.animation
  private driver: ListMotionDriver

  constructor(
    private readonly content: HTMLElement,
    private readonly requestFrame: () => void,
  ) {
    this.driver = createListMotionDriver(DEFAULT.scroll.animation.driver.mode, content, requestFrame)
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

  private switchDriver(mode: ListScrollDriverMode, preservePositions: boolean) {
    if (preservePositions && this.rows.length > 0) {
      const positions = this.driver.readPositions(this.rows)
      this.driver.clear(this.rows)
      this.driver = createListMotionDriver(mode, this.content, this.requestFrame)
      this.driver.seedPositions(this.rows, positions)
      return
    }

    this.driver.clear(this.rows)
    this.driver = createListMotionDriver(mode, this.content, this.requestFrame)
  }

  /**
   * Caches natural dimensions independently of background visibility.
   */
  measure(lines: readonly LineElement[]) {
    // Read all row dimensions before clearing driver attributes so callers can finish the read phase cleanly.
    const rows = lines.map((line) => {
      return {
        line,
        element: line.element,
        ...line.measure(),
        top: 0,
        anchor: 0,
      }
    })

    this.driver.clear(this.rows)
    this.anchorIndex = undefined
    this.offset = undefined
    this.rows = rows
  }

  /**
   * Repositions rows from cached dimensions without measuring text during background transitions.
   */
  arrange(gap: number) {
    let top = 0

    for (const row of this.rows) {
      row.top = top
      row.anchor = top + row.anchorY
      top += row.height - (row.line.backgroundExpanded ? 0 : row.backgroundHeight) + gap
    }

    this.height = Math.max(0, top - gap)

    // Backgrounds can move later rows while the selected row's anchor stays unchanged.
    this.offset = undefined
  }

  /**
   * Aligns the selected row with the viewport anchor and clamps to the content edges with following disabled.
   */
  position(index: number, height: number, config: ListModeConfigRequired['scroll'], options: PositionOptions) {
    const row = this.rows[index]
    if (!row || height <= 0) {
      return
    }

    const anchor = Number.isFinite(config.anchor) ? Math.min(100, Math.max(0, config.anchor)) : DEFAULT.scroll.anchor
    const desired = (height * anchor) / 100 - row.anchor
    const offset = options.follow ? desired : Math.min(0, Math.max(height - this.height, desired))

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
        this.switchDriver(animation.driver.mode, false)
      }
      this.driver.snap(this.rows, offset)
      this.offset = offset
      return
    }

    const targetUnchanged = offset === this.offset
    if (driverChanged) {
      this.switchDriver(animation.driver.mode, true)
      this.offset = undefined
      backgroundDelay = Math.max(0, this.delayUntil - this.now())
    } else if (wasScrolling && !scrolling && backgroundDelay > 0) {
      this.driver.freeze(this.rows)
      this.offset = undefined
      backgroundDelay = Math.max(0, this.delayUntil - this.now())
    }

    const stationary = offset === this.offset
    // Status refreshes must not replace delays or active springs belonging to an in-flight target.
    if (stationary && !configChanged) {
      return
    }

    const reason = driverChanged && targetUnchanged && options.reason === 'follow' ? 'resume' : options.reason
    const plan = createRowTimingPlan(animation, {
      reason,
      anchor: index,
      previousAnchor: targetUnchanged ? index : previousAnchor,
      rowCount: this.rows.length,
      backgroundDelay,
    })

    if (stationary) {
      this.driver.syncConfig(this.rows, animation, plan)
      return
    }

    this.driver.apply(this.rows, offset, animation, plan)
    this.offset = offset
  }

  /**
   * Advances time-driven scroll motion at monotonic timestamp `now` (ms) and returns whether another frame is required.
   */
  step(now: number): boolean {
    return this.driver.step(now)
  }

  /**
   * Clears timing, driver state, and anchor history so a new lyric cannot inherit pending motion.
   */
  clear() {
    this.driver.clear(this.rows)

    this.rows = []
    this.height = 0
    this.offset = undefined
    this.anchorIndex = undefined

    this.delayUntil = 0
    this.animationConfig = undefined
    this.animation = DEFAULT.scroll.animation
  }
}
