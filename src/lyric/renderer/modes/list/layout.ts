import type { LineElement, LineStyleTarget } from '@root/lyric/renderer/components/line'

export interface ArrangedRow {
  /**
   * Wrapper moved as a unit with its background vocals and annotations.
   */
  readonly element: HTMLElement

  /**
   * Visual style target for applying non-inherited inline styles to this row.
   */
  readonly style: LineStyleTarget

  /**
   * Row start in CSS pixels within the arranged list, before the viewport offset.
   */
  readonly top: number

  /**
   * Main text or interlude center in CSS pixels within the arranged list.
   */
  readonly anchor: number

  /**
   * Current logical height in CSS pixels occupied by this row, excluding collapsed backgrounds.
   */
  readonly size: number
}

interface RowGeometry {
  /**
   * Supplies the background expansion state used to reserve the row's logical height.
   */
  line: LineElement

  /**
   * Wrapper moved as a unit with its background vocals and annotations.
   */
  element: HTMLElement

  /**
   * Visual style target for applying non-inherited inline styles to this row.
   */
  style: LineStyleTarget

  /**
   * Natural height in CSS pixels with all background space included.
   */
  height: number

  /**
   * CSS pixels removed from the row's footprint while its background is collapsed.
   */
  backgroundHeight: number

  /**
   * Main text or interlude center in CSS pixels relative to the row's top.
   */
  anchorY: number

  /**
   * Row start in CSS pixels within the arranged list, before the viewport offset.
   */
  top: number

  /**
   * Main text or interlude center in CSS pixels within the arranged list.
   */
  anchor: number

  /**
   * Current logical height in CSS pixels occupied by this row, excluding collapsed backgrounds.
   */
  size: number
}

/**
 * Measures row dimensions and arranges their vertical positions independently of scroll animation.
 */
export class ListLayout {
  private measuredRows: RowGeometry[] = []
  private totalHeight = 0
  private revision = 0

  /**
   * Arranged rows ordered by lyric index.
   */
  get rows(): readonly ArrangedRow[] {
    return this.measuredRows
  }

  /**
   * Total arranged content height in CSS pixels.
   */
  get height(): number {
    return this.totalHeight
  }

  /**
   * Monotonic revision incremented whenever measurements or vertical positions change.
   */
  get version(): number {
    return this.revision
  }

  /**
   * Caches natural dimensions independently of background visibility without mutating the DOM.
   */
  measure(lines: readonly LineElement[]) {
    this.measuredRows = lines.map((line) => {
      const measured = line.measure()
      const collapsedInterlude = line.isInterlude && !line.interludeExpanded
      return {
        line,
        element: line.element,
        style: line,
        ...measured,
        top: 0,
        anchor: 0,
        size: collapsedInterlude ? 0 : Math.max(0, measured.height - (line.backgroundExpanded ? 0 : measured.backgroundHeight)),
      }
    })
    this.revision++
  }

  /**
   * Repositions rows from cached dimensions without measuring text during background or interlude transitions.
   */
  arrange(gap: number) {
    let top = 0
    let hasVisible = false

    for (const row of this.measuredRows) {
      if (row.line.isInterlude && !row.line.interludeExpanded) {
        // Collapsed interludes take neither vertical height nor an extra row gap between adjacent vocal lines.
        row.top = top
        row.anchor = top
        row.size = 0
        continue
      }

      if (hasVisible) {
        top += gap
      }

      const size = Math.max(0, row.height - (row.line.backgroundExpanded ? 0 : row.backgroundHeight))
      row.top = top
      row.anchor = top + row.anchorY
      row.size = size
      top += size
      hasVisible = true
    }

    this.totalHeight = top
    this.revision++
  }

  /**
   * Clears cached row dimensions and arranged height.
   */
  clear() {
    this.measuredRows = []
    this.totalHeight = 0
    this.revision++
  }
}
