import type { LyricRendererMode } from '@root/lyric/renderer/config'
import type { RenderContext } from '@root/lyric/renderer/context'
import type { RenderMode } from './types'

import { ListMode } from './list/mode'

export const createMode = (mode: LyricRendererMode, context: RenderContext): RenderMode => {
  switch (mode) {
    case 'list':
      return new ListMode(context)
    default:
      throw new RangeError(`Unsupported renderer mode: ${mode}`)
  }
}
