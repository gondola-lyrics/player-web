import type { RuntimeStyleScope } from '@root/lyric/renderer/style/runtime'

import { INSTANCE_ID_ATTRIBUTE, buildClassName } from '@root/lyric/renderer/style/css'
import { RuntimeStyles } from '@root/lyric/renderer/style/runtime'

export class Container {
  readonly element: HTMLDivElement

  private readonly runtimeStyles: RuntimeStyles
  private readonly containerStyles: RuntimeStyleScope
  private readonly modeStyles: RuntimeStyleScope
  private readonly observer: ResizeObserver

  constructor(onResize: () => void) {
    this.element = document.createElement('div')
    this.element.className = buildClassName('root')

    const identity = Array.from(crypto.getRandomValues(new Uint32Array(2)), (part) => part.toString(16).padStart(8, '0')).join('')
    this.element.setAttribute(INSTANCE_ID_ATTRIBUTE, identity)

    this.runtimeStyles = new RuntimeStyles(this.element)
    this.containerStyles = this.runtimeStyles.createScope()
    this.modeStyles = this.runtimeStyles.createScope()

    this.observer = new ResizeObserver(onResize)
    this.observer.observe(this.element)
  }

  /**
   * Replaces the container's own CSS variables without affecting mode-managed variables.
   */
  updateContainerStyle(variables: Readonly<Record<string, string>>): ReadonlySet<string> {
    return this.containerStyles.update(variables)
  }

  /**
   * Replaces the active mode's complete set of CSS variables and returns added, changed, and removed keys.
   */
  updateModeStyle(variables: Readonly<Record<string, string>>): ReadonlySet<string> {
    return this.modeStyles.update(variables)
  }

  /**
   * Clears all runtime CSS variables written by the previous mode.
   */
  clearModeStyle() {
    this.modeStyles.update({})
  }

  dispose() {
    this.observer.disconnect()
    this.runtimeStyles.dispose()
    this.element.remove()
  }
}
