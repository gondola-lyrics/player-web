import type { DeepRequired } from '@root/utils'
import type { AnnotationConfig } from './annotation/config'
import type { BackgroundConfig } from './background/config'
import type { InterludeConfig } from './interlude/config'
import type { WordConfig } from '../word/config'

import { DEFAULT as ANNOTATION_DEFAULT } from './annotation/config'
import { DEFAULT as BACKGROUND_DEFAULT } from './background/config'
import { DEFAULT as INTERLUDE_DEFAULT } from './interlude/config'
import { DEFAULT as WORD_DEFAULT } from '../word/config'

export type ContentUnit = 'line' | 'word'
export type ContentSlot = 'main' | 'roman' | 'translate'

export const DEFAULT_SORT: readonly ContentSlot[] = Object.freeze(['roman', 'main', 'translate'])

/**
 * Text appearance for one playback state.
 */
export interface LineStateStyle {
  /**
   * CSS text color applied to plain text and timed words.
   *
   * @default 'currentColor'
   */
  color?: string
  /**
   * Text opacity from 0 to 1, including timed word masks.
   */
  opacity?: number
}

/**
 * Typography and appearance for main lyrics and background vocals.
 */
export interface ContentStyle {
  /**
   * Base typography inherited by main lyrics and background vocals.
   */
  font?: {
    /**
     * Main text size in CSS pixels. Background vocals scale with it.
     *
     * @default 30
     */
    size?: number
    /**
     * CSS font family or list of families.
     * An empty string inherits the host's font family.
     *
     * @default ''
     */
    family?: string
    /**
     * Numeric CSS font weight.
     *
     * @default 500
     */
    weight?: number
  }
  /**
   * Playback-state appearance for main lyrics and background vocals.
   */
  states?: {
    /**
     * Base appearance for idle or untimed text, with a default opacity of 0.6.
     */
    normal?: LineStateStyle
    /**
     * Appearance while a source is highlighted, with a default opacity of 1.
     */
    active?: LineStateStyle
    /**
     * Appearance after a source finishes and its main line is played, with a default opacity of 0.4.
     * During manual browsing, played text uses the normal style.
     */
    played?: LineStateStyle
  }
}

/**
 * Text display, appearance, and word effects.
 */
export interface ContentConfig {
  /**
   * `'line'` renders plain text, and `'word'` follows source segments, including syllables.
   * Sources without word data use whole-line text.
   *
   * @default 'word'
   */
  unit?: ContentUnit
  /**
   * Top-to-bottom order of main text and whole-line annotations, independent of visibility.
   * Duplicate and unknown slots are ignored; omitted slots follow in default order.
   *
   * @default ['roman', 'main', 'translate']
   */
  sort?: readonly ContentSlot[]
  /**
   * Typography and playback-state appearance for lyric text.
   */
  style?: ContentStyle
  /**
   * Effects applied to timed segments when `unit` is `'word'`.
   */
  word?: WordConfig
  /**
   * Whole-line annotation visibility, language preferences, and appearance.
   */
  annotation?: AnnotationConfig
  /**
   * Group collapsing and motion for background vocals and their annotation rows.
   */
  background?: BackgroundConfig
  /**
   * Appearance, collapsing, and multi-phase dot animations for instrumental interlude rows.
   */
  interlude?: InterludeConfig
}

export type ContentConfigRequired = DeepRequired<ContentConfig>

export const DEFAULT: ContentConfigRequired = Object.freeze({
  unit: 'word',
  sort: DEFAULT_SORT,
  style: Object.freeze({
    font: Object.freeze({ size: 30, family: '', weight: 500 }),
    states: Object.freeze({
      normal: Object.freeze({ color: 'currentColor', opacity: 0.6 }),
      active: Object.freeze({ color: 'currentColor', opacity: 1 }),
      played: Object.freeze({ color: 'currentColor', opacity: 0.4 }),
    }),
  }),
  word: WORD_DEFAULT,
  annotation: ANNOTATION_DEFAULT,
  background: BACKGROUND_DEFAULT,
  interlude: INTERLUDE_DEFAULT,
})
