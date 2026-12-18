type GraphemeSegmenter = {
  segment: (input: string) => Iterable<{ segment: string }>
}

const IDEOGRAPHIC_RANGES: readonly (readonly [number, number])[] = [
  [0x3040, 0x30ff], // Hiragana and Katakana
  [0x3400, 0x4dbf], // CJK Unified Ideographs Extension A
  [0x4e00, 0x9fff], // CJK Unified Ideographs
]

const HANGUL_START = 0xac00
const HANGUL_END = 0xd7af

let graphemeSegmenter: GraphemeSegmenter | null | undefined

const getGraphemeSegmenter = (): GraphemeSegmenter | null => {
  if (graphemeSegmenter !== undefined) {
    return graphemeSegmenter
  }

  const Segmenter = (Intl as typeof Intl & { Segmenter?: new (locale?: string, options?: { granularity: 'grapheme' }) => GraphemeSegmenter })
    .Segmenter
  graphemeSegmenter = Segmenter ? new Segmenter(undefined, { granularity: 'grapheme' }) : null
  return graphemeSegmenter
}

const isIdeographicCodePoint = (codePoint: number): boolean => {
  for (const [start, end] of IDEOGRAPHIC_RANGES) {
    if (codePoint >= start && codePoint <= end) {
      return true
    }
  }

  return false
}

/**
 * Splits text into visual grapheme clusters using a shared `Intl.Segmenter` instance when available.
 */
export const segmentGraphemes = (text: string): string[] => {
  if (!text) {
    return []
  }

  const segmenter = getGraphemeSegmenter()
  if (!segmenter) {
    return Array.from(text)
  }

  const result: string[] = []
  for (const { segment } of segmenter.segment(text)) {
    result.push(segment)
  }
  return result
}

/**
 * Counts visual grapheme clusters in text without allocating a segment array when unnecessary.
 */
export const countGraphemes = (text: string): number => {
  if (!text) {
    return 0
  }

  const segmenter = getGraphemeSegmenter()
  if (!segmenter) {
    let count = 0
    for (const _ of text) {
      count++
    }
    return count
  }

  let count = 0
  for (const _ of segmenter.segment(text)) {
    count++
  }
  return count
}

/**
 * Returns true when text contains Han ideographs or Japanese kana (excluding Hangul).
 */
export const hasIdeographic = (text: string): boolean => {
  for (const char of text) {
    const codePoint = char.codePointAt(0)
    if (codePoint !== undefined && isIdeographicCodePoint(codePoint)) {
      return true
    }
  }

  return false
}

/**
 * Returns true when text contains CJK ideographs, Japanese kana, or Hangul syllables.
 */
export const hasCjkOrHangul = (text: string): boolean => {
  for (const char of text) {
    const codePoint = char.codePointAt(0)
    if (codePoint === undefined) {
      continue
    }

    if (codePoint >= HANGUL_START && codePoint <= HANGUL_END) {
      return true
    }

    if (isIdeographicCodePoint(codePoint)) {
      return true
    }
  }

  return false
}
