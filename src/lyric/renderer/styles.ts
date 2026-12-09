import { CSS_NAMESPACE, INSTANCE_ID_ATTRIBUTE, buildClassName } from './css'

import annotation from './components/line/annotation/style.scss?inline'
import background from './components/line/background/style.scss?inline'
import container from './container/style.scss?inline'
import interaction from './interaction/style.scss?inline'
import line from './components/line/style.scss?inline'
import list from './modes/list/style.scss?inline'
import word from './components/word/style.scss?inline'

type StyleRoot = Document | ShadowRoot

const STYLES = `@layer ${CSS_NAMESPACE} {\n${[container, line, annotation, background, word, interaction, list].join('\n')}\n}`

const sheets = new WeakMap<Document, CSSStyleSheet>()
const roots = new WeakMap<StyleRoot, { document: Document; sheet: CSSStyleSheet; users: number }>()

/**
 * Shares the renderer stylesheet in the viewport's current root and returns a callback to release it.
 */
export const createStyles = (element: HTMLElement): (() => void) | undefined => {
  const node = element.getRootNode()
  const document = element.ownerDocument
  const view = document.defaultView
  if (!view || !('adoptedStyleSheets' in node)) {
    return
  }

  const root = node as StyleRoot
  let entry = roots.get(root)
  if (entry && entry.document !== document) {
    const previous = entry
    root.adoptedStyleSheets = root.adoptedStyleSheets.filter((sheet) => sheet !== previous.sheet)
    roots.delete(root)
    entry = undefined
  }

  if (!entry) {
    let sheet = sheets.get(document)
    if (!sheet) {
      sheet = new view.CSSStyleSheet()
      sheet.replaceSync(STYLES)
      sheets.set(document, sheet)
    }

    root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet]
    entry = { document, sheet, users: 0 }
    roots.set(root, entry)
  }

  entry.users++
  let released = false

  return () => {
    if (released) {
      return
    }

    released = true
    entry.users--
    if (entry.users === 0 && roots.get(root) === entry) {
      root.adoptedStyleSheets = root.adoptedStyleSheets.filter((sheet) => sheet !== entry.sheet)
      roots.delete(root)
    }
  }
}

export class RuntimeStyles {
  private readonly element: HTMLStyleElement
  private readonly declarations: CSSStyleDeclaration
  private readonly selector: string

  constructor(host: HTMLElement) {
    const document = host.ownerDocument
    this.element = document.createElement('style')
    this.declarations = document.createElement('div').style
    this.selector = `.${buildClassName('root')}[${INSTANCE_ID_ATTRIBUTE}="${host.getAttribute(INSTANCE_ID_ATTRIBUTE)}"]`
    host.appendChild(this.element)
  }

  /**
   * Replaces the full variable set and reports which keys changed after CSS parsing.
   */
  update(variables: Readonly<Record<string, string>>): ReadonlySet<string> {
    const changed = new Set<string>()
    for (const key of Array.from(this.declarations)) {
      if (!Object.hasOwn(variables, key)) {
        this.declarations.removeProperty(key)
        changed.add(key)
      }
    }

    for (const [key, value] of Object.entries(variables)) {
      const previous = this.declarations.getPropertyValue(key)
      if (previous === value) {
        continue
      }

      this.declarations.setProperty(key, value)
      if (this.declarations.getPropertyValue(key) !== previous) {
        changed.add(key)
      }
    }

    if (changed.size > 0) {
      const css = this.declarations.cssText
      this.element.textContent = css ? `@layer ${CSS_NAMESPACE} {\n${this.selector} {\n${css}\n}\n}` : ''
    }

    return changed
  }

  dispose() {
    this.element.remove()
  }
}
