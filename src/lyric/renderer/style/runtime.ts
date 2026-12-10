import { CSS_NAMESPACE, INSTANCE_ID_ATTRIBUTE, buildClassName } from './css'

export interface RuntimeStyleScope {
  /**
   * Replaces this scope's full variable set and reports which keys changed after CSS parsing.
   */
  update(variables: Readonly<Record<string, string>>): ReadonlySet<string>
  /**
   * Removes this scope's declarations from the shared style element.
   */
  dispose(): void
}

const resolveDefaultSelector = (host: HTMLElement): string => {
  return `.${buildClassName('root')}[${INSTANCE_ID_ATTRIBUTE}="${host.getAttribute(INSTANCE_ID_ATTRIBUTE)}"]`
}

export class RuntimeStyles {
  private readonly element: HTMLStyleElement
  private readonly selector: string
  private readonly scopes = new Set<CSSStyleDeclaration>()
  private isDisposed = false

  constructor(host: HTMLElement, selector = resolveDefaultSelector(host)) {
    this.element = host.ownerDocument.createElement('style')
    this.selector = selector
    host.appendChild(this.element)
  }

  private sync() {
    const lines: string[] = []
    for (const declarations of this.scopes) {
      for (const key of Array.from(declarations)) {
        const value = declarations.getPropertyValue(key).trim()
        const priority = declarations.getPropertyPriority(key)
        lines.push(`    ${key}: ${value}${priority ? ` !${priority}` : ''};`)
      }
    }

    this.element.textContent = lines.length > 0 ? `@layer ${CSS_NAMESPACE} {\n  ${this.selector} {\n${lines.join('\n')}\n  }\n}` : ''
  }

  /**
   * Creates an independent variable scope backed by this instance's shared layered style element.
   */
  createScope(): RuntimeStyleScope {
    const declarations = this.element.ownerDocument.createElement('div').style
    if (!this.isDisposed) {
      this.scopes.add(declarations)
    }

    let disposed = this.isDisposed
    return {
      update: (variables: Readonly<Record<string, string>>): ReadonlySet<string> => {
        if (disposed || this.isDisposed) {
          return new Set()
        }

        const changed = new Set<string>()
        for (const key of Array.from(declarations)) {
          if (!Object.hasOwn(variables, key)) {
            declarations.removeProperty(key)
            changed.add(key)
          }
        }

        for (const [key, value] of Object.entries(variables)) {
          const previous = declarations.getPropertyValue(key)
          if (previous === value) {
            continue
          }

          declarations.setProperty(key, value)
          if (declarations.getPropertyValue(key) !== previous) {
            changed.add(key)
          }
        }

        if (changed.size > 0) {
          this.sync()
        }

        return changed
      },
      dispose: () => {
        if (disposed) {
          return
        }

        disposed = true
        const hadRules = declarations.length > 0
        this.scopes.delete(declarations)
        if (!this.isDisposed && hadRules) {
          this.sync()
        }
      },
    }
  }

  /**
   * Removes the style element owned by this instance and invalidates all of its scopes.
   */
  dispose() {
    if (this.isDisposed) {
      return
    }

    this.isDisposed = true
    this.scopes.clear()
    this.element.remove()
  }
}
