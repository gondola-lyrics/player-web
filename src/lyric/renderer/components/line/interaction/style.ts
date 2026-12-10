import type { RendererInteractionConfigRequired } from './config'

import { buildLineVariableKey } from '@root/lyric/renderer/style/css'

import { DEFAULT } from './config'

import interactionStyle from './style.scss?inline'

export const INTERACTION_STYLE = interactionStyle

const clearSelection = (element: HTMLElement) => {
  const selection = element.ownerDocument.getSelection()
  if (!selection || selection.isCollapsed) {
    return
  }

  for (let index = 0; index < selection.rangeCount; index++) {
    const range = selection.getRangeAt(index)
    if (!element.contains(range.startContainer) || !element.contains(range.endContainer)) {
      return
    }
  }

  // Hidden ranges still suppress line clicks after user-select changes to none.
  selection.removeAllRanges()
}

/**
 * Synchronizes line interaction attributes on the host viewport element.
 */
export const applyLineInteraction = (element: HTMLElement, interaction: RendererInteractionConfigRequired) => {
  const selectable = interaction.line.enabled && interaction.line.selection.enabled
  if (!selectable && element.hasAttribute('line-selectable')) {
    clearSelection(element)
  }

  element.toggleAttribute('line-interactive', interaction.line.enabled)
  element.toggleAttribute('line-interaction-background', interaction.line.background.enabled)
  element.toggleAttribute('line-selectable', selectable)
}

/**
 * Removes line interaction attributes when a line-based mode unmounts from the host viewport.
 */
export const clearLineInteraction = (element: HTMLElement) => {
  if (element.hasAttribute('line-selectable')) {
    clearSelection(element)
  }

  element.removeAttribute('line-interactive')
  element.removeAttribute('line-interaction-background')
  element.removeAttribute('line-selectable')
}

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
