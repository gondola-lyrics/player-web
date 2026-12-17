import type { ContentStyle } from '@root/lyric/renderer/components/line/config'
import type { NestedKeys } from '@root/utils'
import type { ListModeConfigManager } from './config'

import { DEFAULT } from '@root/lyric/renderer/components/line/config'
import { resolveInterludeConfig } from '@root/lyric/renderer/components/line/interlude/config'
import { INTERACTION_STYLE, buildInteractionStyle } from '@root/lyric/renderer/components/line/interaction/style'
import { LINE_STYLES } from '@root/lyric/renderer/components/line/style'
import { buildLineVariableKey } from '@root/lyric/renderer/style/css'

import { DEFAULT as LIST_DEFAULT } from './config'

import listStyle from './style.scss?inline'

/**
 * Returns static CSS modules for the shared line components, interaction states, and list layout.
 */
export const getListStyles = (): readonly string[] => {
  return [...LINE_STYLES, INTERACTION_STYLE, listStyle]
}

const FONT_SIZE = buildLineVariableKey('line-normal-base-font-size')
const FONT_FAMILY = buildLineVariableKey('line-normal-base-font-family')
const FONT_WEIGHT = buildLineVariableKey('line-normal-base-font-weight')
const DUET_INSET = buildLineVariableKey('line-duet-inset')
const INTERLUDE_DOT_SIZE = buildLineVariableKey('line-interlude-dot-size')
const INTERLUDE_DOT_GAP = buildLineVariableKey('line-interlude-dot-gap')
const INTERLUDE_DOT_COLOR = buildLineVariableKey('line-interlude-dot-color')
const INTERLUDE_DOT_SPREAD = buildLineVariableKey('line-interlude-dot-spread')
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
  INTERLUDE_DOT_SIZE,
  INTERLUDE_DOT_GAP,
  buildLineVariableKey('line-normal-annotation-roman-font-size'),
  buildLineVariableKey('line-normal-annotation-roman-font-family'),
  buildLineVariableKey('line-normal-annotation-roman-font-weight'),
  buildLineVariableKey('line-normal-annotation-translate-font-size'),
  buildLineVariableKey('line-normal-annotation-translate-font-family'),
  buildLineVariableKey('line-normal-annotation-translate-font-weight'),
] as const

/**
 * Builds row, annotation, duet, interlude, and interaction CSS variables for the list mode.
 */
export const buildListStyle = (config: ListModeConfigManager): Record<string, string> => {
  const { content, interaction, layout } = config.current
  const { size, family, weight } = content.style.font
  const fontSize = Number.isFinite(size) && size > 0 ? size : DEFAULT.style.font.size
  const inset = layout.duet.inset
  const interlude = resolveInterludeConfig(content.interlude)
  const variables: Record<string, string> = {
    ...buildInteractionStyle(interaction),
    [FONT_SIZE]: `${fontSize}px`,
    [FONT_FAMILY]: family || 'inherit',
    [FONT_WEIGHT]: String(Number.isFinite(weight) ? weight : DEFAULT.style.font.weight),
    [DUET_INSET]: `${Number.isFinite(inset) ? Math.min(50, Math.max(0, inset)) : LIST_DEFAULT.layout.duet.inset}%`,
    [INTERLUDE_DOT_SIZE]: `${interlude.dot.size}px`,
    [INTERLUDE_DOT_GAP]: `${interlude.dot.gap}px`,
    [INTERLUDE_DOT_COLOR]: interlude.dot.color,
    [INTERLUDE_DOT_SPREAD]: String(interlude.animation.pulse.spread),
  }

  for (const state of STYLE_STATES) {
    const { color, opacity } = content.style.states[state]
    variables[STYLE_VARIABLES[state].color] = color
    variables[STYLE_VARIABLES[state].opacity] = String(opacity)
  }

  for (const kind of ['roman', 'translate'] as const) {
    const resolve = <Key extends NestedKeys<ContentStyle>>(key: Key) => {
      return config.resolve(`content.annotation.${kind}.style.${key}`, `content.annotation.style.${key}`)
    }
    const prefix = `line-normal-annotation-${kind}`
    const annotationSize = resolve('font.size')
    const annotationFamily = resolve('font.family')
    const annotationWeight = resolve('font.weight')
    // Relative sizes preserve the background vocal's scale even for explicit pixel settings.
    variables[buildLineVariableKey(`${prefix}-font-size`)] =
      typeof annotationSize === 'number' && Number.isFinite(annotationSize) && annotationSize > 0 ? `${annotationSize / fontSize}em` : '0.65em'
    variables[buildLineVariableKey(`${prefix}-font-family`)] = annotationFamily || 'inherit'
    variables[buildLineVariableKey(`${prefix}-font-weight`)] =
      typeof annotationWeight === 'number' && Number.isFinite(annotationWeight) ? String(annotationWeight) : 'inherit'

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
