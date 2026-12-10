import { CSS_NAMESPACE } from './css'

export type StyleSource = string | readonly string[]

type StyleRoot = Document | ShadowRoot

interface SheetEntry {
  readonly sheet: CSSStyleSheet
  users: number
}

interface RootStyleState {
  readonly document: Document
  readonly entries: Map<string, SheetEntry>
}

const documentSheets = new WeakMap<Document, Map<string, SheetEntry>>()
const rootStates = new WeakMap<StyleRoot, RootStyleState>()

const collectStyles = (sources: readonly (StyleSource | undefined)[]): string[] => {
  const unique = new Set<string>()
  for (const source of sources) {
    if (!source) {
      continue
    }

    if (typeof source === 'string') {
      if (source.trim().length > 0) {
        unique.add(source)
      }
      continue
    }

    for (const css of source) {
      if (css.trim().length > 0) {
        unique.add(css)
      }
    }
  }

  return Array.from(unique)
}

const indentCss = (css: string): string => {
  return css
    .trim()
    .split(/\r?\n/)
    .map((line) => {
      return line.length > 0 ? `  ${line}` : ''
    })
    .join('\n')
}

const acquireDocumentSheet = (document: Document, view: Window & typeof globalThis, css: string): CSSStyleSheet => {
  let entries = documentSheets.get(document)
  if (!entries) {
    entries = new Map()
    documentSheets.set(document, entries)
  }

  let entry = entries.get(css)
  if (!entry) {
    const sheet = new view.CSSStyleSheet()
    sheet.replaceSync(`@layer ${CSS_NAMESPACE} {\n${indentCss(css)}\n}`)
    entry = { sheet, users: 0 }
    entries.set(css, entry)
  }

  entry.users++
  return entry.sheet
}

const releaseDocumentSheet = (document: Document, css: string) => {
  const entries = documentSheets.get(document)
  const entry = entries?.get(css)
  if (!entries || !entry) {
    return
  }

  entry.users--
  if (entry.users === 0) {
    entries.delete(css)
    if (entries.size === 0) {
      documentSheets.delete(document)
    }
  }
}

const clearRootState = (root: StyleRoot, state: RootStyleState) => {
  const staleSheets = new Set<CSSStyleSheet>()
  for (const [css, entry] of state.entries) {
    staleSheets.add(entry.sheet)
    releaseDocumentSheet(state.document, css)
  }

  if (staleSheets.size > 0) {
    root.adoptedStyleSheets = root.adoptedStyleSheets.filter((sheet) => !staleSheets.has(sheet))
  }
  rootStates.delete(root)
}

/**
 * Adopts deduplicated layered stylesheets into the element's current root and returns a release callback.
 */
export const adoptStyles = (element: HTMLElement, sources: readonly (StyleSource | undefined)[]): (() => void) | undefined => {
  const node = element.getRootNode()
  const document = element.ownerDocument
  const view = document.defaultView
  if (!view || !('adoptedStyleSheets' in node)) {
    return
  }

  const root = node as StyleRoot
  let state = rootStates.get(root)
  if (state && state.document !== document) {
    clearRootState(root, state)
    state = undefined
  }

  const styles = collectStyles(sources)
  if (styles.length === 0) {
    return
  }

  if (!state) {
    state = { document, entries: new Map() }
    rootStates.set(root, state)
  }

  const adopted = new Set(root.adoptedStyleSheets)
  const addedSheets: CSSStyleSheet[] = []
  for (const css of styles) {
    let entry = state.entries.get(css)
    if (!entry) {
      entry = { sheet: acquireDocumentSheet(document, view, css), users: 0 }
      state.entries.set(css, entry)
    }

    entry.users++
    if (!adopted.has(entry.sheet)) {
      adopted.add(entry.sheet)
      addedSheets.push(entry.sheet)
    }
  }

  if (addedSheets.length > 0) {
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, ...addedSheets]
  }

  const acquiredState = state
  let released = false
  return () => {
    if (released) {
      return
    }

    released = true
    if (rootStates.get(root) !== acquiredState) {
      return
    }

    const removedSheets = new Set<CSSStyleSheet>()
    for (const css of styles) {
      const entry = acquiredState.entries.get(css)
      if (!entry) {
        continue
      }

      entry.users--
      if (entry.users === 0) {
        acquiredState.entries.delete(css)
        removedSheets.add(entry.sheet)
        releaseDocumentSheet(acquiredState.document, css)
      }
    }

    if (removedSheets.size > 0) {
      root.adoptedStyleSheets = root.adoptedStyleSheets.filter((sheet) => !removedSheets.has(sheet))
    }
    if (acquiredState.entries.size === 0) {
      rootStates.delete(root)
    }
  }
}
