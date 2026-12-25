import type { WordEmphasisConfigRequired } from '@root/lyric/renderer/components/word/config'
import type { TimeCue } from '@root/lyric/renderer/timeline'
import type { ResolvedGlowColor } from './color'
import type { EmphasisTarget } from './curve'

import { getTimeRangeDuration } from '@gondola-lyrics/model/common'

import { NormalizedSpring } from '@root/lyric/utils'

import { buildGlowShadow, resolveGlowColor } from './color'
import { computeEmphasisIntensity } from './intensity'
import { MAX_SPRING_WIDTH_FACTOR, MIN_SPRING_PERIOD_MS, MIN_SPRING_WIDTH_FACTOR, clamp, clamp01, round } from './utils'

// Caps wall-clock frame delta so tab backgrounding cannot jump past the emphasis envelope.
const MAX_FRAME_DT_MS = 100
const DEFAULT_FRAME_DT_MS = 16
// Reference duration in milliseconds matching the 1-second unit scale used in the stagger cap formula.
const STAGGER_DURATION_SCALE_MS = 1000
// Thresholds below sub-pixel and sub-8-bit-alpha precision avoid redundant inline style writes.
const ALPHA_EPSILON = 0.002
const OFFSET_EPSILON = 0.0005
const SCALE_EPSILON = 0.0005
// Average proportional Latin glyph advance in `em` used to keep spread calibrated across narrow and wide words.
const NOMINAL_CHAR_WIDTH_EM = 0.58

interface CharOutput {
  scale: number
  offsetX: number
  offsetY: number
  swellEm: number
  basePx: number
  glowAlpha: number
}

interface SpringCharState {
  readonly arrive: NormalizedSpring
  readonly decay: NormalizedSpring
  readonly neighbor?: NormalizedSpring
  readonly liftArrive?: NormalizedSpring
  readonly liftDecay?: NormalizedSpring
  readonly arriveAt: number
  readonly decayAt: number
  readonly liftArriveAt: number
  readonly liftDecayAt: number
  arrived: boolean
  decayed: boolean
  neighborArrived: boolean
  liftArrived: boolean
  liftDecayed: boolean
  output: CharOutput
  lastTransform: string
  lastShadow: string
}

const neutralOutput = (basePx: number): CharOutput => {
  return {
    scale: 1,
    offsetX: 0,
    offsetY: 0,
    swellEm: 0,
    basePx,
    glowAlpha: 0,
  }
}

const formatCharTransform = (output: CharOutput): string => {
  const scaleDelta = Math.abs(output.scale - 1)
  const x = Math.abs(output.offsetX) > OFFSET_EPSILON ? round(output.offsetX) : 0
  const yEm = Math.abs(output.offsetY + output.swellEm) > OFFSET_EPSILON ? round(output.offsetY + output.swellEm) : 0
  const yPx = Math.abs(output.basePx) > OFFSET_EPSILON ? round(output.basePx) : 0

  if (scaleDelta <= SCALE_EPSILON && x === 0 && yEm === 0 && yPx === 0) {
    return ''
  }

  let translateY: string
  if (yPx !== 0 && yEm !== 0) {
    translateY = `calc(${yPx}px + ${yEm}em)`
  } else if (yPx !== 0) {
    translateY = `${yPx}px`
  } else {
    translateY = `${yEm}em`
  }

  const translate = `translate3d(${x}em, ${translateY}, 0px)`
  if (scaleDelta <= SCALE_EPSILON) {
    return translate
  }

  const scale = round(output.scale)
  return `${translate} scale3d(${scale}, ${scale}, 1)`
}

/**
 * Second-order spring physics emphasis driver with elastic character envelopes, outward spread, soft glow, CJK wave lift, and frozen release fade-out.
 */
export class SpringEmphasisDriver {
  /**
   * Timeline cue waking frame-stepped spring integration across the word and line window.
   */
  readonly cue: TimeCue

