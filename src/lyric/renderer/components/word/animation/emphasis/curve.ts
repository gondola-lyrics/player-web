import type { TimeRange } from '@gondola-lyrics/model/common'
import type { WordEmphasisConfigRequired } from '@root/lyric/renderer/components/word/config'
import type { ResolvedGlowColor } from './color'
import type { ActiveEmphasisVariant } from './trigger'

import { getTimeRangeDuration } from '@gondola-lyrics/model/common'

import { buildGlowShadow, resolveGlowColor } from './color'
import { computeEmphasisIntensity } from './intensity'
import { round } from './utils'

const LIFT_SAMPLES = 16
const REST_TRANSFORM = 'translate3d(0em, 0em, 0px) scale3d(1, 1, 1)'

/**
 * Vertical float offsets in CSS pixels handed off to emphasis when `lift.mode` is `'replace'`.
 */
export interface EmphasisFloatBaseline {
  readonly from: number
  readonly to: number
}

/**
 * DOM elements, timing metadata, and active variant shared by curve and spring emphasis drivers.
 */
export interface EmphasisTarget {
  readonly words: readonly HTMLElement[]
  readonly chars: readonly HTMLElement[]
  readonly range: TimeRange
  readonly block: TimeRange | undefined
  readonly background: boolean
  readonly isLastWord: boolean
  readonly variant: ActiveEmphasisVariant
  readonly baseline: EmphasisFloatBaseline
  readonly activeColor: string
}

interface CurveTrack {
  readonly element: HTMLElement
  animation: Animation
  readonly baseDelay: number
  readonly duration: number
  readonly peakOffset: number
  readonly kind: 'pulse' | 'lift'
  readonly swellEm?: number
  effectiveDelay: number
}

const smoothstep = (x: number): number => {
  return x * x * (3 - 2 * x)
}

const formatLiftTransform = (basePx: number, swellEm: number, hasBaseline: boolean, hasSwell: boolean): string => {
  if (hasBaseline && hasSwell) {
    return `translateY(calc(${round(basePx)}px + ${round(swellEm)}em))`
  }

  if (hasBaseline) {
    return `translateY(${round(basePx)}px)`
  }

  return `translateY(${round(swellEm)}em)`
}

const buildLiftKeyframes = (swellEm: number, baseline: EmphasisFloatBaseline): Keyframe[] => {
  const hasBaseline = baseline.from !== 0 || baseline.to !== 0
  const hasSwell = swellEm !== 0
  const frames: Keyframe[] = []

  for (let step = 0; step <= LIFT_SAMPLES; step++) {
    const x = step / LIFT_SAMPLES
    const basePx = baseline.from + (baseline.to - baseline.from) * smoothstep(x)
    const swell = Math.sin(x * Math.PI) * swellEm
    frames.push({
      offset: x,
      transform: formatLiftTransform(basePx, swell, hasBaseline, hasSwell),
    })
  }

  return frames
}

/**
 * WAAPI curve-driven emphasis engine with staggered em-unit scaling, glow, lift, and nearest-edge anti-flash wind-down on line deactivation.
 */
export class CurveEmphasisDriver {
  private readonly lineStart: number
  private readonly wordDelay: number
  private readonly tracks: CurveTrack[] = []
  private releasing = false
  private syncedPlaying = false
  private syncedTime = NaN
  private releaseToken = 0
  private appliedOrigin = false

  constructor(
    private readonly target: EmphasisTarget,
    private readonly config: Readonly<WordEmphasisConfigRequired>,
  ) {
    this.lineStart = target.block?.start ?? target.range.start
    this.wordDelay = target.range.start - this.lineStart
    this.applyRestingBaseline()
  }

