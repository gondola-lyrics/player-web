import type { WordEmphasisConfigRequired } from '@root/lyric/renderer/components/word/config'

// Normalized AMLL power-curve weights (0.6 / 1.2 for main, 0.5 / 0.8 for glow) so output spans [0, 1].
const POWER_MAIN_WEIGHT = 0.5
const POWER_GLOW_WEIGHT = 0.625

export interface EmphasisIntensity {
  /**
   * Effective emphasis duration in milliseconds (clamped by `minDuration` and scaled for last-word amplification).
   */
  readonly duration: number
  /**
   * Normalized main intensity in `[min, max]` (`0..1`) applied to scale and spread channels.
   */
  readonly main: number
  /**
   * Normalized glow intensity in `[0, 1]` applied to glow radius and opacity.
   */
  readonly glow: number
}

const clamp = (value: number, min: number, max: number): number => {
  return Math.min(max, Math.max(min, value))
}

const clamp01 = (value: number): number => {
  return clamp(value, 0, 1)
}

const powerCurve = (duration: number, reference: number, weight: number): number => {
  const ratio = duration / reference
  return (ratio > 1 ? Math.sqrt(ratio) : ratio ** 3) * weight
}

const linearCurve = (duration: number, reference: number): number => {
  return clamp01(duration / reference)
}

/**
 * Computes effective emphasis duration and normalized `[0, 1]` main and glow intensities from word duration.
 */
export const computeEmphasisIntensity = (
  rawDuration: number,
  intensity: Readonly<WordEmphasisConfigRequired['intensity']>,
  lastWord: Readonly<WordEmphasisConfigRequired['lastWord']>,
  isLastWord: boolean,
): EmphasisIntensity => {
  const baseDuration = Math.max(intensity.minDuration, Number.isFinite(rawDuration) ? rawDuration : 0)

  let main: number
  let glow: number

  if (intensity.mode === 'linear') {
    main = linearCurve(baseDuration, intensity.scaleReference)
    glow = linearCurve(baseDuration, intensity.glowReference)
  } else if (intensity.mode === 'fixed') {
    main = 1
    glow = 1
  } else {
    main = powerCurve(baseDuration, intensity.scaleReference, POWER_MAIN_WEIGHT)
    glow = powerCurve(baseDuration, intensity.glowReference, POWER_GLOW_WEIGHT)
  }

  let duration = baseDuration
  if (isLastWord && lastWord.enabled) {
    main *= lastWord.intensityScale
    glow *= lastWord.glowScale
    duration *= lastWord.durationScale
  }

  return {
    duration: Number.isFinite(duration) ? duration : 0,
    main: clamp(main, intensity.min, intensity.max),
    glow: clamp01(glow),
  }
}