  private readonly startTime: number
  private readonly duration: number
  private readonly mainIntensity: number
  private readonly glowIntensity: number
  private readonly period: number
  private readonly lead: number
  private readonly entryLead: number
  private readonly swellPeak: number
  private readonly hasBaseline: boolean
  private readonly hasTransform: boolean
  private readonly hasSeparateLift: boolean
  private readonly envelopeEnd: number
  private readonly cutoff: number
  private readonly center: number
  private readonly isFull: boolean
  private readonly envelope: NormalizedSpring
  private readonly chars: SpringCharState[]
  private readonly lastWordShadows: string[]

  private resolvedGlowColor?: ResolvedGlowColor
  private widthFactor = 1
  private widthDirty = false
  private active = false
  private entered = false
  private fading = false
  private fadeRemain = 0
  private wordGlowAlpha = 0
  private lastFrameNow?: number
  private lastLyricTime = NaN
  private appliedOrigin = false
  private compositingEnabled = false

  constructor(
    private readonly target: EmphasisTarget,
    private readonly config: Readonly<WordEmphasisConfigRequired>,
    initialWidthFactor = 1,
  ) {
    const { range, block, chars, words, background, isLastWord, variant, baseline } = target
    const spring = config.driver.spring
    const { scale, spread, lift } = config.effects
    const rawDuration = getTimeRangeDuration(range) ?? 0
    const intensity = computeEmphasisIntensity(rawDuration, config.intensity, config.lastWord, isLastWord)

    this.widthFactor = clamp(Number.isFinite(initialWidthFactor) ? initialWidthFactor : 1, MIN_SPRING_WIDTH_FACTOR, MAX_SPRING_WIDTH_FACTOR)
    this.startTime = range.start
    this.duration = intensity.duration
    this.mainIntensity = intensity.main
    this.glowIntensity = intensity.glow
    this.period = Math.min(spring.maxPeriod, Math.max(MIN_SPRING_PERIOD_MS, this.duration))
    this.lead = lift.enabled ? lift.lead : 0
    this.isFull = variant === 'full'
    this.hasBaseline = baseline.from !== baseline.to
    this.swellPeak = lift.enabled ? lift.offset * (background ? lift.backgroundScale : 1) : 0
    const hasScale = this.isFull && scale.enabled && scale.amount !== 0 && this.mainIntensity > 0
    const hasSpread =
      this.isFull && spread.enabled && this.mainIntensity > 0 && (spread.vertical !== 0 || (spread.horizontal !== 0 && chars.length > 1))
    this.hasTransform = this.duration > 0 && chars.length > 0 && (hasScale || hasSpread || this.swellPeak !== 0 || this.hasBaseline)
    // Only allocate separate lift springs when `lift.lead` offsets swell timing ahead of full-mode scale/spread/glow.
    this.hasSeparateLift = this.isFull && this.lead > 0 && this.swellPeak !== 0
    this.entryLead = !this.isFull || this.hasSeparateLift || this.hasBaseline ? this.lead : 0
    this.center = (chars.length - 1) / 2

    const count = chars.length
    const baseCap = this.isFull ? spring.staggerCap : spring.ideographicStaggerCap
    const cap = count > 0 ? Math.min(baseCap, (baseCap * (this.duration / STAGGER_DURATION_SCALE_MS)) / count) : 0
    const holdStep = count > 0 ? (this.duration * spring.holdRatio) / count : 0
    const neighborPeriod = Math.min(spring.maxPeriod, Math.max(MIN_SPRING_PERIOD_MS, this.duration * lift.durationScale))

    this.envelope = NormalizedSpring.fromPeriod(this.period, spring.dampingRatio, 0)
    this.chars = chars.map((_, index) => {
      const baseTime = index * cap
      const arriveAt = this.isFull ? baseTime : baseTime - this.lead
      const decayAt = arriveAt + holdStep
      const liftArriveAt = baseTime - this.lead
      const liftDecayAt = liftArriveAt + holdStep
      const neighbor = this.hasBaseline
        ? this.isFull
          ? NormalizedSpring.fromPeriod(neighborPeriod, spring.dampingRatio, 0)
          : NormalizedSpring.fromCoefficients(spring.neighborStiffness, spring.neighborDamping, 0)
        : undefined
      const liftArrive = this.hasSeparateLift ? NormalizedSpring.fromPeriod(this.period, spring.dampingRatio, 0) : undefined
      const liftDecay = this.hasSeparateLift ? NormalizedSpring.fromPeriod(this.period, spring.dampingRatio, 0) : undefined

      return {
        arrive: NormalizedSpring.fromPeriod(this.period, spring.dampingRatio, 0),
        decay: NormalizedSpring.fromPeriod(this.period, spring.dampingRatio, 0),
        neighbor,
        liftArrive,
        liftDecay,
        arriveAt,
        decayAt,
        liftArriveAt,
        liftDecayAt,
        arrived: false,
        decayed: false,
        neighborArrived: false,
        liftArrived: false,
        liftDecayed: false,
        output: neutralOutput(baseline.from),
        lastTransform: '',
        lastShadow: '',
      }
    })
    this.lastWordShadows = words.map(() => '')

    const lastChar = this.chars[this.chars.length - 1]
    this.envelopeEnd = lastChar ? Math.max(0, lastChar.decayAt) : 0
    const lastEventTime = lastChar
      ? Math.max(0, lastChar.decayAt, this.hasSeparateLift ? lastChar.liftDecayAt : 0, this.hasBaseline ? lastChar.liftArriveAt : 0)
      : 0
    // Add the slowest trailing spring's settling time so frame updates hibernate only after all motion completes.
    const settleMargin = lastChar
      ? Math.max(
          this.isFull ? this.envelope.settlingDurationMs() : 0,
          lastChar.decay.settlingDurationMs(),
          lastChar.neighbor?.settlingDurationMs() ?? 0,
          lastChar.liftDecay?.settlingDurationMs() ?? 0,
        )
      : 0
    this.cutoff = lastEventTime + settleMargin

    const cueStart = Math.max(0, range.start - this.entryLead)
    const rawEnd = range.end ?? range.start
    const cueEnd = Math.max(rawEnd, block?.end ?? rawEnd)
    this.cue = {
      range: { start: cueStart, end: cueEnd },
      update: (lyricTime, playing, now) => {
        return this.stepFrame(lyricTime, playing, now)
      },
    }

    this.applyRestingBaseline()
  }

