import type { TimeRange } from '@gondola-lyrics/model/common'
import type { TimeCue } from '@root/lyric/renderer/timeline'

import { getTimeRangeProgress } from '@gondola-lyrics/model/common'

import { buildClassName, buildRootVariableKey } from '@root/lyric/renderer/style/css'

const MASKED_CLASS = buildClassName('masked')
const MASK_ACTIVE_OPACITY = `var(${buildRootVariableKey('mask-active-opacity')}, 1)`
const MASK_NORMAL_OPACITY = `var(${buildRootVariableKey('mask-normal-opacity')}, 1)`

export interface MaskWord {
  /**
   * Stationary wrapper that receives the highlight mask.
   */
  readonly wipe: HTMLElement
  /**
   * Text element measured in layout coordinates even while its glyphs animate.
   */
  readonly word: HTMLElement
  /**
   * Source word timing in milliseconds on the lyric clock.
   */
  readonly range: TimeRange
}

interface MaskLayer {
  width: number
  left: number
  top: number
  height: number
}

interface MaskGeometry {
  width: number
  feather: number
  paddingLeft: number
  paddingRight: number
  layers: MaskLayer[]
}

interface MaskPart extends MaskWord {
  geometry?: MaskGeometry
  start: number
  position?: number
  mounted: boolean
  image?: string
  size?: string
}

interface MaskGroup {
  parts: MaskPart[]
  index: number
  time: number
}

interface WordRect {
  left: number
  right: number
  top: number
  bottom: number
}

const maskGradient = (width: number, feather: number): string => {
  const imageWidth = 2 * width + feather
  const bright = (width / imageWidth) * 100
  const dim = ((width + feather) / imageWidth) * 100
  return `linear-gradient(to right, rgba(0, 0, 0, ${MASK_ACTIVE_OPACITY}) ${bright}%, rgba(0, 0, 0, ${MASK_NORMAL_OPACITY}) ${dim}%)`
}

const measureWordRects = (word: HTMLElement): WordRect[] => {
  const rects: WordRect[] = []
  if (word.children.length) {
    // Character offsets remain in layout coordinates while emphasis scales and lifts the glyphs.
    for (const char of Array.from(word.children) as HTMLElement[]) {
      rects.push({
        left: char.offsetLeft,
        right: char.offsetLeft + char.offsetWidth,
        top: char.offsetTop,
        bottom: char.offsetTop + char.offsetHeight,
      })
    }

    return rects
  }

  const range = word.ownerDocument.createRange()
  range.selectNodeContents(word)
  const origin = word.getBoundingClientRect()
  const scaleX = origin.width / word.offsetWidth || 1
  const scaleY = origin.height / word.offsetHeight || 1

  for (const rect of range.getClientRects()) {
    if (rect.width > 0 && rect.height > 0) {
      rects.push({
        left: (rect.left - origin.left) / scaleX,
        right: (rect.right - origin.left) / scaleX,
        top: (rect.top - origin.top) / scaleY,
        bottom: (rect.bottom - origin.top) / scaleY,
      })
    }
  }

  return rects
}

const mergeRowRects = (rects: readonly WordRect[]): WordRect[] => {
  const rows: WordRect[] = []
  for (const rect of rects) {
    const previous = rows.at(-1)
    const center = (rect.top + rect.bottom) / 2
    if (previous && center >= previous.top && center <= previous.bottom) {
      previous.left = Math.min(previous.left, rect.left)
      previous.right = Math.max(previous.right, rect.right)
      previous.top = Math.min(previous.top, rect.top)
      previous.bottom = Math.max(previous.bottom, rect.bottom)
    } else {
      rows.push({ left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom })
    }
  }

  return rows
}

const buildMaskLayers = (rows: readonly WordRect[], width: number, height: number, padding: number): MaskLayer[] => {
  const leading = Math.max(0, rows[0]!.left)
  const trailing = Math.max(0, width - Math.max(...rows.map((row) => row.right)))
  let top = 0

  return rows.map((row, index) => {
    const next = rows[index + 1]
    const bottom = next ? (row.bottom + next.top) / 2 + padding : height + 2 * padding
    const left = Math.max(0, row.left - leading)
    const layer = { width: row.right - row.left + leading + trailing, left, top, height: bottom - top }
    top = bottom
    return layer
  })
}

