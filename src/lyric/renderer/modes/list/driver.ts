import type { ListModeConfigRequired, ListScrollDriverMode } from './config'
import type { RowTimingPlan } from './schedule'

import { buildLineVariableKey, buildRootVariableKey } from '@root/lyric/renderer/style/css'

import { SpringChannel } from './spring'

const SCROLL_EASING = buildRootVariableKey('scroll-easing')
const LINE_ANIMATION_DURATION = buildLineVariableKey('line-animation-duration')
const LINE_ANIMATION_DELAY = buildLineVariableKey('line-animation-delay')
const MAX_STEP_SECONDS = 0.1

export interface LayoutRow {
  /**
   * Wrapper moved as a unit with its background vocals and annotations.
   */
  readonly element: HTMLElement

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
   * Snaps every row immediately to its target position and cancels any active or delayed motion.
   */
  snap(rows: readonly LayoutRow[], offset: number): void

  /**
   * Commits target positions using the resolved animation configuration and timing plan.
   */
  apply(rows: readonly LayoutRow[], offset: number, config: ListModeConfigRequired['scroll']['animation'], plan: RowTimingPlan): void

  /**
   * Applies configuration updates when the target offset did not change.
   */
  syncConfig(rows: readonly LayoutRow[], config: ListModeConfigRequired['scroll']['animation'], plan: RowTimingPlan): void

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
   * Initializes driver state from another driver's visual positions without jumping rows.
   */
  seedPositions(rows: readonly LayoutRow[], positions: readonly (number | undefined)[]): void

  /**
   * Clears driver-owned DOM attributes, inline delays, and active motion state.
   */
  clear(rows: readonly LayoutRow[]): void
}

interface TransitionRowState {
  /**
   * Last transform target in CSS pixels, cached to avoid redundant writes.
   */
  renderedY?: number

  /**
   * Last inline delay in milliseconds; undefined means the row inherits the container delay.
   */
  appliedDelay?: number
}

interface SpringRowState {
  /**
   * Wrapper moved as a unit with its background vocals and annotations.
   */
  element: HTMLElement

  /**
   * Per-row analytic spring and single-slot delayed target channel.
   */
  channel: SpringChannel

  /**
   * Last transform position in CSS pixels, cached to avoid redundant writes.
   */
  renderedY?: number
}

const parseTranslateY = (transform: string): number | undefined => {
  if (!transform || transform === 'none') {
    return 0
  }

  const matrix3d = /^matrix3d\((.+)\)$/.exec(transform)
  if (matrix3d) {
    const values = matrix3d[1]!.split(',')
    const y = Number(values[13])
    return Number.isFinite(y) ? y : undefined
  }

  const matrix = /^matrix\((.+)\)$/.exec(transform)
  if (matrix) {
    const values = matrix[1]!.split(',')
    const y = Number(values[5])
    return Number.isFinite(y) ? y : undefined
  }

  const translateY = /^translateY\((.+?)(?:px)?\)$/.exec(transform)
  if (translateY) {
    const y = Number(translateY[1])
    return Number.isFinite(y) ? y : undefined
  }

  return undefined
}

/**
 * Drives row vertical positions via CSS `transform` transitions and per-row delay variables.
 */
export class TransitionDriver implements ListMotionDriver {
  readonly mode = 'transition' as const

  private readonly states = new Map<HTMLElement, TransitionRowState>()

  constructor(private readonly content: HTMLElement) {}