  private applyRestingBaseline() {
    const { from } = this.target.baseline
    const value = from === 0 ? '' : `0 ${from}px`
    for (const word of this.target.words) {
      word.style.translate = value
    }
  }

  private clearRestingBaseline() {
    if (this.target.baseline.from === 0) {
      return
    }

    for (const word of this.target.words) {
      word.style.translate = ''
    }
  }

  private applyOrigins() {
    if (this.appliedOrigin || !this.isFull) {
      return
    }

    const { scale } = this.config.effects
    if (!scale.enabled || scale.origin === 'center') {
      return
    }

    for (const char of this.target.chars) {
      char.style.transformOrigin = scale.origin
    }
    this.appliedOrigin = true
  }

  private clearOrigins() {
    if (!this.appliedOrigin) {
      return
    }

    for (const char of this.target.chars) {
      char.style.transformOrigin = ''
    }
    this.appliedOrigin = false
  }

  // Hint compositor layer promotion while spring transforms animate so subpixel glyph motion does not snap to integer pixels.
  private setCompositing(enabled: boolean) {
    const next = enabled && this.hasTransform
    if (this.compositingEnabled === next) {
      return
    }

    this.compositingEnabled = next
    const value = next ? 'transform' : ''
    for (const char of this.target.chars) {
      char.style.willChange = value
    }
  }

  private clearVisuals() {
    for (let index = 0; index < this.chars.length; index++) {
      const state = this.chars[index]!
      const el = this.target.chars[index]!
      if (state.lastTransform !== '') {
        el.style.transform = ''
        state.lastTransform = ''
      }
      if (state.lastShadow !== '') {
        el.style.textShadow = ''
        state.lastShadow = ''
      }
    }

    for (let index = 0; index < this.target.words.length; index++) {
      if (this.lastWordShadows[index] !== '') {
        this.target.words[index]!.style.textShadow = ''
        this.lastWordShadows[index] = ''
      }
    }
    this.wordGlowAlpha = 0
  }

