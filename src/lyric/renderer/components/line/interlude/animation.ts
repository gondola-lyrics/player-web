import type { InterludeConfigRequired } from './config'

import { resolveInterludeConfig } from './config'
import { Tween, easeBezier, linearEasing, quadInOutEasing } from './tween'

// Caps per-frame delta in milliseconds so returning from a background tab does not skip entire phases.
const MAX_FRAME_DT_MS = 100

// Fallback step and trailing fade headroom (capped proportionally for short steps) for progressive dot lighting.
const FALLBACK_PROGRESS_STEP_MS = 300
const MAX_PROGRESS_FADE_MARGIN_MS = 100
const PROGRESS_FADE_MARGIN_RATIO = 0.3

// Breathing half-period rest buffer (capped at 20% of the half-period so fast custom periods remain animated).
const MAX_PULSE_MARGIN_MS = 400
const PULSE_MARGIN_RATIO = 0.2

// Backward jump threshold in milliseconds that rebuilds enter state if playback rewinds without an explicit seek flag.
const REWIND_RESET_THRESHOLD_MS = 2000

// Maximum share of a short interlude window consumed by start delay or exit lead so brief gaps stay visible.
const SHORT_DELAY_CAP_RATIO = 0.2
const SHORT_EXIT_LEAD_CAP_RATIO = 0.8

const clamp01 = (value: number): number => {
  return Math.min(1, Math.max(0, value))
}

export interface InterludeIndicatorFrame {
  /**
   * Quantized 8-bit opacity for each dot in display order.
   */
  readonly alpha: readonly number[]

  /**
   * Shared scale factor applied around each dot's aligned pivot.
   */
  readonly scale: number
}

/**
 * Pure time-driven state machine for multi-phase interlude dot animations:
 * staggered fade-in, progressive dot illumination, integer-cycle breathing pulse, and exit swell/shrink/fade.
 */
export class InterludeIndicator {
  private readonly rawStart: number
  private readonly rawEnd: number
  private readonly outputAlpha: number[] = []
  private readonly outputFrame: { alpha: readonly number[]; scale: number }
  private config: InterludeConfigRequired
  private start = 0
  private end = 0
  private exitLead = 0
  private halfPeriod = 0
  private step = FALLBACK_PROGRESS_STEP_MS
  private initialized = false
  private lastLyricTime = 0
  private lastFrameNow?: number
  private litCount = 0
  private exiting = false
  private exitStartScale = 1
  private visible = false
  private alpha: number[] = []
  private targets: number[] = []
  private enter: Tween[] = []
  private progress = new Tween()
  private progressIndex = -1
  private pulse = new Tween()
  private exitSwell = new Tween()
  private exitFade = new Tween()
  private exitShrink = new Tween()

  constructor(rawStart: number, rawEnd: number, config: InterludeConfigRequired) {
    this.rawStart = Number.isFinite(rawStart) ? Math.max(0, rawStart) : 0
    this.rawEnd = Number.isFinite(rawEnd) ? Math.max(0, rawEnd) : 0
    this.config = resolveInterludeConfig(config)
    this.outputFrame = { alpha: this.outputAlpha, scale: 1 }
    this.computeSchedule()
    this.reset()
  }

  private computeSchedule() {
    const { dot, animation } = this.config
    const span = Math.max(0, this.rawEnd - this.rawStart)
    const effectiveDelay = span > 0 && this.rawStart + animation.delay >= this.rawEnd ? span * SHORT_DELAY_CAP_RATIO : animation.delay
    this.start = Math.max(0, this.rawStart + effectiveDelay)
    this.end = Math.max(0, this.rawEnd)

    const window = Math.max(0, this.end - this.start)
    if (animation.exit.enabled && window > 0) {
      this.exitLead = animation.exit.lead >= window ? window * SHORT_EXIT_LEAD_CAP_RATIO : animation.exit.lead
    } else {
      this.exitLead = 0
    }

    const available = window - this.exitLead
    if (animation.pulse.enabled && available > 0) {
      const cycles = Math.max(1, Math.floor(available / animation.pulse.period))
      this.halfPeriod = (available / cycles) * 0.5
    } else {
      this.halfPeriod = 0
    }

    const body = available - animation.enter.hold
    this.step = available > 0 && body > 0 ? body / dot.count : FALLBACK_PROGRESS_STEP_MS
  }

