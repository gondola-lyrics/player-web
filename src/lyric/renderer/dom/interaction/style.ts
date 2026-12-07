import type { RendererInteractionConfigRequired } from './config'

import { buildLineVariableKey } from '@root/lyric/renderer/dom/css'

import { DEFAULT } from './config'

/**
 * Builds feedback variables independently of the mode's content styles.
 */
export const buildInteractionStyle = ({ line: { background } }: RendererInteractionConfigRequired): Record<string, string> => {
  const defaults = DEFAULT.line.background
  const radius = Number.isFinite(background.radius) ? background.radius : defaults.radius
  const hoverOpacity = Number.isFinite(background.hoverOpacity) ? background.hoverOpacity : defaults.hoverOpacity
  const pressedOpacity = Number.isFinite(background.pressedOpacity) ? background.pressedOpacity : defaults.pressedOpacity
  const duration = Number.isFinite(background.transition.duration) ? background.transition.duration : defaults.transition.duration

  return {
    [buildLineVariableKey('line-interaction-background-color')]: background.color,
    [buildLineVariableKey('line-interaction-background-radius')]: `${Math.max(0, radius)}px`,
    [buildLineVariableKey('line-interaction-background-hover-opacity')]: String(Math.min(1, Math.max(0, hoverOpacity))),
    [buildLineVariableKey('line-interaction-background-pressed-opacity')]: String(Math.min(1, Math.max(0, pressedOpacity))),
    [buildLineVariableKey('line-interaction-background-transition')]:
      background.transition.enabled && duration > 0 ? `opacity ${duration}ms ${background.transition.easing}` : 'none',
  }
}