  private resetSprings(value = 0, preserveOutputs = false) {
    this.envelope.jumpToTarget(0)
    const settled = value > 0
    for (const state of this.chars) {
      state.arrive.jumpToTarget(value)
      state.decay.jumpToTarget(value)
      state.neighbor?.jumpToTarget(value)
      state.liftArrive?.jumpToTarget(value)
      state.liftDecay?.jumpToTarget(value)
      state.arrived = settled
      state.decayed = settled
      state.neighborArrived = settled
      state.liftArrived = settled
      state.liftDecayed = settled
      if (!preserveOutputs) {
        state.output = neutralOutput(settled && this.hasBaseline ? this.target.baseline.to : this.target.baseline.from)
      }
    }
    if (!preserveOutputs) {
      this.wordGlowAlpha = 0
    }
  }

  private resetToIdle() {
    this.entered = false
    this.fading = false
    this.fadeRemain = 0
    this.lastFrameNow = undefined
    this.resolvedGlowColor = undefined
    this.resetSprings(0)
    this.clearVisuals()
    this.clearOrigins()
    this.setCompositing(false)
    this.applyRestingBaseline()
  }

  private isAllSettled(): boolean {
    if (!this.envelope.isSettled) {
      return false
    }

    for (const state of this.chars) {
      if (
        !state.arrive.isSettled ||
        !state.decay.isSettled ||
        (state.neighbor && !state.neighbor.isSettled) ||
        (state.liftArrive && !state.liftArrive.isSettled) ||
        (state.liftDecay && !state.liftDecay.isSettled)
      ) {
        return false
      }
    }

    return true
  }

  private ensureGlowColor(): ResolvedGlowColor | undefined {
    if (!this.isFull) {
      return undefined
    }

    const { glow } = this.config.effects
    if (!glow.enabled || this.glowIntensity <= 0 || glow.radius <= 0 || glow.opacity <= 0) {
      return undefined
    }

    if (!this.resolvedGlowColor) {
      this.resolvedGlowColor = resolveGlowColor(glow.color, this.target.activeColor, this.target.words[0])
    }

    return this.resolvedGlowColor
  }

  private computeOutputs() {
    const { scale, spread, glow } = this.config.effects
    const { baseline } = this.target
    const glowActive = this.isFull && glow.enabled && this.glowIntensity > 0 && glow.radius > 0 && glow.opacity > 0
    const maxGlowAlpha = glowActive ? glow.opacity * this.glowIntensity : 0

    this.wordGlowAlpha = glowActive && glow.scope === 'word' ? maxGlowAlpha * clamp01(this.envelope.position) : 0

    for (let index = 0; index < this.chars.length; index++) {
      const state = this.chars[index]!
      const arrive = state.arrive.position
      const decay = state.decay.position
      // Multiplying `(1 - decay)` by `arrive` produces a smooth asymmetric swell that rises on arrival and relaxes on decay.
      const charEnvelope = Math.max(0, (1 - decay) * arrive)
      const liftEnvelope =
        state.liftArrive && state.liftDecay ? Math.max(0, (1 - state.liftDecay.position) * state.liftArrive.position) : charEnvelope

      const charScale = this.isFull && scale.enabled ? 1 + scale.amount * this.mainIntensity * charEnvelope : 1
      const offsetX =
        this.isFull && spread.enabled ? (index - this.center) * spread.horizontal * this.mainIntensity * this.widthFactor * charEnvelope : 0
      const offsetY = this.isFull && spread.enabled ? spread.vertical * this.mainIntensity * charEnvelope : 0
      const swellEm = this.swellPeak * liftEnvelope
      const basePx = state.neighbor ? baseline.from + (baseline.to - baseline.from) * state.neighbor.position : baseline.from
      const glowAlpha = glowActive && glow.scope === 'char' ? maxGlowAlpha * clamp01(charEnvelope) : 0

      state.output = {
        scale: charScale,
        offsetX,
        offsetY,
        swellEm,
        basePx,
        glowAlpha,
      }
    }
  }

