import type { LineStyleTarget, LineVisualStyle } from '@root/lyric/renderer/components/line'
import type { ListScrollConfigRequired, ListScrollDriverMode } from './config'
import type { RowTimingPlan } from './schedule'

import { buildLineVariableKey, buildRootVariableKey } from '@root/lyric/renderer/style/css'

import { SpringChannel } from './spring'

const SCROLL_EASING = buildRootVariableKey('scroll-easing')
const LINE_ANIMATION_DURATION = buildLineVariableKey('line-animation-duration')
const MAX_STEP_SECONDS = 0.1
const PIXEL_VALUE_PATTERN = /^([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)(?:px)?$/i

export interface LayoutRow {
  /**
   * Wrapper moved as a unit with its background vocals and annotations.
   */
  readonly element: HTMLElement

  /**
   * Visual style target for applying non-inherited inline styles to this row.
   */
  readonly style: LineStyleTarget

  /**
   * Row start in CSS pixels within the arranged list, before the viewport offset.
   */
  readonly top: number
}

export interface ListMotionDriver {
  /**
   * Identifier matching the active `driver.mode` configuration branch.
   */
  readonly mode: ListScrollDriverMode

  /**
   * Whether the driver currently needs frame stepping from the host animation loop.
   */
  readonly isActive: boolean

  /**
   * Whether the trailing visible row tracked for motion-gated lead transitions is still moving.
   */
  isMoving(): boolean

  /**
   * Snaps every row immediately to its target position and cancels any active or delayed motion.
   */
  snap(rows: readonly LayoutRow[], offset: number): void

  /**
   * Commits target positions using the resolved animation configuration and timing plan.
   */
  apply(rows: readonly LayoutRow[], offset: number, config: ListScrollConfigRequired['animation'], plan: RowTimingPlan): void

  /**
   * Applies configuration updates when the target offset did not change.
   */
  syncConfig(rows: readonly LayoutRow[], config: ListScrollConfigRequired['animation'], plan: RowTimingPlan): void

  /**
   * Freezes in-flight motion at current visual positions before rebuilding a zero-duration background wait.
   */
  freeze(rows: readonly LayoutRow[]): void

  /**
   * Advances time-driven motion at monotonic timestamp `now` (ms) and returns whether another frame is required.
   */
  step(now: number): boolean

  /**
   * Reads each row's current visual vertical offset in CSS pixels for driver handoff.
   */
  readPositions(rows: readonly LayoutRow[]): (number | undefined)[]

  /**
   * Returns cached or in-memory vertical offsets in CSS pixels without forcing DOM layout reads.
   */
  peekPositions(rows: readonly LayoutRow[]): (number | undefined)[]

  /**
   * Initializes driver state from another driver's visual positions without jumping rows.
   */
  seedPositions(rows: readonly LayoutRow[], positions: readonly (number | undefined)[]): void

  /**
   * Clears driver-owned DOM attributes, inline delays, and active motion state.
   */
  clear(rows: readonly LayoutRow[]): void
}

interface SpringRowState {
  /**
   * Wrapper moved as a unit with its background vocals and annotations.
   */
  element: HTMLElement

  /**
   * Visual style target for applying non-inherited inline styles to this row.
   */
  style: LineStyleTarget

  /**
   * Per-row analytic spring and single-slot delayed target channel.
   */
  channel: SpringChannel
}

const formatTranslateDelay = (delay: number): string | null => {
  // Keep filter blur transitions immediate while delaying only the row's translate transition.
  return delay > 0 ? `${delay}ms, 0ms` : null
}

const parseTranslateY = (value: string): number | undefined => {
  const trimmed = value.trim()
  if (!trimmed || trimmed === 'none') {
    return 0
  }

  const parts = trimmed.split(/\s+/)
  if (parts.length === 1) {
    return PIXEL_VALUE_PATTERN.test(parts[0]!) ? 0 : undefined
  }

  const rawY = parts[1]
  if (!rawY) {
    return undefined
  }

  const match = PIXEL_VALUE_PATTERN.exec(rawY)
  if (!match) {
    return undefined
  }

  const y = Number(match[1])
  return Number.isFinite(y) ? y : undefined
}

/**
 * Drives row vertical positions via CSS `translate` transitions and non-inherited per-row inline delays.
 */
export class TransitionDriver implements ListMotionDriver {
  readonly mode = 'transition' as const
  readonly isActive = false

  private readonly motionPatch: LineVisualStyle = { translateY: 0, transitionDelay: null }
  private readonly translatePatch: LineVisualStyle = { translateY: 0 }
  private readonly delayPatch: LineVisualStyle = { transitionDelay: null }

  private animatable?: boolean
  private browsing?: boolean
  private easing?: string
  private duration?: number

  constructor(private readonly content: HTMLElement) {}

  private setAnimatable(animatable: boolean) {
    if (animatable !== this.animatable) {
      this.content.toggleAttribute('animatable', animatable)
      this.animatable = animatable
    }
  }

  private setBrowsing(browsing: boolean) {
    if (browsing !== this.browsing) {
      this.content.toggleAttribute('browse', browsing)
      this.browsing = browsing
    }
  }

  private updateAnimation(config: ListScrollConfigRequired['animation'], plan: RowTimingPlan) {
    this.setAnimatable(plan.animate)
    this.setBrowsing(plan.animate && plan.browse)
    if (!plan.animate) {
      return
    }

    const configuredDuration = plan.scrolling ? config.driver.transition.duration : 0
    if (configuredDuration !== this.duration) {
      this.content.style.setProperty(LINE_ANIMATION_DURATION, `${configuredDuration}ms`)
      this.duration = configuredDuration
    }
    if (plan.easing !== this.easing) {
      this.content.style.setProperty(SCROLL_EASING, plan.easing)
      this.easing = plan.easing
    }
  }

  private applyRowDelay(rows: readonly LayoutRow[], delay: number) {
    this.delayPatch.transitionDelay = formatTranslateDelay(delay)
    for (const row of rows) {
      row.style.updateStyle(this.delayPatch)
    }
  }

  snap(rows: readonly LayoutRow[], offset: number) {
    this.setAnimatable(false)
    this.setBrowsing(false)
    this.motionPatch.transitionDelay = null

    for (const row of rows) {
      this.motionPatch.translateY = row.top + offset
      row.style.updateStyle(this.motionPatch)
    }
  }

  apply(rows: readonly LayoutRow[], offset: number, config: ListScrollConfigRequired['animation'], plan: RowTimingPlan) {
    this.updateAnimation(config, plan)

    for (const [rowIndex, row] of rows.entries()) {
      const delay = plan.rowDelays ? plan.rowDelays[rowIndex]! : plan.delay
      this.motionPatch.translateY = row.top + offset
      this.motionPatch.transitionDelay = formatTranslateDelay(delay)
      row.style.updateStyle(this.motionPatch)
    }
  }

  syncConfig(rows: readonly LayoutRow[], config: ListScrollConfigRequired['animation'], plan: RowTimingPlan) {
    this.updateAnimation(config, plan)
    if (!plan.scrolling || config.schedule.mode === 'uniform') {
      this.applyRowDelay(rows, plan.delay)
    }
  }

  freeze(rows: readonly LayoutRow[]) {
    const positions = this.readPositions(rows)

    this.setAnimatable(false)
    this.setBrowsing(false)
    this.motionPatch.transitionDelay = null

    for (const [index, row] of rows.entries()) {
      this.motionPatch.translateY = positions[index] ?? null
      row.style.updateStyle(this.motionPatch)
    }

    // Commit the frozen positions so unchanged targets can start new transitions with only background clearance.
    void this.content.offsetHeight
  }

  step(): boolean {
    return false
  }

  isMoving(): boolean {
    return false
  }

  readPositions(rows: readonly LayoutRow[]): (number | undefined)[] {
    const view = this.content.ownerDocument.defaultView
    if (!view) {
      return rows.map((row) => row.style.renderedTranslateY)
    }

    return rows.map((row) => {
      const rendered = row.style.renderedTranslateY
      if (!row.element.style.translate && rendered === undefined) {
        return undefined
      }

      const parsed = parseTranslateY(view.getComputedStyle(row.element).translate)
      return parsed ?? rendered
    })
  }

  peekPositions(rows: readonly LayoutRow[]): (number | undefined)[] {
    return rows.map((row) => row.style.renderedTranslateY)
  }

  seedPositions(rows: readonly LayoutRow[], positions: readonly (number | undefined)[]) {
    let seeded = false
    for (const [index, row] of rows.entries()) {
      const y = positions[index]
      if (y === undefined || !Number.isFinite(y)) {
        continue
      }

      this.translatePatch.translateY = y
      row.style.updateStyle(this.translatePatch)
      seeded = true
    }

    if (seeded) {
      // Flush the starting offsets before enabling CSS transitions so mid-flight rows animate cleanly.
      void this.content.offsetHeight
    }
  }

  clear(rows: readonly LayoutRow[]) {
    this.setAnimatable(false)
    this.setBrowsing(false)
    this.content.style.removeProperty(SCROLL_EASING)
    this.content.style.removeProperty(LINE_ANIMATION_DURATION)
    this.easing = undefined
    this.duration = undefined
    this.applyRowDelay(rows, 0)
  }
}

/**
 * Drives row vertical positions via per-row analytic springs stepped through the host animation loop.
 */
export class SpringDriver implements ListMotionDriver {
  readonly mode = 'spring' as const

  private readonly translatePatch: LineVisualStyle = { translateY: 0, promoting: false }
  private readonly clearPromotePatch: LineVisualStyle = { promoting: false }
  private rows: SpringRowState[] = []
  private blocker?: SpringRowState
  private lastTime?: number
  private active = false

  constructor(
    private readonly content: HTMLElement,
    private readonly requestFrame: () => void,
  ) {}

  get isActive(): boolean {
    return this.active
  }

  isMoving(): boolean {
    return this.blocker !== undefined && this.blocker.channel.isActive
  }

  private now(): number {
    return this.content.ownerDocument.defaultView?.performance.now() ?? performance.now()
  }

  private writePosition(state: SpringRowState) {
    this.translatePatch.translateY = state.channel.position
    this.translatePatch.promoting = state.channel.isActive
    state.style.updateStyle(this.translatePatch)
  }

  private syncRows(rows: readonly LayoutRow[], fallbackOffset?: number) {
    if (this.rows.length === rows.length && this.rows.every((state, index) => state.element === rows[index]!.element)) {
      return
    }

    const existing = new Map<HTMLElement, SpringRowState>()
    for (const state of this.rows) {
      existing.set(state.element, state)
    }

    this.rows = rows.map((row) => {
      const current = existing.get(row.element)
      if (current) {
        return current
      }

      const initial = fallbackOffset !== undefined ? row.top + fallbackOffset : 0
      return {
        element: row.element,
        style: row.style,
        channel: new SpringChannel(initial),
      }
    })
  }

  private advanceTo(now: number): boolean {
    if (!this.active) {
      this.lastTime = undefined
      return false
    }

    // Clamp single-frame delta so returning from a background tab does not produce a large jump.
    const dt = this.lastTime === undefined || now < this.lastTime ? 0 : Math.min(MAX_STEP_SECONDS, (now - this.lastTime) / 1000)
    this.lastTime = now

    let hasActive = false
    for (const state of this.rows) {
      if (!state.channel.isActive) {
        continue
      }

      const stillActive = state.channel.step(dt)
      this.writePosition(state)
      hasActive ||= stillActive
    }

    this.active = hasActive
    if (!hasActive) {
      this.blocker = undefined
      this.lastTime = undefined
    } else if (this.blocker && !this.blocker.channel.isActive) {
      this.blocker = undefined
    }

    return hasActive
  }

  snap(rows: readonly LayoutRow[], offset: number) {
    this.syncRows(rows, offset)

    for (const [index, row] of rows.entries()) {
      const state = this.rows[index]!
      state.channel.snap(row.top + offset)
      this.writePosition(state)
    }

    this.blocker = undefined
    this.active = false
    this.lastTime = undefined
  }

  apply(rows: readonly LayoutRow[], offset: number, _config: ListScrollConfigRequired['animation'], plan: RowTimingPlan) {
    const now = this.now()
    if (this.active) {
      this.advanceTo(now)
    }

    this.syncRows(rows, offset)

    let hasActive = false
    for (const [index, row] of rows.entries()) {
      const state = this.rows[index]!
      const targetY = row.top + offset
      const delay = plan.rowDelays ? plan.rowDelays[index]! : plan.delay

      if (plan.scrolling) {
        if (plan.retarget === 'batch' && plan.batchDuration !== undefined) {
          state.channel.setBatchTarget(targetY, delay, plan.batchDuration, plan.response, plan.dampingRatio)
        } else {
          state.channel.setTarget(targetY, delay, plan.response, plan.dampingRatio)
        }
      } else {
        state.channel.scheduleSnap(targetY, delay)
      }

      this.writePosition(state)
      hasActive ||= state.channel.isActive
    }

    this.blocker = plan.blockerIndex !== undefined ? this.rows[plan.blockerIndex] : undefined
    if (this.blocker && !this.blocker.channel.isActive) {
      this.blocker = undefined
    }

    this.active = hasActive
    if (hasActive) {
      this.lastTime = now
      this.requestFrame()
    } else {
      this.lastTime = undefined
    }
  }

  syncConfig(rows: readonly LayoutRow[], _config: ListScrollConfigRequired['animation'], plan: RowTimingPlan) {
    if (!this.active) {
      return
    }

    const now = this.now()
    this.advanceTo(now)
    this.syncRows(rows)

    let hasActive = false
    for (const state of this.rows) {
      if (plan.scrolling) {
        state.channel.updateParameters(plan.response, plan.dampingRatio, true)
        this.writePosition(state)
      }
      hasActive ||= state.channel.isActive
    }

    this.active = hasActive
    if (hasActive) {
      this.lastTime = now
      this.requestFrame()
    } else {
      this.lastTime = undefined
    }
  }

  freeze(rows: readonly LayoutRow[]) {
    if (this.active) {
      this.advanceTo(this.now())
    }

    this.syncRows(rows)
    for (const state of this.rows) {
      state.channel.freeze()
      this.writePosition(state)
    }

    this.blocker = undefined
    this.active = false
    this.lastTime = undefined
  }

  step(now: number): boolean {
    return this.advanceTo(now)
  }

  readPositions(rows: readonly LayoutRow[]): (number | undefined)[] {
    if (this.active) {
      this.advanceTo(this.now())
    }

    return this.peekPositions(rows)
  }

  peekPositions(rows: readonly LayoutRow[]): (number | undefined)[] {
    if (this.rows.length === rows.length && this.rows.every((state, index) => state.element === rows[index]!.element)) {
      return this.rows.map((state) => state.channel.position)
    }

    const existing = new Map<HTMLElement, SpringRowState>()
    for (const state of this.rows) {
      existing.set(state.element, state)
    }

    return rows.map((row) => existing.get(row.element)?.channel.position)
  }

  seedPositions(rows: readonly LayoutRow[], positions: readonly (number | undefined)[]) {
    this.rows = []
    for (const [index, row] of rows.entries()) {
      const seeded = positions[index]
      if (seeded === undefined || !Number.isFinite(seeded)) {
        continue
      }

      const state: SpringRowState = {
        element: row.element,
        style: row.style,
        channel: new SpringChannel(seeded),
      }
      this.writePosition(state)
      this.rows.push(state)
    }

    this.blocker = undefined
    this.active = false
    this.lastTime = undefined
  }

  clear(rows: readonly LayoutRow[]) {
    for (const row of rows) {
      row.style.updateStyle(this.clearPromotePatch)
    }

    this.rows = []
    this.blocker = undefined
    this.active = false
    this.lastTime = undefined
  }
}

/**
 * Creates the motion driver matching the normalized driver mode.
 */
export const createListMotionDriver = (mode: ListScrollDriverMode, content: HTMLElement, requestFrame: () => void): ListMotionDriver => {
  if (mode === 'spring') {
    return new SpringDriver(content, requestFrame)
  }

  return new TransitionDriver(content)
}