  private getState(element: HTMLElement): TransitionRowState {
    let state = this.states.get(element)
    if (!state) {
      state = {}
      this.states.set(element, state)
    }

    return state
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

  private updateRowDelay(element: HTMLElement, delay?: number) {
    const state = this.getState(element)
    if (state.appliedDelay === delay) {
      return
    }

    if (delay === undefined) {
      element.style.removeProperty(LINE_ANIMATION_DELAY)
    } else {
      element.style.setProperty(LINE_ANIMATION_DELAY, `${delay}ms`)
    }

    state.appliedDelay = delay
  }

  private clearRowDelays(rows: readonly LayoutRow[]) {
    for (const row of rows) {
      this.updateRowDelay(row.element)
    }
  }

  private writeOffset(rows: readonly LayoutRow[], offset: number) {
    for (const row of rows) {
      const state = this.getState(row.element)
      const y = row.top + offset
      if (y !== state.renderedY) {
        row.element.style.transform = `translateY(${y}px)`
        state.renderedY = y
      }
    }
  }

  snap(rows: readonly LayoutRow[], offset: number) {
    this.content.removeAttribute('animatable')
    this.clearRowDelays(rows)
    this.writeOffset(rows, offset)
  }

  apply(rows: readonly LayoutRow[], offset: number, _config: ListModeConfigRequired['scroll']['animation'], plan: RowTimingPlan) {
    this.updateAnimation(plan)

    for (const [rowIndex, row] of rows.entries()) {
      const delay = plan.rowDelays?.[rowIndex]
      this.updateRowDelay(row.element, delay === plan.delay ? undefined : delay)
    }

    this.writeOffset(rows, offset)
  }

  syncConfig(rows: readonly LayoutRow[], config: ListModeConfigRequired['scroll']['animation'], plan: RowTimingPlan) {
    this.updateAnimation(plan)
    if (!plan.scrolling || config.schedule.mode === 'uniform') {
      this.clearRowDelays(rows)
    }
  }

  freeze(rows: readonly LayoutRow[]) {
    const view = this.content.ownerDocument.defaultView
    if (!view) {
      return
    }

    const transforms = rows.map((row) => view.getComputedStyle(row.element).transform)

    this.content.removeAttribute('animatable')
    this.clearRowDelays(rows)

    for (const [index, row] of rows.entries()) {
      row.element.style.transform = transforms[index]!
      this.getState(row.element).renderedY = undefined
    }

    // Commit the frozen positions so unchanged targets can start new transitions with only background clearance.
    void this.content.offsetHeight
  }

  step(): boolean {
    return false
  }

  readPositions(rows: readonly LayoutRow[]): (number | undefined)[] {
    const view = this.content.ownerDocument.defaultView
    if (!view) {
      return rows.map((row) => this.states.get(row.element)?.renderedY)
    }

    return rows.map((row) => {
      const state = this.states.get(row.element)
      if (!row.element.style.transform && state?.renderedY === undefined) {
        return undefined
      }

      const parsed = parseTranslateY(view.getComputedStyle(row.element).transform)
      return parsed ?? state?.renderedY
    })
  }

  seedPositions(rows: readonly LayoutRow[], positions: readonly (number | undefined)[]) {
    let seeded = false
    for (const [index, row] of rows.entries()) {
      const y = positions[index]
      if (y === undefined || !Number.isFinite(y)) {
        continue
      }

      row.element.style.transform = `translateY(${y}px)`
      this.getState(row.element).renderedY = y
      seeded = true
    }

    if (seeded) {
      // Flush the starting transforms before enabling CSS transitions so mid-flight rows animate cleanly.
      void this.content.offsetHeight
    }
  }

  clear(rows: readonly LayoutRow[]) {
    this.content.removeAttribute('animatable')
    this.content.style.removeProperty(SCROLL_EASING)
    this.content.style.removeProperty(LINE_ANIMATION_DURATION)
    this.content.style.removeProperty(LINE_ANIMATION_DELAY)
    this.clearRowDelays(rows)
    this.states.clear()
  }
}

/**
 * Drives row vertical positions via per-row analytic springs stepped through the host animation loop.
 */
export class SpringDriver implements ListMotionDriver {
  readonly mode = 'spring' as const

  private rows: SpringRowState[] = []
  private lastTime?: number
  private active = false

  constructor(
    private readonly content: HTMLElement,
    private readonly requestFrame: () => void,
  ) {}

  private now(): number {
    return this.content.ownerDocument.defaultView?.performance.now() ?? performance.now()
  }

  private writePosition(state: SpringRowState) {
    const y = state.channel.position
    if (state.renderedY !== y) {
      state.element.style.transform = `translateY(${y}px)`
      state.renderedY = y
    }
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
      this.lastTime = undefined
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

    this.active = false
    this.lastTime = undefined
  }

  apply(rows: readonly LayoutRow[], offset: number, _config: ListModeConfigRequired['scroll']['animation'], plan: RowTimingPlan) {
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
        state.channel.setTarget(targetY, delay, plan.response, plan.dampingRatio)
      } else {
        state.channel.scheduleSnap(targetY, delay)
      }

      this.writePosition(state)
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

  syncConfig(rows: readonly LayoutRow[], _config: ListModeConfigRequired['scroll']['animation'], plan: RowTimingPlan) {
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
        channel: new SpringChannel(seeded),
      }
      this.writePosition(state)
      this.rows.push(state)
    }

    this.active = false
    this.lastTime = undefined
  }

  clear() {
    this.rows = []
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
