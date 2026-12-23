import type { TimeRange } from '@gondola-lyrics/model/common'
import type { WordEmphasisConfigRequired } from '@root/lyric/renderer/components/word/config'
import type { TimeCue } from '@root/lyric/renderer/timeline'
import type { ResolvedGlowColor } from './color'
import type { EmphasisFloatBaseline, EmphasisTarget } from './curve'
import type { ActiveEmphasisVariant } from './trigger'

import { resolveWordEmphasisConfig } from '@root/lyric/renderer/components/word/config'

import { CurveEmphasisDriver } from './curve'
import { SpringEmphasisDriver } from './spring'
import { DEFAULT_WIPE_INLINE_EM, MAX_SPRING_WIDTH_FACTOR, round } from './utils'

export type { ResolvedGlowColor } from './color'
export type { ActiveEmphasisVariant, EmphasisUnit, EmphasisVariant } from './trigger'
export { resolveGlowColor } from './color'
export { evaluateEmphasisUnit, groupWordUnits, hasModelEmphasis } from './trigger'
export { DEFAULT_WIPE_INLINE_EM } from './utils'

const GLOW_HALO_MULTIPLIER = 1.6
const MIN_SPREAD_CHAR_CAP = 10
const CENTERED_ORIGIN_RE = /^(?:center(?:\s+center)?|50%(?:\s+50%)?)$/i

interface EmphasisDriver {
  readonly cue?: TimeCue
  readonly measuredWidthFactor?: number
  read?: () => void
  apply?: () => void
  updateState: (active: boolean, lyricTime: number, playing: boolean, timeChanged?: boolean, sharedGlowColor?: ResolvedGlowColor) => void
  dispose: () => void
}

export interface EmphasisPadding {
  /**
   * Horizontal safety padding in `em` required on `.wipe` to prevent clipping scale, spread, and glow.
   */
  readonly inlineEm: number
  /**
   * Vertical safety padding in `em` required on `.wipe` to prevent clipping scale, lift, and glow.
   */
  readonly blockEm: number
}

const isSameRange = (a: TimeRange | undefined, b: TimeRange | undefined): boolean => {
  if (!a || !b) {
    return a === b
  }

  return a.start === b.start && a.end === b.end
}

/**
 * Computes relative `em` safety padding for `.wipe` from the active emphasis configuration, character count, and variant.
 */
export const computeEmphasisPadding = (
  rawConfig: Readonly<WordEmphasisConfigRequired>,
  charCount: number,
  background: boolean,
  variant: ActiveEmphasisVariant = 'full',
): EmphasisPadding => {
  const config = resolveWordEmphasisConfig(rawConfig)
  const { scale, spread, glow, lift } = config.effects
  const liftExtra = lift.enabled ? Math.abs(lift.offset) * (background ? lift.backgroundScale : 1) : 0

  if (variant === 'wave') {
    return {
      inlineEm: DEFAULT_WIPE_INLINE_EM,
      blockEm: round(Math.max(0, liftExtra)),
    }
  }

  const maxIntensity = config.intensity.max
  const scaleExtra = scale.enabled ? Math.max(0, scale.amount * maxIntensity) : 0
  // Centered scaling overflows equally to both sides; off-center origins can overflow the full amount on one side.
  const scaleOriginFactor = CENTERED_ORIGIN_RE.test(scale.origin.trim()) ? 0.5 : 1
  const spreadCharCap = Math.max(MIN_SPREAD_CHAR_CAP, config.trigger.maxChars)
  const halfSpan = Math.max(0, Math.min(charCount, spreadCharCap) - 1) / 2
  const widthFactorHeadroom = config.driver.mode === 'spring' ? MAX_SPRING_WIDTH_FACTOR : 1
  const spreadInline = spread.enabled ? Math.abs(spread.horizontal) * maxIntensity * halfSpan * widthFactorHeadroom : 0
  const spreadBlock = spread.enabled ? Math.abs(spread.vertical) * maxIntensity : 0
  const glowExtra = glow.enabled && glow.opacity > 0 ? glow.radius * GLOW_HALO_MULTIPLIER : 0

  return {
    inlineEm: round(Math.max(DEFAULT_WIPE_INLINE_EM, glowExtra + spreadInline + scaleExtra * scaleOriginFactor)),
    blockEm: round(Math.max(0, glowExtra + liftExtra + spreadBlock + scaleExtra * scaleOriginFactor)),
  }
}

