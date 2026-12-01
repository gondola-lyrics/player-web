import type { TimeRange } from '@gondola-lyrics/model/common'
import type { EnrichedWord } from '@gondola-lyrics/model/enriched'
import type { WordEffects } from './config'

import { buildClassName, buildRootVariableKey } from '@root/renderer/dom/css'

import { FloatAnimation } from './animation/float'
import { WordMotion } from './animation/motion'

const EMPHASIZE_PADDING_HORIZONTAL = buildRootVariableKey('emphasize-padding-horizontal')
const EMPHASIZE_PADDING_VERTICAL = buildRootVariableKey('emphasize-padding-vertical')

export class WordElement {
  readonly element: HTMLSpanElement
  /**
   * Stationary mask surface surrounding the moving text.
   */
  readonly wipe: HTMLSpanElement
  /**
   * Text layer containing the full segment or individual graphemes for emphasis.
   */
  readonly word: HTMLSpanElement
  readonly float?: FloatAnimation
  readonly motion?: WordMotion

  constructor(document: Document, source: EnrichedWord, block: TimeRange | undefined, background: boolean, effects: WordEffects) {
    this.element = document.createElement('span')
    this.element.className = buildClassName('cell')
    this.element.dataset.role = 'line-normal-text-word'

    if (source.language) {
      this.element.lang = source.language
    }

    this.wipe = document.createElement('span')
    this.wipe.className = buildClassName('wipe')
    this.word = document.createElement('span')
    this.word.className = buildClassName('word')

    const chars: HTMLSpanElement[] = []
    if (effects.emphasis && source.time && source.emphasis?.value) {
      const segments = new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(source.text)
      for (const { segment } of segments) {
        const char = document.createElement('span')
        char.className = buildClassName('char')
        char.dataset.role = 'line-normal-text-word-char'
        char.textContent = segment
        this.word.appendChild(char)
        chars.push(char)
      }

      this.element.style.setProperty(EMPHASIZE_PADDING_HORIZONTAL, '9px')
      this.element.style.setProperty(EMPHASIZE_PADDING_VERTICAL, '5px')
    } else {
      this.word.textContent = source.text
    }

    this.wipe.appendChild(this.word)
    this.element.appendChild(this.wipe)

    if (source.time && effects.float.enabled) {
      this.float = new FloatAnimation(this.word, source.time, block, effects.float)
      const padding = Math.max(Math.abs(this.float.from), Math.abs(this.float.to))
      // Extend the stationary mask to cover both offsets without changing the line's footprint.
      this.wipe.style.paddingBlock = `${padding}px`
      this.wipe.style.marginBlock = `${-padding}px`
    }
    if (source.time && chars.length > 0) {
      this.motion = new WordMotion(chars, source.time, block, background)
    }
  }

  dispose() {
    this.float?.dispose()
    this.motion?.dispose()
  }
}
