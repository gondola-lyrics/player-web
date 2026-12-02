import type { LyricDomRendererMode } from '@root/lyric/renderer/dom/config'
import type { RenderContext } from '@root/lyric/renderer/dom/context'
import type { RenderMode } from './types'

import { ListMode } from './list/mode'

export const createMode = (mode: LyricDomRendererMode, context: RenderContext): RenderMode => {
  switch (mode) {
    case 'list':
      return new ListMode(context)
    default:
      throw new RangeError(`Unsupported renderer mode: ${mode}`)
  }
}
