import type { RendererContainerConfigRequired } from './config'

import { buildRootVariableKey } from '@root/lyric/renderer/style/css'

import { DEFAULT } from './config'

import containerStyle from './style.scss?inline'

export const CONTAINER_STYLE = containerStyle

const normalizeRange = (value: number, fallback: number): number => {
  return Number.isFinite(value) ? Math.min(50, Math.max(0, value)) : fallback
}

const buildAxisMask = (direction: 'bottom' | 'right', start: number, end: number): string => {
  const stops = [`${start > 0 ? 'transparent' : '#000'} 0%`]
  if (start > 0) {
    stops.push(`#000 ${start}%`)
  }
  if (end > 0) {
    stops.push(`#000 ${100 - end}%`, 'transparent 100%')
  } else {
    stops.push('#000 100%')
  }

  return `linear-gradient(to ${direction}, ${stops.join(', ')})`
}

/**
 * Builds independent viewport mask layers so disabled edges stay fully opaque.
 * The stylesheet intersects the axes to preserve fading at corners.
 */
export const buildContainerStyle = ({ fade }: RendererContainerConfigRequired): Record<string, string> => {
  const masks: string[] = []
  if (fade.enabled) {
    const top = normalizeRange(fade.top, DEFAULT.fade.top)
    const bottom = normalizeRange(fade.bottom, DEFAULT.fade.bottom)
    const left = normalizeRange(fade.left, DEFAULT.fade.left)
    const right = normalizeRange(fade.right, DEFAULT.fade.right)

    if (top > 0 || bottom > 0) {
      masks.push(buildAxisMask('bottom', top, bottom))
    }
    if (left > 0 || right > 0) {
      masks.push(buildAxisMask('right', left, right))
    }
  }

  return { [buildRootVariableKey('container-fade-mask')]: masks.length > 0 ? masks.join(', ') : 'none' }
}
