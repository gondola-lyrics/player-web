import type { TimeRange } from '@gondola-lyrics/model/common'
import type { TimeCue } from '@root/lyric/renderer/timeline'
import type { InterludeConfigRequired } from './config'

import { buildClassName, buildLineVariableKey } from '@root/lyric/renderer/style/css'

import { InterludeIndicator } from './animation'
import { resolveInterludeConfig } from './config'

const DOT_DIR_VARIABLE = buildLineVariableKey('line-interlude-dot-dir')
const DOT_INDEX_VARIABLE = buildLineVariableKey('line-interlude-dot-index')
const DOT_REVERSE_INDEX_VARIABLE = buildLineVariableKey('line-interlude-dot-reverse-index')

const isTimelineConfigEqual = (previous: InterludeConfigRequired, next: InterludeConfigRequired): boolean => {
  return (
    previous.dot.count === next.dot.count &&
    previous.dot.opacity.idle === next.dot.opacity.idle &&
    previous.dot.opacity.active === next.dot.opacity.active &&
    previous.animation.enabled === next.animation.enabled &&
    previous.animation.delay === next.animation.delay &&
    previous.animation.enter.duration === next.animation.enter.duration &&
    previous.animation.enter.step === next.animation.enter.step &&
    previous.animation.enter.hold === next.animation.enter.hold &&
    previous.animation.pulse.enabled === next.animation.pulse.enabled &&
    previous.animation.pulse.scale === next.animation.pulse.scale &&
    previous.animation.pulse.period === next.animation.pulse.period &&
    previous.animation.exit.enabled === next.animation.exit.enabled &&
    previous.animation.exit.lead === next.animation.exit.lead &&
    previous.animation.exit.swell === next.animation.exit.swell &&
    previous.animation.exit.shrink === next.animation.exit.shrink &&
    previous.animation.exit.fade === next.animation.exit.fade &&
    previous.animation.exit.scale === next.animation.exit.scale
  )
}

export class InterludeElement {
  private readonly dots: HTMLSpanElement[] = []
  private readonly renderedAlpha: number[] = []
  private renderedScale?: number
  private config: InterludeConfigRequired
  private indicator?: InterludeIndicator
  private cue?: TimeCue
  private expanded?: boolean
  private active = false
  private reducedMotion = false
  private lyricTime = -Infinity
  private playing = false
  private outroFaded = false
  private pendingTimeChange = false

  constructor(
    readonly element: HTMLDivElement,
    private readonly range: TimeRange | undefined,
    config: InterludeConfigRequired,
    private readonly onOutroFade: () => void,
  ) {
    this.config = resolveInterludeConfig(config)
    this.rebuildDots()
    this.initIndicator()
  }

  private rebuildDots() {
    const count = this.config.dot.count
    const document = this.element.ownerDocument
    const mid = (count - 1) / 2

    this.element.replaceChildren()
    this.dots.length = 0
    this.renderedAlpha.length = 0
    this.renderedScale = undefined

    for (let index = 0; index < count; index++) {
      const dot = document.createElement('span')
      dot.className = buildClassName('interlude-dot')
      const dir = mid > 0 ? (mid - index) / mid : 0
      dot.style.setProperty(DOT_DIR_VARIABLE, String(dir))
      dot.style.setProperty(DOT_INDEX_VARIABLE, String(index))
      dot.style.setProperty(DOT_REVERSE_INDEX_VARIABLE, String(count - 1 - index))
      this.dots.push(dot)
      this.renderedAlpha.push(-1)
      this.element.appendChild(dot)
    }
  }

  private syncCue() {
    this.cue = undefined
    const indicator = this.indicator
    if (!indicator || !indicator.hasWindow) {
      return
    }

    this.cue = {
      range: { start: indicator.effectiveStart, end: indicator.effectiveEnd },
      update: (lyricTime, playing, now) => {
        this.lyricTime = lyricTime
        this.playing = playing
        return this.step(now, false)
      },
    }
  }

  private initIndicator() {
    this.outroFaded = false
    if (this.range?.end === undefined || this.range.end <= this.range.start) {
      this.indicator = undefined
      this.cue = undefined
      return
    }

    this.indicator = new InterludeIndicator(this.range.start, this.range.end, this.config)
    this.syncCue()
  }

  private writeDots(alpha: readonly number[], scale: number) {
    const scaleChanged = scale !== this.renderedScale
    const scaleText = scale === 1 ? '' : String(scale)

    for (let index = 0; index < this.dots.length; index++) {
      const dot = this.dots[index]!
      const nextAlpha = alpha[index] ?? 0
      if (nextAlpha !== this.renderedAlpha[index]) {
        this.renderedAlpha[index] = nextAlpha
        dot.style.opacity = String(nextAlpha)
      }

      if (scaleChanged) {
        dot.style.scale = scaleText
      }
    }

    if (scaleChanged) {
      this.renderedScale = scale
    }
  }

