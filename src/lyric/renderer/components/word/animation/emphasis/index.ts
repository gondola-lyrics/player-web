import type { TimeRange } from '@gondola-lyrics/model/common'
import type { WordEmphasisConfigRequired } from '@root/lyric/renderer/components/word/config'
import type { TimeCue } from '@root/lyric/renderer/timeline'
import type { EmphasisFloatBaseline } from './curve'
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
  /**
   * Frame-stepped timeline cues required by the active driver (empty for WAAPI curve drivers).
   */
  readonly cues: readonly TimeCue[]
  private readonly driver: EmphasisDriver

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
    const config = resolveWordEmphasisConfig(rawConfig)
    const target = {
      words,
      chars,
      range,
      block,
      background,
      isLastWord,
      variant,
      baseline,
    }

    this.driver = config.driver.mode === 'spring' ? new SpringEmphasisDriver(target, config) : new CurveEmphasisDriver(target, config)
    this.cues = this.driver.cue ? [this.driver.cue] : []
  }

  /**
   * Reads layout metrics during the renderer's batched read pass when required by the active driver.
   */
  read() {
    this.driver.read?.()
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
