import type { DeepRequired } from '@root/utils'
import type { ContentStyle } from '../config'

/**
 * Selects and styles a whole-line translation.
 */
export interface AnnotationTranlsateConfig {
  /**
   * Shows the translation when annotations are enabled and matching text is available.
   *
   * @default true
   */
  enabled?: boolean
  /**
   * Preferred translation language, matched ignoring case and on subtag boundaries.
   * Falls back to untagged content, then the first available variant.
   * An empty string expresses no preference.
   *
   * @default ''
   */
  language?: string
  /**
   * Translation appearance, with omitted fields inherited from `annotation.style`.
   */
  style?: ContentStyle
}

/**
 * Selects and styles a whole-line romanization.
 */
export interface AnnotationRomanConfig {
  /**
   * Shows the romanization when annotations are enabled and matching text is available.
   *
   * @default true
   */
  enabled?: boolean
  /**
   * Preferred romanization language, matched ignoring case and on subtag boundaries.
   * Falls back to untagged content, then the first available variant within the selected scheme.
   * An empty string expresses no preference.
   *
   * @default ''
   */
  language?: string
  /**
   * Filters transliteration schemes ignoring ASCII case before choosing a language.
   * Unset accepts any scheme; an empty string accepts only untagged schemes.
   */
  scheme?: string
  /**
   * Romanization appearance, with omitted fields inherited from `annotation.style`.
   */
  style?: ContentStyle
}

/**
 * Whole-line romanization and translation for main lyrics and background vocals.
 */
export interface AnnotationConfig {
  /**
   * Shows enabled annotation rows on main lyrics and background vocals.
   * When false, both rows are hidden regardless of their individual settings.
   *
   * @default true
   */
  enabled?: boolean
  /**
   * Shared typography and playback-state appearance, overridden per field by each row's style.
   * Unset font size uses 65% of the source size; other fields inherit the source's appearance.
   */
  style?: ContentStyle
  /**
   * Visibility, language, transliteration scheme, and appearance of the whole-line romanization.
   * Enabled by default; missing or empty text contributes no row.
   */
  roman?: AnnotationRomanConfig
  /**
   * Visibility, target language, and appearance of the whole-line translation.
   * Enabled by default; missing or empty text contributes no row.
   */
  translate?: AnnotationTranlsateConfig
}

export type AnnotationConfigRequired = DeepRequired<AnnotationConfig>

// Inherited styles and the unrestricted scheme remain unset until consumed.
export const DEFAULT: AnnotationConfigRequired = Object.freeze<AnnotationConfig>({
  enabled: true,
  style: Object.freeze({}),
  roman: Object.freeze({ enabled: true, language: '', scheme: undefined, style: Object.freeze({}) }),
  translate: Object.freeze({ enabled: true, language: '', style: Object.freeze({}) }),
}) as AnnotationConfigRequired