  private resolveDotCount(lyricTime: number): number {
    const threshold = this.start + this.config.animation.enter.hold
    if (lyricTime <= threshold) {
      return 0
    }

    return Math.min(Math.trunc((lyricTime - threshold) / Math.max(1e-6, this.step)) + 1, this.config.dot.count)
  }

  private currentPulseScale(): number {
    const { pulse } = this.config.animation
    return pulse.enabled ? 1 + this.pulse.eased() * (pulse.scale - 1) : 1
  }

  private progressFadeDuration(): number {
    const fadeMargin = Math.min(MAX_PROGRESS_FADE_MARGIN_MS, this.step * PROGRESS_FADE_MARGIN_RATIO)
    return Math.max(0, this.step - fadeMargin)
  }

  private createPulse(): Tween {
    const { pulse } = this.config.animation
    const pulseMargin = Math.min(MAX_PULSE_MARGIN_MS, this.halfPeriod * PULSE_MARGIN_RATIO)
    const pulseDuration = this.halfPeriod - pulseMargin
    if (pulse.enabled && pulse.scale !== 1 && pulseDuration > 0) {
      const tween = new Tween({
        duration: pulseDuration,
        delay: pulseMargin * 0.5,
        easing: quadInOutEasing,
        autoReverse: true,
        repeat: true,
      })
      tween.start()
      return tween
    }

    return new Tween()
  }

  private startExit() {
    const { exit } = this.config.animation
    this.exiting = true
    this.exitStartScale = this.currentPulseScale()
    this.exitSwell = new Tween({ duration: exit.swell, easing: easeBezier })
    this.exitFade = new Tween({ duration: exit.fade, delay: exit.swell, easing: quadInOutEasing })
    this.exitShrink = new Tween({ duration: exit.shrink, delay: exit.swell, easing: quadInOutEasing })
    this.exitSwell.start()
    this.exitFade.start()
    this.exitShrink.start()
  }

  private clearExit() {
    this.exiting = false
    this.exitStartScale = 1
    this.exitSwell = new Tween()
    this.exitFade = new Tween()
    this.exitShrink = new Tween()
  }

  private syncDotsToTime(lyricTime: number, playing: boolean) {
    const { dot, animation } = this.config
    const idle = dot.opacity.idle
    const active = dot.opacity.active
    const threshold = this.start + animation.enter.hold
    const fadeDuration = this.progressFadeDuration()
    const lit = this.resolveDotCount(lyricTime)

    // Clear any active enter fade so subsequent frames do not overwrite the synced dot opacities.
    for (let index = 0; index < this.enter.length; index++) {
      this.enter[index] = new Tween()
    }

    this.progress = new Tween()
    this.progressIndex = -1
    this.litCount = lit

    for (let index = 0; index < dot.count; index++) {
      if (index < lit - 1) {
        this.alpha[index] = active
        this.targets[index] = active
      } else if (index === lit - 1) {
        const dotStart = threshold + index * this.step
        const offset = Math.max(0, lyricTime - dotStart)
        if (fadeDuration <= 0 || offset >= fadeDuration) {
          this.alpha[index] = active
          this.targets[index] = active
        } else {
          const ratio = clamp01(offset / fadeDuration)
          this.alpha[index] = idle + ratio * (active - idle)
          this.targets[index] = active
          if (playing) {
            this.progress = new Tween({ duration: fadeDuration, easing: linearEasing })
            this.progress.seek(offset)
            this.progressIndex = index
          }
        }
      } else {
        this.alpha[index] = idle
        this.targets[index] = idle
      }
    }
  }

  private begin(lyricTime: number) {
    const { dot, animation } = this.config
    const lit = this.resolveDotCount(lyricTime)
    const idle = dot.opacity.idle
    const active = dot.opacity.active

    this.targets = Array.from({ length: dot.count }, (_, index) => {
      return index < lit ? active : idle
    })
    this.enter = Array.from({ length: dot.count }, (_, index) => {
      const tween = new Tween({
        duration: animation.enter.duration,
        delay: index * animation.enter.step,
        easing: linearEasing,
      })
      tween.start()
      return tween
    })

    this.pulse = this.createPulse()
  }

