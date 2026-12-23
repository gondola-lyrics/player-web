import { clamp01, round } from './utils'

const RGB_FUNCTION_RE = /^rgba?\(\s*([^)]+)\s*\)$/i
const HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i
const FALLBACK_GLOW_COLOR = '#ffffff'

export type ResolvedGlowColor =
  | { readonly kind: 'rgba'; readonly r: number; readonly g: number; readonly b: number; readonly a: number }
  | { readonly kind: 'css'; readonly value: string }

const roundPercent = (value: number): number => {
  return Math.round(value * 1000) / 10
}

const isCurrentColorKeyword = (value: string): boolean => {
  const trimmed = value.trim()
  return trimmed.length === 0 || trimmed.toLowerCase() === 'currentcolor'
}

const parseChannel = (token: string): number | null => {
  if (token.endsWith('%')) {
    const percent = Number.parseFloat(token.slice(0, -1))
    return Number.isFinite(percent) ? Math.round(clamp01(percent / 100) * 255) : null
  }

  const value = Number.parseFloat(token)
  return Number.isFinite(value) ? Math.round(Math.min(255, Math.max(0, value))) : null
}

const parseAlpha = (token: string): number | null => {
  if (token.endsWith('%')) {
    const percent = Number.parseFloat(token.slice(0, -1))
    return Number.isFinite(percent) ? clamp01(percent / 100) : null
  }

  const value = Number.parseFloat(token)
  return Number.isFinite(value) ? clamp01(value) : null
}

const parseHexColor = (value: string): ResolvedGlowColor | null => {
  const match = HEX_RE.exec(value)
  if (!match) {
    return null
  }

  const hex = match[1]!
  if (hex.length === 3 || hex.length === 4) {
    const r = Number.parseInt(hex[0]! + hex[0]!, 16)
    const g = Number.parseInt(hex[1]! + hex[1]!, 16)
    const b = Number.parseInt(hex[2]! + hex[2]!, 16)
    const a = hex.length === 4 ? Number.parseInt(hex[3]! + hex[3]!, 16) / 255 : 1
    return { kind: 'rgba', r, g, b, a }
  }

  const r = Number.parseInt(hex.slice(0, 2), 16)
  const g = Number.parseInt(hex.slice(2, 4), 16)
  const b = Number.parseInt(hex.slice(4, 6), 16)
  const a = hex.length === 8 ? Number.parseInt(hex.slice(6, 8), 16) / 255 : 1
  return { kind: 'rgba', r, g, b, a }
}

const parseRgbColor = (value: string): ResolvedGlowColor | null => {
  const match = RGB_FUNCTION_RE.exec(value)
  if (!match) {
    return null
  }

  const body = match[1]!
  let channels: string[]
  let alphaToken: string | undefined

  if (body.includes(',')) {
    const parts = body.split(',').map((part) => part.trim())
    if (parts.length !== 3 && parts.length !== 4) {
      return null
    }
    channels = parts.slice(0, 3)
    alphaToken = parts[3]
  } else {
    const slashParts = body.split('/')
    if (slashParts.length > 2) {
      return null
    }
    channels = slashParts[0]!.trim().split(/\s+/)
    if (channels.length !== 3) {
      return null
    }
    alphaToken = slashParts[1]?.trim()
  }

  const r = parseChannel(channels[0]!)
  const g = parseChannel(channels[1]!)
  const b = parseChannel(channels[2]!)
  const a = alphaToken !== undefined ? parseAlpha(alphaToken) : 1
  if (r === null || g === null || b === null || a === null) {
    return null
  }

  return { kind: 'rgba', r, g, b, a }
}

/**
 * Resolves a configured glow color so `'currentColor'` becomes a concrete RGB value without forcing redundant style reads.
 *
 * Chromium degrades `color-mix(in srgb, currentColor ..., transparent)` inside `text-shadow` to discrete 50% steps in WAAPI.
 * Concrete `rgba()` values interpolate smoothly across every frame.
 */
export const resolveGlowColor = (color: string, activeColor?: string, element?: HTMLElement): ResolvedGlowColor => {
  let effective = color.trim()
  if (isCurrentColorKeyword(effective)) {
    const configuredActive = activeColor?.trim() ?? ''
    if (!isCurrentColorKeyword(configuredActive)) {
      effective = configuredActive
    } else {
      const computed = element?.ownerDocument?.defaultView?.getComputedStyle(element).color?.trim()
      effective = computed || FALLBACK_GLOW_COLOR
    }
  }

  return parseRgbColor(effective) ?? parseHexColor(effective) ?? { kind: 'css', value: effective }
}

/**
 * Formats a resolved glow color at the requested opacity multiplier.
 */
export const formatGlowColor = (color: ResolvedGlowColor, alpha: number): string => {
  const clamped = clamp01(alpha)
  if (color.kind === 'rgba') {
    return `rgba(${color.r}, ${color.g}, ${color.b}, ${round(color.a * clamped)})`
  }

  return `color-mix(in srgb, ${color.value} ${roundPercent(clamped)}%, transparent)`
}

/**
 * Formats a symmetrical zero-offset CSS `text-shadow` glow value in `em` units.
 */
export const buildGlowShadow = (radiusEm: number, color: ResolvedGlowColor, alpha: number): string => {
  const radius = round(Math.max(0, radiusEm))
  return `0 0 ${radius}em ${formatGlowColor(color, alpha)}`
}