/**
 * Coordinates customizable vocal emphasis animations for a timed word or grouped syllable unit.
 */
export class EmphasisAnimation {
  private target: EmphasisTarget
  private driver: EmphasisDriver
  private proxyCue?: TimeCue
  private widthFactor = 1
  private hasMeasuredWidth = false

  constructor(
    words: readonly HTMLElement[],
    chars: readonly HTMLElement[],
    range: TimeRange,
    block: TimeRange | undefined,
    background: boolean,
    isLastWord: boolean,
    rawConfig: Readonly<WordEmphasisConfigRequired>,
    variant: ActiveEmphasisVariant = 'full',
    baseline: EmphasisFloatBaseline = { from: 0, to: 0 },
    activeColor = 'currentColor',
  ) {
    this.target = {
      words,
      chars,
      range,
      block,
      background,
      isLastWord,
      variant,
      baseline,
      activeColor,
    }

    const config = resolveWordEmphasisConfig(rawConfig)
    this.driver = this.createDriver(config)
    this.syncProxyCue()
  }

  private createDriver(config: Readonly<WordEmphasisConfigRequired>): EmphasisDriver {
    if (config.driver.mode === 'spring') {
      return new SpringEmphasisDriver(this.target, config, this.widthFactor)
    }

    return new CurveEmphasisDriver(this.target, config)
  }

  private syncProxyCue(): boolean {
    const nextCue = this.driver.cue
    const previousRange = this.proxyCue?.range

    if (!nextCue) {
      if (!this.proxyCue) {
        return false
      }

      this.proxyCue = undefined
      return true
    }

    // Reuse the proxy cue when its timeline bounds are unchanged so spring tweaks skip RenderTimeline rebuilds.
    if (this.proxyCue && isSameRange(previousRange, nextCue.range)) {
      return false
    }

    this.proxyCue = {
      range: nextCue.range,
      update: (lyricTime, playing, now) => {
        return this.driver.cue ? this.driver.cue.update(lyricTime, playing, now) : false
      },
    }
    return true
  }

  /**
   * Frame-stepped timeline cues required by the active driver (empty for WAAPI curve drivers).
   */
  get cues(): readonly TimeCue[] {
    return this.proxyCue ? [this.proxyCue] : []
  }

  /**
   * Whether the active driver requires a batched `read()` pass to measure glyph width scaling.
   */
  get needsRead(): boolean {
    return this.driver.read !== undefined && !this.hasMeasuredWidth
  }

  /**
   * Replaces the underlying motion driver in place with updated parameters without rebuilding word DOM nodes.
   *
   * Returns true when timeline cue registration or boundaries changed and `RenderTimeline` must be refreshed.
   */
  updateConfig(rawConfig: Readonly<WordEmphasisConfigRequired>, activeColor = this.target.activeColor): boolean {
    if (this.driver.measuredWidthFactor !== undefined) {
      this.widthFactor = this.driver.measuredWidthFactor
    }

    this.driver.dispose()
    if (activeColor !== this.target.activeColor) {
      this.target = { ...this.target, activeColor }
    }

    const config = resolveWordEmphasisConfig(rawConfig)
    this.driver = this.createDriver(config)
    return this.syncProxyCue()
  }

  /**
   * Reads layout metrics during the renderer's batched read pass when required by the active driver.
   */
  read() {
    if (!this.driver.read) {
      return
    }

    this.driver.read()
    this.hasMeasuredWidth = true
    if (this.driver.measuredWidthFactor !== undefined) {
      this.widthFactor = this.driver.measuredWidthFactor
    }
  }

  /**
   * Writes style updates deferred from a batched `read()` pass.
   */
  apply() {
    this.driver.apply?.()
  }

  /**
   * Synchronizes emphasis playback, pause, seek, and deactivation wind-down with the line's active state.
   */
  updateState(active: boolean, lyricTime: number, playing: boolean, timeChanged = false, sharedGlowColor?: ResolvedGlowColor) {
    this.driver.updateState(active, lyricTime, playing, timeChanged, sharedGlowColor)
  }

  /**
   * Cancels native or spring emphasis animations and clears inline styles.
   */
  dispose() {
    this.driver.dispose()
  }
}
