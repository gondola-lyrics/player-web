import type { ContentStyle } from '@root/lyric/renderer/dom/components/line/config'
import type { LyricDomRendererConfigManager } from '@root/lyric/renderer/dom/config'
import type { NestedKeys } from '@root/utils'

import { DEFAULT } from '@root/lyric/renderer/dom/components/line/config'
import { buildLineVariableKey } from '@root/lyric/renderer/dom/css'

import { DEFAULT as LIST_DEFAULT } from './config'

const FONT_SIZE = buildLineVariableKey('line-normal-base-font-size')
const FONT_FAMILY = buildLineVariableKey('line-normal-base-font-family')
const FONT_WEIGHT = buildLineVariableKey('line-normal-base-font-weight')
const DUET_INSET = buildLineVariableKey('line-duet-inset')
const STYLE_STATES = ['normal', 'active', 'played'] as const
const STYLE_VARIABLES = {
  normal: {
    color: buildLineVariableKey('line-normal-main-syllable-color'),
    opacity: buildLineVariableKey('line-normal-main-syllable-opacity'),
  },
  active: {
    color: buildLineVariableKey('line-normal-main-syllable-active-color'),
    opacity: buildLineVariableKey('line-normal-main-syllable-active-opacity'),
  },
  played: {
    color: buildLineVariableKey('line-normal-main-syllable-played-color'),
    opacity: buildLineVariableKey('line-normal-main-syllable-played-opacity'),
  },
}

export const LAYOUT_STYLE_KEYS = [
  FONT_SIZE,
  FONT_FAMILY,
  FONT_WEIGHT,
  DUET_INSET,
  ...(['roman', 'translate'] as const).flatMap((kind) => {
    return ['size', 'family', 'weight'].map((field) => buildLineVariableKey(`line-normal-annotation-${kind}-font-${field}`))
  }),
] as const

/**
 * Builds row CSS variables, resolving omitted list settings against the shared content style.
 */
export const buildListStyle = (config: LyricDomRendererConfigManager): Record<string, string> => {
  const size = config.resolve('modes.list.content.style.font.size', 'common.content.style.font.size')
  const family = config.resolve('modes.list.content.style.font.family', 'common.content.style.font.family')
  const weight = config.resolve('modes.list.content.style.font.weight', 'common.content.style.font.weight')
  const fontSize = Number.isFinite(size) && size > 0 ? size : DEFAULT.style.font.size
  const inset = config.current.modes.list.layout.duet.inset
  const variables: Record<string, string> = {
    [FONT_SIZE]: `${fontSize}px`,
    [FONT_FAMILY]: family || 'inherit',
    [FONT_WEIGHT]: String(Number.isFinite(weight) ? weight : DEFAULT.style.font.weight),
    [DUET_INSET]: `${Number.isFinite(inset) ? Math.min(50, Math.max(0, inset)) : LIST_DEFAULT.layout.duet.inset}%`,
  }

  for (const state of STYLE_STATES) {
    const color = config.resolve(`modes.list.content.style.states.${state}.color`, `common.content.style.states.${state}.color`)
    const opacity = config.resolve(`modes.list.content.style.states.${state}.opacity`, `common.content.style.states.${state}.opacity`)
    variables[STYLE_VARIABLES[state].color] = color
    variables[STYLE_VARIABLES[state].opacity] = String(opacity)
  }

  for (const kind of ['roman', 'translate'] as const) {
    const resolve = <Key extends NestedKeys<ContentStyle>>(key: Key) => {
      return config.resolve(
        `modes.list.content.annotation.${kind}.style.${key}`,
        `common.content.annotation.${kind}.style.${key}`,
        `modes.list.content.annotation.style.${key}`,
        `common.content.annotation.style.${key}`,
      )
    }
    const prefix = `line-normal-annotation-${kind}`
    const size = resolve('font.size')
    const family = resolve('font.family')
    const weight = resolve('font.weight')
    // Relative sizes preserve the background vocal's scale even for explicit pixel settings.
    variables[buildLineVariableKey(`${prefix}-font-size`)] =
      typeof size === 'number' && Number.isFinite(size) && size > 0 ? `${size / fontSize}em` : '0.65em'
    variables[buildLineVariableKey(`${prefix}-font-family`)] = family || 'inherit'
    variables[buildLineVariableKey(`${prefix}-font-weight`)] = typeof weight === 'number' && Number.isFinite(weight) ? String(weight) : 'inherit'

    for (const state of STYLE_STATES) {
      const suffix = state === 'normal' ? '' : `-${state}`
      const color = resolve(`states.${state}.color`)
      const opacity = resolve(`states.${state}.opacity`)
      variables[buildLineVariableKey(`${prefix}${suffix}-color`)] = color ?? `var(${STYLE_VARIABLES[state].color})`
      variables[buildLineVariableKey(`${prefix}${suffix}-opacity`)] =
        opacity === undefined ? `var(${STYLE_VARIABLES[state].opacity})` : String(opacity)
    }
  }

  return variables
}
