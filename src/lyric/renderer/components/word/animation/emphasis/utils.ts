/**
 * Default horizontal `.wipe` safety padding in `em`, matching the base rule in `word/style.scss`.
 */
export const DEFAULT_WIPE_INLINE_EM = 0.25

/**
 * Minimum natural period in milliseconds shared by spring emphasis configuration and physics integration.
 */
export const MIN_SPRING_PERIOD_MS = 100

/**
 * Lower bound for the spring fan spread width scaling factor derived from measured glyph width.
 */
export const MIN_SPRING_WIDTH_FACTOR = 0.5

/**
 * Upper bound for the spring fan spread width scaling factor derived from measured glyph width.
 */
export const MAX_SPRING_WIDTH_FACTOR = 1.5

/**
 * Clamps a numeric value to `[min, max]`.
 */
export const clamp = (value: number, min: number, max: number): number => {
  return Math.min(max, Math.max(min, value))
}

/**
 * Clamps a finite numeric value to `[0, 1]`, falling back to `0` for non-finite inputs.
 */
export const clamp01 = (value: number): number => {
  return clamp(Number.isFinite(value) ? value : 0, 0, 1)
}

/**
 * Rounds a number to three decimal places for concise CSS transform and shadow serialization.
 */
export const round = (value: number): number => {
  return Math.round(value * 1000) / 1000
}
