import type { LineElement } from '@root/lyric/renderer/components/line'
import type { ListModeConfigRequired } from './config'
import type { ListLayoutReason, RowTimingPlan } from './schedule'

import { buildLineVariableKey, buildRootVariableKey } from '@root/lyric/renderer/style/css'

import { DEFAULT } from './config'
import { createRowTimingPlan, resolveScrollAnimation } from './schedule'

const SCROLL_EASING = buildRootVariableKey('scroll-easing')
const LINE_ANIMATION_DURATION = buildLineVariableKey('line-animation-duration')
const LINE_ANIMATION_DELAY = buildLineVariableKey('line-animation-delay')

interface RowPosition {
  /**
   * Supplies the background expansion state used to reserve the row's logical height.
   */
  line: LineElement
  /**
   * Wrapper moved as a unit with its background vocals and annotations.
   */
  element: HTMLElement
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
  /**
   * Last transform target in CSS pixels, cached to avoid redundant writes.
   */
  renderedY?: number
  /**
   * Last inline delay in milliseconds; undefined means the row inherits the container delay.
   */
  appliedDelay?: number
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

  constructor(private readonly content: HTMLElement) {}

  private updateBackgroundDelay(reason: ListLayoutReason, delay: number): number {
    const now = performance.now()

    if (reason === 'immediate') {
      this.delayUntil = 0
    } else if (Number.isFinite(delay) && delay > 0) {
      this.delayUntil = Math.max(this.delayUntil, now + delay)
    }

    return Math.max(0, this.delayUntil - now)
  }

  private updateAnimation(plan: RowTimingPlan) {
    this.content.toggleAttribute('animatable', plan.animate)
    if (!plan.animate) {
      return
    }

    this.content.style.setProperty(SCROLL_EASING, plan.easing)
    this.content.style.setProperty(LINE_ANIMATION_DURATION, `${plan.duration}ms`)
    this.content.style.setProperty(LINE_ANIMATION_DELAY, `${plan.delay}ms`)
  }

  private updateRowDelay(row: RowPosition, delay?: number) {
    if (row.appliedDelay === delay) {
      return
    }

    if (delay === undefined) {
      row.element.style.removeProperty(LINE_ANIMATION_DELAY)
    } else {
      row.element.style.setProperty(LINE_ANIMATION_DELAY, `${delay}ms`)
    }

    row.appliedDelay = delay
  }

  private clearRowDelays() {
    for (const row of this.rows) {
      this.updateRowDelay(row)
    }
  }

  private freezePositions() {
    const view = this.content.ownerDocument.defaultView
    if (!view) {
      return
    }

    const transforms = this.rows.map((row) => view.getComputedStyle(row.element).transform)

    this.content.removeAttribute('animatable')
    this.clearRowDelays()

    for (const [index, row] of this.rows.entries()) {
      row.element.style.transform = transforms[index]!
      row.renderedY = undefined
    }
    this.offset = undefined

    // Commit the frozen positions so unchanged targets can start new transitions with only background clearance.
    void this.content.offsetHeight
  }

  private applyOffset(offset: number) {
    if (offset === this.offset) {
      return
    }

    this.offset = offset

    for (const row of this.rows) {
      const y = row.top + offset
      if (y !== row.renderedY) {
        row.element.style.transform = `translateY(${y}px)`
        row.renderedY = y
      }
    }
  }

  /**
   * Caches natural dimensions independently of background visibility.
   */
  measure(lines: readonly LineElement[]) {
    this.clearRowDelays()
    this.anchorIndex = undefined

    this.rows = lines.map((line) => {
      return {
        line,
        element: line.element,
        ...line.measure(),
        top: 0,
        anchor: 0,
      }
    })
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
    const wasScrolling = this.animation.enabled && this.animation.driver.transition.duration > 0
    const configChanged = config.animation !== this.animationConfig
    if (configChanged) {
      this.animation = resolveScrollAnimation(config.animation)
      this.animationConfig = config.animation
    }

    const animation = this.animation
    const scrolling = animation.enabled && animation.driver.transition.duration > 0
    const previousAnchor = this.anchorIndex
    this.anchorIndex = index

    if (options.reason === 'immediate' || (!scrolling && backgroundDelay === 0)) {
      this.content.removeAttribute('animatable')
      this.clearRowDelays()
      this.applyOffset(offset)
      return
    }

    if (wasScrolling && !scrolling && backgroundDelay > 0) {
      this.freezePositions()
      backgroundDelay = Math.max(0, this.delayUntil - performance.now())
    }

    const stationary = offset === this.offset
    // Status refreshes must not replace delays belonging to an in-flight target.
    if (stationary && !configChanged) {
      return
    }

    const plan = createRowTimingPlan(animation, {
      reason: options.reason,
      anchor: index,
      previousAnchor: stationary ? index : previousAnchor,
      rowCount: this.rows.length,
      backgroundDelay,
    })
    this.updateAnimation(plan)

    if (stationary) {
      if (!scrolling || animation.schedule.mode === 'uniform') {
        this.clearRowDelays()
      }
      return
    }

    for (const [rowIndex, row] of this.rows.entries()) {
      const delay = plan.rowDelays?.[rowIndex]
      this.updateRowDelay(row, delay === plan.delay ? undefined : delay)
    }

    this.applyOffset(offset)
  }

  /**
   * Clears timing and anchor history so a new lyric cannot inherit pending motion.
   */
  clear() {
    this.content.removeAttribute('animatable')
    this.clearRowDelays()

    this.rows = []
    this.height = 0
    this.offset = undefined
    this.anchorIndex = undefined

    this.delayUntil = 0
    this.animationConfig = undefined
    this.animation = DEFAULT.scroll.animation
  }
}