  private applyRestingBaseline() {
    const { from } = this.target.baseline
    const value = from === 0 ? '' : `0 ${from}px`
    for (const word of this.target.words) {
      word.style.translate = value
    }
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

  private clearAnimations(restoreBaseline = true) {
    this.releaseToken++
    this.releasing = false
    this.syncedPlaying = false
    this.syncedTime = NaN

    for (const track of this.tracks) {
      track.animation.onfinish = null
      track.animation.cancel()
    }
    this.tracks.length = 0
    this.clearOrigins()

    if (restoreBaseline) {
      this.applyRestingBaseline()
    }
  }

  private addTrack(
    element: HTMLElement,
    frames: Keyframe[],
    options: {
      baseDelay: number
      duration: number
      peakOffset: number
      kind: 'pulse' | 'lift'
      swellEm?: number
      composite: CompositeOperation
    },
  ) {
    const animation = element.animate(frames, {
      duration: options.duration,
      delay: 0,
      fill: 'both',
      composite: options.composite,
    })
    animation.pause()
    this.tracks.push({
      element,
      animation,
      baseDelay: options.baseDelay,
      duration: options.duration,
      peakOffset: options.peakOffset,
      kind: options.kind,
      swellEm: options.swellEm,
      effectiveDelay: 0,
    })
  }

  private createAnimations(sharedGlowColor?: ResolvedGlowColor) {
    this.clearAnimations(false)

    const { words, chars, range, background, isLastWord, variant, baseline, activeColor } = this.target
    if (words.length === 0 || chars.length === 0) {
      return
    }

    const { curve } = this.config.driver
    const { scale, spread, glow, lift } = this.config.effects
    const rawDuration = getTimeRangeDuration(range) ?? 0
    const intensity = computeEmphasisIntensity(rawDuration, this.config.intensity, this.config.lastWord, isLastWord)
    const duration = intensity.duration
    if (duration <= 0) {
      this.applyRestingBaseline()
      return
    }

    const isFull = variant === 'full'
    const stagger = (duration * curve.staggerRatio) / chars.length
    const center = (chars.length - 1) / 2

    if (isFull && (scale.enabled || spread.enabled)) {
      const peakScale = scale.enabled ? round(1 + scale.amount * intensity.main) : 1
      const offsetY = spread.enabled ? round(spread.vertical * intensity.main) : 0
      const hasCustomOrigin = scale.enabled && scale.origin !== 'center'

      for (const [index, char] of chars.entries()) {
        if (hasCustomOrigin) {
          char.style.transformOrigin = scale.origin
          this.appliedOrigin = true
        }

        const offsetX = spread.enabled ? round((index - center) * spread.horizontal * intensity.main) : 0
        const peakTransform = `translate3d(${offsetX}em, ${offsetY}em, 0px) scale3d(${peakScale}, ${peakScale}, 1)`
        this.addTrack(
          char,
          [
            { offset: 0, transform: REST_TRANSFORM, easing: curve.riseEasing },
            { offset: curve.peakOffset, transform: peakTransform, easing: curve.fallEasing },
            { offset: 1, transform: REST_TRANSFORM },
          ],
          {
            baseDelay: this.wordDelay + stagger * index,
            duration,
            peakOffset: curve.peakOffset,
            kind: 'pulse',
            composite: 'replace',
          },
        )
      }
    }

    if (isFull && glow.enabled && intensity.glow > 0 && glow.radius > 0 && glow.opacity > 0) {
      const radius = glow.radius * intensity.glow
      const alpha = glow.opacity * intensity.glow
      const resolvedColor = sharedGlowColor ?? resolveGlowColor(glow.color, activeColor, words[0]!)
      const glowFrames: Keyframe[] = [
        { offset: 0, textShadow: buildGlowShadow(radius, resolvedColor, 0), easing: curve.riseEasing },
        { offset: curve.peakOffset, textShadow: buildGlowShadow(radius, resolvedColor, alpha), easing: curve.fallEasing },
        { offset: 1, textShadow: buildGlowShadow(radius, resolvedColor, 0) },
      ]

      if (glow.scope === 'word') {
        const wordGlowDuration = duration + stagger * Math.max(0, chars.length - 1)
        for (const word of words) {
          this.addTrack(word, glowFrames, {
            baseDelay: this.wordDelay,
            duration: wordGlowDuration,
            peakOffset: curve.peakOffset,
            kind: 'pulse',
            composite: 'replace',
          })
        }
      } else {
        for (const [index, char] of chars.entries()) {
          this.addTrack(char, glowFrames, {
            baseDelay: this.wordDelay + stagger * index,
            duration,
            peakOffset: curve.peakOffset,
            kind: 'pulse',
            composite: 'replace',
          })
        }
      }
    }

    let holdsLiftBaseline = false
    if (lift.enabled) {
      const bgScale = background ? lift.backgroundScale : 1
      const swellEm = lift.offset * bgScale
      const holdsBaseline = baseline.from !== baseline.to
      if (swellEm !== 0 || holdsBaseline) {
        const liftDuration = duration * lift.durationScale
        // Only move the baseline into lift keyframes when it animates; constant offsets stay on `.word`.
        const liftBaseline = holdsBaseline ? baseline : { from: 0, to: 0 }
        const frames = buildLiftKeyframes(swellEm, liftBaseline)
        const kind = holdsBaseline ? 'lift' : 'pulse'

        for (const [index, char] of chars.entries()) {
          this.addTrack(char, frames, {
            baseDelay: this.wordDelay + stagger * index - lift.lead,
            duration: liftDuration,
            peakOffset: 0.5,
            kind,
            swellEm,
            composite: 'add',
          })
        }
        holdsLiftBaseline = holdsBaseline
      }
    }

    if (this.tracks.length === 0) {
      this.applyRestingBaseline()
      return
    }

    // Active baseline-holding lift tracks supply the offset so the underlying translate stays free for composition.
    if (holdsLiftBaseline && baseline.from !== 0) {
      for (const word of words) {
        word.style.translate = ''
      }
    }
  }

  private windDownTrack(track: CurveTrack, elapsed: number, rate: number, onFinish: () => void) {
    const { animation } = track
    animation.effect!.updateTiming({ delay: 0 })
    track.effectiveDelay = 0
    animation.currentTime = elapsed
    animation.playbackRate = rate
    animation.onfinish = onFinish
    animation.play()
  }

  private beginRelease() {
    const releaseDuration = this.config.release.duration
    if (releaseDuration <= 0 || this.tracks.length === 0) {
      this.clearAnimations()
      return
    }

    this.releasing = true
    this.syncedPlaying = false
    this.syncedTime = NaN
    const token = ++this.releaseToken
    let pending = 0

    const handleFinish = () => {
      if (token !== this.releaseToken) {
        return
      }

      pending--
      if (pending <= 0) {
        this.clearAnimations()
      }
    }

    for (const track of this.tracks) {
      const { animation, effectiveDelay, duration, peakOffset, kind } = track
      const current = Number(animation.currentTime ?? 0)

      // Never entered its active window: cancel immediately without flashing.
      if (current <= effectiveDelay) {
        if (kind === 'lift' && this.target.baseline.from !== 0) {
          animation.pause()
        } else {
          animation.cancel()
        }
        continue
      }

      const elapsed = Math.min(duration, current - effectiveDelay)

      if (kind === 'pulse') {
        if (elapsed >= duration) {
          animation.cancel()
          continue
        }

        // Wind down toward the nearest neutral boundary so pre-peak interruptions never flash past the peak.
        const forward = elapsed >= duration * peakOffset
        const remaining = forward ? duration - elapsed : elapsed
        if (remaining <= 0) {
          animation.cancel()
          continue
        }

        const speed = Math.max(1, remaining / releaseDuration)
        pending++
        this.windDownTrack(track, elapsed, forward ? speed : -speed, handleFinish)
        continue
      }

      // Wind down baseline-holding lift directly from its current pose to rest instead of reversing back through the sin peak.
      if (elapsed <= 0) {
        if (this.target.baseline.from !== 0) {
          animation.pause()
        } else {
          animation.cancel()
        }
        continue
      }

      const progress = duration > 0 ? Math.min(1, Math.max(0, elapsed / duration)) : 1
      const { from, to } = this.target.baseline
      const currentBasePx = from + (to - from) * smoothstep(progress)
      const currentSwellEm = Math.sin(progress * Math.PI) * (track.swellEm ?? 0)
      const hasSwell = Math.abs(currentSwellEm) > 0.0005

      if (Math.abs(currentBasePx - from) <= 0.0005 && !hasSwell) {
        if (from !== 0) {
          animation.currentTime = 0
          animation.pause()
        } else {
          animation.cancel()
        }
        continue
      }

      const windDownDuration = Math.min(elapsed, releaseDuration)
      if (windDownDuration <= 0) {
        if (from !== 0) {
          animation.currentTime = 0
          animation.pause()
        } else {
          animation.cancel()
        }
        continue
      }

      animation.onfinish = null
      animation.cancel()

      const releaseAnimation = track.element.animate(
        [
          { transform: formatLiftTransform(currentBasePx, currentSwellEm, true, hasSwell) },
          { transform: formatLiftTransform(from, 0, true, hasSwell) },
        ],
        {
          duration: windDownDuration,
          delay: 0,
          fill: 'both',
          composite: 'add',
          easing: 'ease-out',
        },
      )
      track.animation = releaseAnimation
      track.effectiveDelay = 0
      pending++
      releaseAnimation.onfinish = handleFinish
    }

    if (pending === 0) {
      this.clearAnimations()
    }
  }

  /**
   * Synchronizes WAAPI emphasis tracks with line activation, playback clock, pause, and seek events.
   */
  updateState(active: boolean, lyricTime: number, playing: boolean, timeChanged = false, sharedGlowColor?: ResolvedGlowColor) {
    if (!active) {
      if (this.tracks.length === 0) {
        return
      }

      if (timeChanged) {
        this.clearAnimations()
        return
      }

      if (!this.releasing) {
        this.beginRelease()
      }
      return
    }

    if (this.target.words.length === 0) {
      return
    }

    const timeline = this.target.words[0]!.ownerDocument.timeline
    const needsCreate = this.tracks.length === 0 || this.releasing || this.tracks[0]!.animation.timeline !== timeline
    if (needsCreate) {
      this.createAnimations(sharedGlowColor)
      if (this.tracks.length === 0) {
        return
      }
    } else if (!timeChanged && playing === this.syncedPlaying && (playing || lyricTime === this.syncedTime)) {
      // Avoid nudging running compositor animations or rewriting identical paused timestamps during layout updates.
      return
    }

    const relativeTime = lyricTime - this.lineStart
    let minBaseDelay = 0
    for (const track of this.tracks) {
      if (track.baseDelay < minBaseDelay) {
        minBaseDelay = track.baseDelay
      }
    }

    // Shift delays and sample clock equally so WAAPI never receives negative delays or negative currentTime.
    const delayShift = Math.max(0, -relativeTime, -minBaseDelay)
    const localTime = relativeTime + delayShift

    for (const track of this.tracks) {
      const { animation, baseDelay, duration } = track
      const effectiveDelay = baseDelay + delayShift
      if (track.effectiveDelay !== effectiveDelay) {
        track.effectiveDelay = effectiveDelay
        animation.effect!.updateTiming({ delay: effectiveDelay })
      }

      if (animation.playbackRate !== 1) {
        animation.playbackRate = 1
      }

      // Calling play() past an animation's end rewinds it in WAAPI; finish() holds the end state cleanly.
      if (localTime >= effectiveDelay + duration) {
        if (animation.playState !== 'finished') {
          animation.finish()
        }
        continue
      }

      animation.currentTime = localTime
      if (playing) {
        if (animation.playState !== 'running') {
          animation.play()
        }
      } else {
        animation.pause()
      }
    }

    this.syncedPlaying = playing
    this.syncedTime = lyricTime
  }

  /**
   * Cancels all native animations and restores cleared inline styles.
   */
  dispose() {
    this.clearAnimations(false)
    for (const word of this.target.words) {
      word.style.translate = ''
    }
  }
}
