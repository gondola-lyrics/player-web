import type { DeepRequired } from '@root/utils'
import type { WordConfig } from '../word/config'

import { DEFAULT as WORD_DEFAULT } from '../word/config'

export type ContentUnit = 'line' | 'word'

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
   * Typography and playback-state appearance for lyric text.
   */
  style?: ContentStyle
  /**
   * Effects applied to timed segments when `unit` is `'word'`.
   */
  word?: WordConfig
}

export type ContentConfigRequired = DeepRequired<ContentConfig>

export const DEFAULT: ContentConfigRequired = Object.freeze({
  unit: 'word',
  style: Object.freeze({
    font: Object.freeze({ size: 30, family: '', weight: 500 }),
    states: Object.freeze({
      normal: Object.freeze({ color: 'currentColor', opacity: 0.6 }),
      active: Object.freeze({ color: 'currentColor', opacity: 1 }),
      played: Object.freeze({ color: 'currentColor', opacity: 0.4 }),
    }),
  }),
  word: WORD_DEFAULT,
})