  private writeVisuals() {
    const { glow } = this.config.effects
    const glowColor = this.ensureGlowColor()
    const radius = glowColor ? glow.radius * this.glowIntensity : 0

    for (let index = 0; index < this.chars.length; index++) {
      const state = this.chars[index]!
      const el = this.target.chars[index]!

      const transform = formatCharTransform(state.output)
      if (transform !== state.lastTransform) {
        el.style.transform = transform
        state.lastTransform = transform
      }

      if (glowColor && glow.scope === 'char') {
        const shadow = state.output.glowAlpha > ALPHA_EPSILON ? buildGlowShadow(radius, glowColor, state.output.glowAlpha) : ''
        if (shadow !== state.lastShadow) {
          el.style.textShadow = shadow
          state.lastShadow = shadow
        }
      } else if (state.lastShadow !== '') {
        el.style.textShadow = ''
        state.lastShadow = ''
      }
    }

    if (glowColor && glow.scope === 'word') {
      const shadow = this.wordGlowAlpha > ALPHA_EPSILON ? buildGlowShadow(radius, glowColor, this.wordGlowAlpha) : ''
      for (let index = 0; index < this.target.words.length; index++) {
        if (shadow !== this.lastWordShadows[index]) {
          this.target.words[index]!.style.textShadow = shadow
          this.lastWordShadows[index] = shadow
        }
      }
    } else {
      for (let index = 0; index < this.target.words.length; index++) {
        if (this.lastWordShadows[index] !== '') {
          this.target.words[index]!.style.textShadow = ''
          this.lastWordShadows[index] = ''
        }
      }
    }
  }

  private triggerTargets(relative: number) {
    if (this.isFull) {
      if (relative >= this.envelopeEnd) {
        if (this.envelope.target !== 0) {
          this.envelope.setTarget(0)
        }
      } else if (relative >= 0 && this.envelope.target !== 1) {
        this.envelope.setTarget(1)
      }
    }

    for (const state of this.chars) {
      if (relative >= state.arriveAt && !state.arrived) {
        state.arrived = true
        state.arrive.setTarget(1)
      }
      if (relative >= state.decayAt && !state.decayed) {
        state.decayed = true
        state.decay.setTarget(1)
      }
      if (state.neighbor && relative >= state.liftArriveAt && !state.neighborArrived) {
        state.neighborArrived = true
        state.neighbor.setTarget(1)
      }
      if (state.liftArrive && relative >= state.liftArriveAt && !state.liftArrived) {
        state.liftArrived = true
        state.liftArrive.setTarget(1)
      }
      if (state.liftDecay && relative >= state.liftDecayAt && !state.liftDecayed) {
        state.liftDecayed = true
        state.liftDecay.setTarget(1)
      }
    }
  }

  private stepSprings(dtMs: number, allowSettle = true) {
    this.envelope.step(dtMs, allowSettle)
    for (const state of this.chars) {
      state.arrive.step(dtMs, allowSettle)
      state.decay.step(dtMs, allowSettle)
      state.neighbor?.step(dtMs, allowSettle)
      state.liftArrive?.step(dtMs, allowSettle)
      state.liftDecay?.step(dtMs, allowSettle)
    }
  }

