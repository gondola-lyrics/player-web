import { INSTANCE_ID_ATTRIBUTE, buildClassName } from '@root/lyric/renderer/css'
import { RuntimeStyles } from '@root/lyric/renderer/styles'

export class Container {
  readonly element: HTMLDivElement

  private readonly styles: RuntimeStyles
  private readonly observer: ResizeObserver

  constructor(onResize: () => void) {
    this.element = document.createElement('div')
    this.element.className = buildClassName('root')

    const identity = Array.from(crypto.getRandomValues(new Uint32Array(2)), (part) => part.toString(16).padStart(8, '0')).join('')
    this.element.setAttribute(INSTANCE_ID_ATTRIBUTE, identity)

    this.styles = new RuntimeStyles(this.element)

    this.observer = new ResizeObserver(onResize)
    this.observer.observe(this.element)
  }

  /**
   * Replaces the mode's complete set of CSS variables and returns added, changed, and removed keys.
   */
  updateStyle(variables: Readonly<Record<string, string>>): ReadonlySet<string> {
    return this.styles.update(variables)
  }

  dispose() {
    this.observer.disconnect()
    this.styles.dispose()
    this.element.remove()
  }
}
