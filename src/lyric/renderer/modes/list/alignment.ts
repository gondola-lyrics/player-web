import type { Agent } from '@gondola-lyrics/model/common'
import type { EnrichedLyric } from '@gondola-lyrics/model/enriched'
import type { ListModeConfigRequired } from './config'

import { AgentType, Alignment } from '@gondola-lyrics/model/common'
import { EnrichedLineType } from '@gondola-lyrics/model/enriched'

export type LinePosition = 'left' | 'center' | 'right'

const readAlignment = (alignment: Alignment | undefined): LinePosition | null => {
  switch (alignment) {
    case Alignment.LEFT:
      return 'left'
    case Alignment.CENTER:
      return 'center'
    case Alignment.RIGHT:
      return 'right'
    default:
      return null
  }
}

/**
 * Resolves main-line positions for the entire lyric so seeking cannot change duet alternation.
 * Explicit sides anchor subsequent inference; groups and interludes do not advance it.
 */
export const resolveLinePositions = (lyric: EnrichedLyric, config: ListModeConfigRequired['layout']['duet']): LinePosition[] => {
  if (!config.enabled) {
    return lyric.lines.map(() => 'left')
  }

  const agents = new Map<string, Agent>()
  for (const agent of lyric.agents) {
    if (agent.id && !agents.has(agent.id)) {
      agents.set(agent.id, agent)
    }
  }

  const infer = config.inferFromAgents && agents.size > 1
  let previousAgent: string | undefined
  let previousRight = false
  const positions = lyric.lines.map((line): LinePosition => {
    if (line.type === EnrichedLineType.INSTRUMENTAL) {
      return 'left'
    }

    const declared = readAlignment(line.alignment)
    const agent = agents.get(line.agentIds[0] ?? '')
    if (!infer || !agent || agent.type === AgentType.GROUP) {
      return declared ?? 'left'
    }

    const right = !previousAgent
      ? agent.type === AgentType.OTHER && agent.raw === 'other'
      : previousAgent === agent.id
        ? previousRight
        : !previousRight
    const position = declared ?? (right ? 'right' : 'left')

    previousAgent = agent.id
    previousRight = position === 'center' ? right : position === 'right'

    return position
  })

  // Instrumental cues introduce the next vocal group without becoming an inferred singer.
  for (let index = lyric.lines.length - 1; index >= 0; index--) {
    if (lyric.lines[index]!.type === EnrichedLineType.INSTRUMENTAL) {
      positions[index] = positions[index + 1] ?? 'left'
    }
  }

  return positions
}