  private advanceProgress(lyricTime: number, dtMs: number, paused: boolean) {
    const { dot, animation } = this.config
    const idle = dot.opacity.idle
    const active = dot.opacity.active
    const lit = this.resolveDotCount(lyricTime)

    if (lit < this.litCount) {
      if (this.lastLyricTime <= 0 || this.lastLyricTime - lyricTime >= REWIND_RESET_THRESHOLD_MS) {
        this.syncDotsToTime(lyricTime, !paused)
      }
      return
    }

    if (lit > this.litCount) {
      for (let index = 0; index < lit - 1; index++) {
        this.alpha[index] = active
      }
      this.progress = new Tween({ duration: this.progressFadeDuration(), easing: linearEasing })
      this.progress.start()
      this.progressIndex = lit - 1
      this.litCount = lit
    } else if (!paused && this.progressIndex < 0 && lit > 0) {
      // Resume an active dot that was sampled mid-fade while paused.
      const currentIndex = lit - 1
      if ((this.alpha[currentIndex] ?? active) !== active) {
        const dotStart = this.start + animation.enter.hold + currentIndex * this.step
        const fadeDuration = this.progressFadeDuration()
        const offset = Math.max(0, lyricTime - dotStart)
        if (fadeDuration <= 0 || offset >= fadeDuration) {
          this.alpha[currentIndex] = active
        } else {
          this.progress = new Tween({ duration: fadeDuration, easing: linearEasing })
          this.progress.seek(offset)
          this.progressIndex = currentIndex
        }
      }
    }

    if (this.progressIndex >= 0 && !this.progress.isIdle && !this.progress.isComplete) {
      this.progress.tick(dtMs, paused)
      this.alpha[this.progressIndex] = this.progress.isComplete ? active : idle + this.progress.value * (active - idle)
    }
  }

  /**
   * Effective display start timestamp in milliseconds, including the configured start delay.
   */
  get effectiveStart(): number {
    return this.start
  }

  /**
   * Effective display end timestamp in milliseconds.
   */
  get effectiveEnd(): number {
    return this.end
  }

  /**
   * Whether the indicator has an active timed window (`end > start`).
   */
  get hasWindow(): boolean {
    return this.end > this.start
  }

  /**
   * Whether the exit fade-out has fully completed (`alpha === 0`), allowing safe early row collapse.
   */
  get isOutroFaded(): boolean {
    return this.exiting && this.exitFade.isComplete
  }

  /**
   * Returns true while any active enter, progress, pulse, or exit tween still needs frames.
   */
  get isAnimating(): boolean {
    if (!this.visible) {
      return false
    }

    if (this.enter.some((tween) => tween.needsFrame)) {
      return true
    }

    if (this.progress.needsFrame || this.pulse.needsFrame) {
      return true
    }

    if (this.exiting && (this.exitSwell.needsFrame || this.exitFade.needsFrame || this.exitShrink.needsFrame)) {
      return true
    }

    return false
  }

  /**
   * Recomputes schedule parameters after live config edits and resets in-flight animation state.
   */
  updateConfig(config: InterludeConfigRequired) {
    this.config = resolveInterludeConfig(config)
    this.computeSchedule()
    this.reset()
  }