  /**
   * Analytically evaluates the spring system from rest to `relativeMs` in O(chars) closed-form steps.
   *
   * Seeks and paused scrubbing land directly on the exact physical pose and velocity without frame simulation.
   */
  private sampleAnalytically(relativeMs: number) {
    if (relativeMs < -this.entryLead) {
      this.resetToIdle()
      return
    }

    if (relativeMs >= this.cutoff) {
      this.entered = true
      this.fading = false
      this.fadeRemain = 0
      this.applyOrigins()
      this.setCompositing(this.hasBaseline)
      this.clearRestingBaseline()
      this.resetSprings(1)
      this.computeOutputs()
      this.writeVisuals()
      return
    }

    this.entered = true
    this.fading = false
    this.fadeRemain = 0
    this.applyOrigins()
    this.setCompositing(true)
    this.clearRestingBaseline()
    this.resetSprings(0)

    const minTime = -this.entryLead
    const events: number[] = [minTime, relativeMs]
    if (this.isFull) {
      if (0 > minTime && 0 < relativeMs) {
        events.push(0)
      }
      if (this.envelopeEnd > minTime && this.envelopeEnd < relativeMs) {
        events.push(this.envelopeEnd)
      }
    }

    for (const state of this.chars) {
      if (state.arriveAt > minTime && state.arriveAt < relativeMs) {
        events.push(state.arriveAt)
      }
      if (state.decayAt > minTime && state.decayAt < relativeMs) {
        events.push(state.decayAt)
      }
      if ((state.neighbor || state.liftArrive) && state.liftArriveAt > minTime && state.liftArriveAt < relativeMs) {
        events.push(state.liftArriveAt)
      }
      if (state.liftDecay && state.liftDecayAt > minTime && state.liftDecayAt < relativeMs) {
        events.push(state.liftDecayAt)
      }
    }

    events.sort((a, b) => a - b)

    let cursor = events[0]!
    this.triggerTargets(cursor)
    for (let index = 1; index < events.length; index++) {
      const next = events[index]!
      const delta = next - cursor
      if (delta > 0) {
        this.stepSprings(delta, false)
        cursor = next
      }
      this.triggerTargets(cursor)
    }

    this.computeOutputs()
    this.writeVisuals()
  }

  private hasVisibleDisplacement(): boolean {
    if (this.wordGlowAlpha > ALPHA_EPSILON) {
      return true
    }

    const restBase = this.target.baseline.from
    for (const state of this.chars) {
      const output = state.output
      if (
        Math.abs(output.scale - 1) > SCALE_EPSILON ||
        Math.abs(output.offsetX) > OFFSET_EPSILON ||
        Math.abs(output.offsetY) > OFFSET_EPSILON ||
        Math.abs(output.swellEm) > OFFSET_EPSILON ||
        Math.abs(output.basePx - restBase) > OFFSET_EPSILON ||
        output.glowAlpha > ALPHA_EPSILON
      ) {
        return true
      }
    }

    return false
  }

  private beginRelease() {
    const releaseDuration = this.config.release.duration
    if (!this.entered || releaseDuration <= 0 || !this.hasVisibleDisplacement()) {
      this.resetToIdle()
      return
    }

    this.fading = true
    this.fadeRemain = releaseDuration
    this.lastFrameNow = undefined
    this.setCompositing(true)
    // Freeze the current visual outputs and clear springs so fade-out smoothly interpolates back to resting baseline.
    this.resetSprings(0, true)
  }

  private stepFade(dtMs: number): boolean {
    if (!this.fading) {
      return false
    }

    if (this.fadeRemain <= 0) {
      this.resetToIdle()
      return false
    }

    const remaining = Math.max(0, this.fadeRemain - dtMs)
    const factor = remaining / this.fadeRemain
    const restBase = this.target.baseline.from

    this.wordGlowAlpha *= factor
    for (const state of this.chars) {
      const output = state.output
      output.scale = 1 + (output.scale - 1) * factor
      output.offsetX *= factor
      output.offsetY *= factor
      output.swellEm *= factor
      output.basePx = restBase + (output.basePx - restBase) * factor
      output.glowAlpha *= factor
    }

    this.fadeRemain = remaining
    if (remaining <= 0) {
      this.resetToIdle()
      return false
    }

    this.writeVisuals()
    return true
  }