const measureWord = ({ word, wipe }: MaskWord): MaskGeometry => {
  const style = wipe.ownerDocument.defaultView?.getComputedStyle(wipe)
  const width = Math.ceil(Number.parseFloat(style?.width ?? '') || word.clientWidth)
  const height = word.clientHeight

  const paddingLeft = Number.parseFloat(style?.paddingLeft ?? '') || 0
  const paddingRight = Number.parseFloat(style?.paddingRight ?? '') || 0
  const single: MaskGeometry = { width, feather: height * 0.5, paddingLeft, paddingRight, layers: [] }
  if (width === 0 || height === 0) {
    return single
  }

  const rows = mergeRowRects(measureWordRects(word))
  if (rows.length < 2) {
    return single
  }

  const paddingBlock = (wipe.clientHeight - height) / 2
  const layers = buildMaskLayers(rows, width, height, paddingBlock)
  // Treat wrapped rows as one sweep so the highlight continues across line breaks.
  const virtualWidth = layers.reduce((sum, layer) => sum + layer.width, 0)
  return { width: virtualWidth, feather: (height / layers.length) * 0.5, paddingLeft, paddingRight, layers }
}

const sampleLineTime = (time: number, lineTime?: TimeRange): number => {
  if (time < (lineTime?.start ?? -Infinity)) {
    return -Infinity
  }

  if (time >= (lineTime?.end ?? Infinity)) {
    return Infinity
  }

  return time
}

const isSameGeometry = (previous: MaskGeometry | undefined, next: MaskGeometry): boolean => {
  if (
    !previous ||
    previous.width !== next.width ||
    previous.feather !== next.feather ||
    previous.paddingLeft !== next.paddingLeft ||
    previous.paddingRight !== next.paddingRight ||
    previous.layers.length !== next.layers.length
  ) {
    return false
  }

  return previous.layers.every((layer, index) => {
    const other = next.layers[index]!
    return layer.width === other.width && layer.left === other.left && layer.top === other.top && layer.height === other.height
  })
}

const updateGeometry = (part: MaskPart, geometry: MaskGeometry): boolean => {
  if (isSameGeometry(part.geometry, geometry)) {
    return false
  }

  part.geometry = geometry
  part.position = undefined
  part.image = undefined
  part.size = undefined
  return true
}

const unmountMask = (part: MaskPart) => {
  if (!part.mounted) {
    return
  }

  part.wipe.classList.remove(MASKED_CLASS)
  part.wipe.style.maskImage = ''
  part.wipe.style.maskSize = ''
  part.wipe.style.maskPosition = ''
  part.mounted = false
  part.position = undefined
}

const mountMask = (part: MaskPart) => {
  const geometry = part.geometry
  if (!geometry || geometry.width === 0) {
    unmountMask(part)
    return
  }

  if (part.image === undefined || part.size === undefined) {
    const { width, feather, paddingLeft, paddingRight, layers } = geometry
    const paddingInline = paddingLeft + paddingRight
    if (layers.length === 0) {
      const expandedWidth = width + paddingInline
      part.image = maskGradient(expandedWidth, feather)
      // Cover both inline safety pads so overflow ink, spread, and glow remain fully lit at rest.
      part.size = `${2 * expandedWidth + feather}px 100%`
    } else {
      part.image = layers.map((layer) => maskGradient(layer.width + paddingInline, feather)).join(', ')
      part.size = layers.map((layer) => `${2 * (layer.width + paddingInline) + feather}px ${layer.height}px`).join(', ')
    }
  }

  part.wipe.classList.add(MASKED_CLASS)
  part.wipe.style.maskImage = part.image
  part.wipe.style.maskSize = part.size
  part.mounted = true
  part.position = undefined
}

const paintWord = (part: MaskPart, cursor: number) => {
  const geometry = part.geometry
  if (!part.mounted || !geometry || geometry.width === 0) {
    return
  }

  const { width, feather, paddingLeft, paddingRight, layers } = geometry
  const paddingInline = paddingLeft + paddingRight
  const expandedWidth = width + paddingInline
  const position = Math.min(0, Math.max(-expandedWidth - feather, cursor - part.start - width - paddingRight - 2 * feather))
  if (position === part.position) {
    return
  }

  part.position = position
  if (layers.length === 0) {
    part.wipe.style.maskPosition = `${position}px 0`
    return
  }

  let remaining = width
  part.wipe.style.maskPosition = layers
    .map((layer) => {
      remaining -= layer.width
      const layerExpanded = layer.width + paddingInline
      const offset = Math.min(0, Math.max(-layerExpanded - feather, position + remaining))
      return `${layer.left + offset}px ${layer.top}px`
    })
    .join(', ')
}

