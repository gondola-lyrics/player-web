const roundPercent = (value: number): number => {
  return Math.round(value * 1000) / 10
}

/**
 * Produces a CSS color expression at the requested alpha while preserving `'currentColor'` and CSS variable compatibility.
 * Interpolating between two `color-mix` stops with the same base color avoids darkened mid-frames in WAAPI transitions.
 */
export const mixGlowColor = (color: string, alpha: number): string => {
  const base = color.trim() || 'currentColor'
  const clamped = Math.min(1, Math.max(0, Number.isFinite(alpha) ? alpha : 0))
  return `color-mix(in srgb, ${base} ${roundPercent(clamped)}%, transparent)`
}

/**
 * Formats a symmetrical zero-offset CSS `text-shadow` glow value in `em` units.
 */
export const buildGlowShadow = (radiusEm: number, color: string, alpha: number): string => {
  const radius = Math.round(Math.max(0, radiusEm) * 1000) / 1000
  return `0 0 ${radius}em ${mixGlowColor(color, alpha)}`
}
