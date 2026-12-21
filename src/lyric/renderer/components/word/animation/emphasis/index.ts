import type { TimeRange } from '@gondola-lyrics/model/common'
import type { WordEmphasisConfigRequired } from '@root/lyric/renderer/components/word/config'
import type { TimeCue } from '@root/lyric/renderer/timeline'
import type { EmphasisFloatBaseline, EmphasisTarget } from './curve'
import type { ActiveEmphasisVariant } from './trigger'

import { resolveWordEmphasisConfig } from '@root/lyric/renderer/components/word/config'

import { CurveEmphasisDriver } from './curve'
import { SpringEmphasisDriver } from './spring'

export type { ActiveEmphasisVariant, EmphasisUnit, EmphasisVariant } from './trigger'
export { evaluateEmphasisUnit, groupWordUnits, hasModelEmphasis } from './trigger'

const DEFAULT_INLINE_PADDING_EM = 0.25
const GLOW_HALO_MULTIPLIER = 1.6
const MAX_SPREAD_CHARS = 10

interface EmphasisDriver {
  readonly cue?: TimeCue
  readonly measuredWidthFactor?: number
  read?: () => void
  updateState: (active: boolean, lyricTime: number, playing: boolean, timeChanged?: boolean) => void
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

const round = (value: number): number => {
  return Math.round(value * 1000) / 1000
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
      inlineEm: DEFAULT_INLINE_PADDING_EM,
      blockEm: round(Math.max(0, liftExtra)),
    }
  }

  const maxIntensity = config.intensity.max
  const scaleExtra = scale.enabled ? Math.max(0, scale.amount * maxIntensity) : 0
  const halfSpan = Math.max(0, Math.min(charCount, MAX_SPREAD_CHARS) - 1) / 2
  const spreadInline = spread.enabled ? Math.abs(spread.horizontal) * maxIntensity * halfSpan : 0
  const spreadBlock = spread.enabled ? Math.abs(spread.vertical) * maxIntensity : 0
  const glowExtra = glow.enabled && glow.opacity > 0 ? glow.radius * GLOW_HALO_MULTIPLIER : 0

  return {
    inlineEm: round(Math.max(DEFAULT_INLINE_PADDING_EM, glowExtra + spreadInline + scaleExtra * 0.5)),
    blockEm: round(Math.max(0, glowExtra + liftExtra + spreadBlock + scaleExtra * 0.5)),
  }
}

/**
 * Coordinates customizable vocal emphasis animations for a timed word or grouped syllable unit.
 */
export class EmphasisAnimation {
  private readonly target: EmphasisTarget
  private driver: EmphasisDriver
  private proxyCue?: TimeCue
  private widthFactor = 1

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
   * Replaces the underlying motion driver in place with updated parameters without rebuilding word DOM nodes.
   *
   * Returns true when timeline cue registration or boundaries changed and `RenderTimeline` must be refreshed.
   */
  updateConfig(rawConfig: Readonly<WordEmphasisConfigRequired>): boolean {
    if (this.driver.measuredWidthFactor !== undefined) {
      this.widthFactor = this.driver.measuredWidthFactor
    }

    this.driver.dispose()
    const config = resolveWordEmphasisConfig(rawConfig)
    this.driver = this.createDriver(config)
    return this.syncProxyCue()
  }

  /**
   * Reads layout metrics during the renderer's batched read pass when required by the active driver.
   */
  read() {
    this.driver.read?.()
    if (this.driver.measuredWidthFactor !== undefined) {
      this.widthFactor = this.driver.measuredWidthFactor
    }
  }

  /**
   * Synchronizes emphasis playback, pause, seek, and deactivation wind-down with the line's active state.
   */
  updateState(active: boolean, lyricTime: number, playing: boolean, timeChanged = false) {
    this.driver.updateState(active, lyricTime, playing, timeChanged)
  }

  /**
   * Cancels native or spring emphasis animations and clears inline styles.
   */
  dispose() {
    this.driver.dispose()
  }
}
