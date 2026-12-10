import type { EnrichedLineAnnotation } from '@gondola-lyrics/model/enriched'
import type { AnnotationConfig } from './config'

import { pickItemByLanguage, pickItemByScheme } from '@gondola-lyrics/model/common'
import { getEnrichedLineAnnotationRomanText } from '@gondola-lyrics/model/enriched'

import { buildClassName } from '@root/lyric/renderer/style/css'

interface AnnotationText {
  text: string
  language?: string
}

/**
 * Selects a whole-line variant and preserves its source whitespace without adding word timing.
 */
export const resolveAnnotationText = (
  annotation: EnrichedLineAnnotation | undefined,
  kind: 'roman' | 'translate',
  config: AnnotationConfig,
): AnnotationText | undefined => {
  if (!annotation || config.enabled === false || config[kind]?.enabled === false) {
    return undefined
  }

  let result: AnnotationText | undefined
  if (kind === 'roman') {
    const item = pickItemByScheme(annotation.romans, {
      languages: config.roman?.language,
      scheme: config.roman?.scheme,
      fallback: true,
    })
    if (item) {
      result = { text: getEnrichedLineAnnotationRomanText(item), language: item.language }
    }
  } else {
    result = pickItemByLanguage(annotation.translations, config.translate?.language, true)
  }

  return result?.text.trim() ? result : undefined
}

export class AnnotationElement {
  readonly element: HTMLDivElement

  constructor(document: Document, kind: 'roman' | 'translate') {
    this.element = document.createElement('div')
    this.element.className = `${buildClassName('annotation')} ${buildClassName(`annotation-${kind}`)}`
  }

  /**
   * Reports text or language changes that can affect wrapping and line height.
   */
  update({ text, language }: AnnotationText): boolean {
    const changed = this.element.textContent !== text || this.element.lang !== (language ?? '')
    if (changed) {
      this.element.textContent = text
      // Untagged annotations must not inherit the original lyric's language.
      this.element.lang = language ?? ''
    }
    return changed
  }

  /**
   * Removes the row so hidden or missing annotations occupy no layout space.
   */
  dispose() {
    this.element.remove()
  }
}