  private writeUniform(opacity: number) {
    const scaleChanged = this.renderedScale !== 1
    for (let index = 0; index < this.dots.length; index++) {
      const dot = this.dots[index]!
      if (opacity !== this.renderedAlpha[index]) {
        this.renderedAlpha[index] = opacity
        dot.style.opacity = String(opacity)
      }

      if (scaleChanged) {
        dot.style.scale = ''
      }
    }

    if (scaleChanged) {
      this.renderedScale = 1
    }
  }

  private step(now: number, timeChanged: boolean): boolean {
    if (this.expanded === false) {
      // Keep `outroFaded` intact while collapsed inside the active window so the row stays collapsed until deactivated or sought.
      this.indicator?.reset()
      return false
    }

    const { dot, animation } = this.config
    const animated = animation.enabled && !this.reducedMotion && this.indicator?.hasWindow === true
    if (!animated) {
      this.indicator?.reset()
      this.outroFaded = false
      this.writeUniform(this.active ? dot.opacity.active : dot.opacity.idle)
      return false
    }

    const indicator = this.indicator!
    const needsFrame = indicator.update(this.lyricTime, this.playing, now, timeChanged)
    const frame = indicator.frame()
    if (frame) {
      this.writeDots(frame.alpha, frame.scale)
    } else if (this.config.collapse) {
      // Keep collapsible dots hidden while awaiting start delay or expanded early for lead scroll.
      this.writeUniform(0)
    } else {
      this.writeUniform(dot.opacity.idle)
    }

    const faded = indicator.isOutroFaded
    if (faded !== this.outroFaded) {
      this.outroFaded = faded
      if (faded) {
        this.onOutroFade()
      }
    }

    return needsFrame
  }

  /**
   * Timeline cue driving frame updates strictly while playback is inside the interlude window.
   */
  get timeCues(): TimeCue[] {
    return this.cue ? [this.cue] : []
  }

  /**
   * Whether the list currently reserves this interlude row's natural vertical footprint.
   */
  get isExpanded(): boolean {
    return this.expanded !== false
  }

  /**
   * Whether the exit animation has faded all dots completely to zero opacity.
   */
  get isOutroFaded(): boolean {
    return this.outroFaded
  }

  /**
   * Updates interlude configuration and reports whether layout measurement or timeline cues changed.
   */
  updateConfig(config: InterludeConfigRequired, reducedMotion: boolean): { layout: boolean; timeCues: boolean } {
    const resolved = resolveInterludeConfig(config)
    const previous = this.config
    const countChanged = resolved.dot.count !== previous.dot.count
    const timelineChanged = !isTimelineConfigEqual(previous, resolved)
    const motionChanged = reducedMotion !== this.reducedMotion

    this.config = resolved
    this.reducedMotion = reducedMotion

    if (countChanged) {
      this.rebuildDots()
    }

    if (timelineChanged && this.indicator) {
      this.outroFaded = false
      this.indicator.updateConfig(resolved)
      this.syncCue()
    }

    if (countChanged || timelineChanged || motionChanged) {
      const now = this.element.ownerDocument.defaultView?.performance.now() ?? performance.now()
      this.step(now, true)
    }

    return { layout: countChanged, timeCues: timelineChanged || motionChanged }
  }

  /**
   * Synchronizes active state and clock jumps from the owning line element.
   */
  updateState(active: boolean, lyricTime: number, playing: boolean, timeChanged = false) {
    this.active = active
    this.lyricTime = lyricTime
    this.playing = playing

    if (!active || timeChanged) {
      this.outroFaded = false
    }

    // Preserve a seek into a collapsed active interlude until the list expands the row in the same frame.
    this.pendingTimeChange = this.expanded === false && active && timeChanged

    const now = this.element.ownerDocument.defaultView?.performance.now() ?? performance.now()
    this.step(now, timeChanged)
  }

  /**
   * Updates collapsed visibility without mutating natural row dimensions.
   * Returns whether the list must re-arrange row positions.
   */
  updateCollapse(expanded: boolean): boolean {
    if (expanded === this.expanded) {
      return false
    }

    this.expanded = expanded
    this.element.toggleAttribute('expanded', expanded)
    this.element.inert = !expanded
    this.element.setAttribute('aria-hidden', String(!expanded))

    const timeChanged = expanded ? this.pendingTimeChange : true
    this.pendingTimeChange = false

    const now = this.element.ownerDocument.defaultView?.performance.now() ?? performance.now()
    this.step(now, timeChanged)
    return true
  }

  /**
   * Releases dot DOM nodes and resets indicator state.
   */
  dispose() {
    this.indicator?.reset()
    this.indicator = undefined
    this.cue = undefined
    this.pendingTimeChange = false
    this.dots.length = 0
    this.renderedAlpha.length = 0
    this.element.replaceChildren()
  }
}