  /**
   * Advances the indicator using lyric playback time and wall-clock timestamp, both in milliseconds.
   * Returns true while another animation frame is needed.
   */
  update(lyricTime: number, playing: boolean, now: number, timeChanged = false): boolean {
    if (!this.hasWindow) {
      this.visible = false
      this.lastFrameNow = undefined
      return false
    }

    const inWindow = lyricTime >= this.start && lyricTime <= this.end
    if (!inWindow) {
      if (this.visible || this.initialized) {
        this.reset()
      }
      return false
    }

    const dtMs = this.lastFrameNow !== undefined && Number.isFinite(now) ? Math.min(MAX_FRAME_DT_MS, Math.max(0, now - this.lastFrameNow)) : 0
    this.lastFrameNow = Number.isFinite(now) ? now : this.lastFrameNow
    this.visible = true

    const { exit } = this.config.animation
    const inExitZone = exit.enabled && lyricTime > this.end - this.exitLead && lyricTime < this.end

    if (timeChanged) {
      if (!this.initialized) {
        this.initialized = true
      }

      if (this.pulse.isIdle && playing) {
        this.pulse = this.createPulse()
      }

      if (this.exiting && (!inExitZone || !playing)) {
        this.clearExit()
      }

      this.syncDotsToTime(lyricTime, playing)
      this.lastLyricTime = lyricTime

      if (!this.pulse.isIdle) {
        this.pulse.tick(dtMs, !playing)
      }

      if (inExitZone && playing && !this.exiting) {
        this.startExit()
      }

      if (this.exiting) {
        this.exitSwell.tick(dtMs, false)
        this.exitFade.tick(dtMs, false)
        this.exitShrink.tick(dtMs, false)
      }

      return playing || this.isAnimating
    }

    const paused = !playing || (this.initialized && Math.abs(lyricTime - this.lastLyricTime) < 1)
    if (!this.initialized) {
      this.initialized = true
      this.begin(lyricTime)
    } else if (this.pulse.isIdle && playing) {
      this.pulse = this.createPulse()
    }

    for (let index = 0; index < this.enter.length; index++) {
      const tween = this.enter[index]!
      if (!tween.isIdle && !tween.isComplete) {
        tween.tick(dtMs, paused)
        this.alpha[index] = tween.isComplete ? this.targets[index]! : this.targets[index]! * tween.value
      }
    }

    this.advanceProgress(lyricTime, dtMs, paused)
    this.lastLyricTime = lyricTime

    if (!this.pulse.isIdle) {
      this.pulse.tick(dtMs, paused)
    }

    if (inExitZone && playing && !this.exiting) {
      this.startExit()
    }

    if (this.exiting) {
      // Once exit anticipation starts, allow the fade/shrink sequence to finish smoothly even if paused.
      this.exitSwell.tick(dtMs, false)
      this.exitFade.tick(dtMs, false)
      this.exitShrink.tick(dtMs, false)
    }

    return playing || this.isAnimating
  }

  /**
   * Samples the current 8-bit quantized dot alphas and shared scale without per-frame allocations, or `null` outside the window.
   */
  frame(): InterludeIndicatorFrame | null {
    if (!this.visible) {
      return null
    }

    const { pulse, exit } = this.config.animation
    let scale = this.currentPulseScale()
    let fade = 1

    if (this.exiting) {
      // When swell is disabled (duration 0), shrink smoothly from the exact scale captured at exit start.
      const shrinkFrom = exit.swell > 0 ? pulse.scale : this.exitStartScale
      scale = this.exitShrink.isActive
        ? shrinkFrom - this.exitShrink.eased() * (shrinkFrom - exit.scale)
        : scale + (pulse.scale - scale) * this.exitSwell.eased()
      if (this.exitFade.isActive) {
        fade = 1 - this.exitFade.eased()
      }
    }

    this.outputAlpha.length = this.alpha.length
    for (let index = 0; index < this.alpha.length; index++) {
      this.outputAlpha[index] = Math.trunc(clamp01(this.alpha[index]! * fade) * 255) / 255
    }
    this.outputFrame.scale = scale

    return this.outputFrame
  }

  /**
   * Clears active animation state while retaining the derived timing schedule.
   */
  reset() {
    const count = this.config.dot.count
    this.initialized = false
    this.lastLyricTime = 0
    this.lastFrameNow = undefined
    this.litCount = 0
    this.exiting = false
    this.exitStartScale = 1
    this.visible = false
    this.alpha = Array.from({ length: count }, () => 0)
    this.targets = Array.from({ length: count }, () => 0)
    this.enter = Array.from({ length: count }, () => new Tween())
    this.progress = new Tween()
    this.progressIndex = -1
    this.pulse = new Tween()
    this.exitSwell = new Tween()
    this.exitFade = new Tween()
    this.exitShrink = new Tween()
  }
}