export class MaskAnimationHost {
  /**
   * Timeline entries for sweeping words and settling the mask at line boundaries.
   */
  readonly cues: TimeCue[] = []

  private readonly groups: MaskGroup[] = []
  private pending?: MaskGeometry[][]
  private active = false

  constructor(
    words: readonly MaskWord[],
    private readonly lineTime?: TimeRange,
  ) {
    for (const word of words) {
      let group = this.groups.at(-1)
      const previous = group?.parts.at(-1)?.range
      // Give overlapping words separate cursors so each highlight can start on time.
      if (!group || !previous || word.range.start < (previous.end ?? previous.start)) {
        group = { parts: [], index: 0, time: -Infinity }
        this.groups.push(group)
      }
      group.parts.push({ ...word, start: 0, mounted: false })
    }

    for (const group of this.groups) {
      const sync = (time: number) => {
        const sample = sampleLineTime(time, lineTime)
        if (sample !== group.time) {
          this.paintGroup(group, sample)
        }
      }

      for (const { range } of group.parts) {
        this.cues.push({
          range,
          update: (time) => {
            sync(time)
            return range.end !== undefined && time >= range.start && time < range.end
          },
        })
      }

      if (lineTime) {
        this.cues.push({
          range: lineTime,
          update: (time) => {
            sync(time)
            return false
          },
        })
      }
    }
  }

  /**
   * Attaches mask styles only while the source is active so inactive rows avoid offscreen mask compositing.
   */
  updateState(active: boolean, lyricTime: number) {
    if (active === this.active) {
      return
    }

    this.active = active
    if (!active) {
      for (const group of this.groups) {
        for (const part of group.parts) {
          unmountMask(part)
        }
      }
      return
    }

    const sample = sampleLineTime(lyricTime, this.lineTime)
    for (const group of this.groups) {
      for (const part of group.parts) {
        mountMask(part)
      }
      this.paintGroup(group, sample)
    }
  }

  /**
   * Reads layout geometry for every word without writing mask styles so callers can batch reads across lines.
   */
  read() {
    this.pending = this.groups.map((group) => group.parts.map(measureWord))
  }

  /**
   * Writes the previously read mask geometry and repaints at the last sampled time, including while paused.
   */
  apply() {
    const pending = this.pending
    if (!pending) {
      return
    }

    this.pending = undefined
    for (const [groupIndex, group] of this.groups.entries()) {
      const geometry = pending[groupIndex]!
      let width = 0

      for (const [index, part] of group.parts.entries()) {
        const measured = geometry[index]!
        part.start = width
        width += measured.width
        const changed = updateGeometry(part, measured)
        if (this.active && (changed || (!part.mounted && measured.width > 0))) {
          mountMask(part)
        }
      }

      if (this.active) {
        this.paintGroup(group, group.time)
      }
    }
  }

  /**
   * Rebuilds mask geometry and repaints at the last sampled time, including while paused.
   */
  measure() {
    this.read()
    this.apply()
  }

  private paintGroup(group: MaskGroup, time: number) {
    group.time = time
    if (!this.active) {
      return
    }

    const parts = group.parts
    while (group.index > 0 && time < parts[group.index]!.range.start) {
      group.index--
    }

    while (group.index + 1 < parts.length && time >= parts[group.index + 1]!.range.start) {
      group.index++
    }

    const part = parts[group.index]!
    const { range } = part
    const progress = getTimeRangeProgress(range, time) ?? Number(time >= range.start)
    const distance = part.start + (part.geometry?.width ?? 0) * progress
    const entry = group.index === 0 ? progress : 1
    const exit = group.index === parts.length - 1 ? progress : 0

    const startPad = parts[0]?.geometry?.paddingLeft ?? 0
    const endPad = parts[parts.length - 1]?.geometry?.paddingRight ?? 0

    for (const target of parts) {
      const feather = target.geometry?.feather ?? 0
      paintWord(target, distance + feather * (1.5 * entry + 0.5 * exit) - startPad * (1 - entry) + endPad * exit)
    }
  }
}