  private stepFrame(lyricTime: number, playing: boolean, now: number): boolean {
    if (this.chars.length === 0 || this.duration <= 0) {
      return false
    }

    const dtMs = this.lastFrameNow === undefined ? DEFAULT_FRAME_DT_MS : Math.min(MAX_FRAME_DT_MS, Math.max(0, now - this.lastFrameNow))

    if (this.fading) {
      this.lastFrameNow = now
      return this.stepFade(dtMs)
    }

    if (!this.active) {
      this.lastFrameNow = undefined
      return false
    }

    const relative = lyricTime - this.startTime
    if (relative < -this.entryLead) {
      if (this.entered) {
        this.resetToIdle()
      }
      this.lastFrameNow = undefined
      return false
    }

    if (!playing) {
      if (!this.entered || lyricTime !== this.lastLyricTime) {
        this.sampleAnalytically(relative)
        this.lastLyricTime = lyricTime
      }
      this.lastFrameNow = undefined
      return false
    }

    if (!this.entered) {
      if (relative >= this.cutoff) {
        this.sampleAnalytically(relative)
        this.lastLyricTime = lyricTime
        this.lastFrameNow = undefined
        return false
      }

      if (relative > 0) {
        // Late entry mid-word seeds springs analytically so playback continues seamlessly from the current pose.
        this.sampleAnalytically(relative)
        this.lastFrameNow = now
        this.lastLyricTime = lyricTime
        return true
      }

      this.entered = true
      this.applyOrigins()
      this.setCompositing(true)
      this.clearRestingBaseline()
      this.resetSprings(0)
    }

    this.lastFrameNow = now
    this.lastLyricTime = lyricTime
    this.triggerTargets(relative)
    this.stepSprings(dtMs, true)
    this.computeOutputs()
    this.writeVisuals()

    if (relative >= this.cutoff && this.isAllSettled()) {
      this.lastFrameNow = undefined
      return false
    }

    return true
  }

  /**
   * Last measured character width scaling factor, preserved across in-place config hot reloads.
   */
  get measuredWidthFactor(): number {
    return this.widthFactor
  }

  /**
   * Reads average character width in layout coordinates during the batched read pass to scale outward fan spread.
   */
  read() {
    const firstWord = this.target.words[0]
    if (!firstWord || this.target.chars.length === 0) {
      return
    }

    const view = firstWord.ownerDocument.defaultView
    const fontSize = view ? Number.parseFloat(view.getComputedStyle(firstWord).fontSize) : NaN
    if (!Number.isFinite(fontSize) || fontSize <= 0) {
      return
    }

    let totalWidth = 0
    for (const char of this.target.chars) {
      totalWidth += char.offsetWidth
    }

    const averageWidth = totalWidth / this.target.chars.length
    if (averageWidth > 0) {
      const nextFactor = clamp(averageWidth / fontSize / NOMINAL_CHAR_WIDTH_EM, MIN_SPRING_WIDTH_FACTOR, MAX_SPRING_WIDTH_FACTOR)
      if (nextFactor !== this.widthFactor) {
        this.widthFactor = nextFactor
        this.widthDirty = true
      }
    }
  }

  /**
   * Reapplies inline transforms when batched `read()` updated glyph width scaling while active.
   */
  apply() {
    if (!this.widthDirty) {
      return
    }

    this.widthDirty = false
    if (this.entered && !this.fading) {
      this.computeOutputs()
      this.writeVisuals()
    }
  }

  /**
   * Synchronizes spring emphasis state with line activation, pause, and seek events.
   */
  updateState(active: boolean, lyricTime: number, playing: boolean, timeChanged = false, sharedGlowColor?: ResolvedGlowColor) {
    this.active = active
    if (sharedGlowColor) {
      this.resolvedGlowColor = sharedGlowColor
    }

    if (!active) {
      if (!this.entered && !this.fading) {
        return
      }

      if (timeChanged) {
        this.resetToIdle()
        return
      }

      if (!this.fading) {
        this.beginRelease()
      }
      return
    }

    const relative = lyricTime - this.startTime
    if (timeChanged || this.fading) {
      this.lastFrameNow = undefined
      this.lastLyricTime = lyricTime
      this.sampleAnalytically(relative)
      return
    }

    if (!playing) {
      this.lastFrameNow = undefined
      if (relative >= -this.entryLead && (!this.entered || lyricTime !== this.lastLyricTime)) {
        this.sampleAnalytically(relative)
        this.lastLyricTime = lyricTime
      }
      return
    }

    // Clear stale wall-clock anchor when playback resumes from pause so the first frame uses a nominal step.
    this.lastFrameNow = undefined
  }

  /**
   * Clears all inline transform and glow styles and releases driver state.
   */
  dispose() {
    this.active = false
    this.fading = false
    this.entered = false
    this.lastFrameNow = undefined
    this.clearVisuals()
    this.clearOrigins()
    this.setCompositing(false)
    for (const word of this.target.words) {
      word.style.translate = ''
    }
  }
}
