import type { DeepRequired } from '@root/utils'

import { MIN_SPRING_PERIOD_MS, clamp } from './animation/emphasis/utils'

interface WordEffectConfig {
  /**
   * Applies this effect to timed segments in word display mode.
   *
   * @default true
   */
  enabled?: boolean
}

/**
 * Lifts over the word's duration, with a minimum of 1000 ms.
 * Returns to `from` over 1000 ms when the source line becomes inactive.
 */
export interface WordFloatConfig extends WordEffectConfig {
  /**
   * Vertical offset before the word starts and after it settles, in CSS pixels.
   * Negative values move the text upward.
   *
   * @default 0
   */
  from?: number
  /**
   * Vertical offset at full lift, in CSS pixels.
   * Negative values move the text upward.
   *
   * @default -2
   */
  to?: number
}

/**
 * Strategy selecting whether emphasis eligibility follows lyric annotations, local rules, or automatic fallback.
 */
export type WordEmphasisTriggerSource = 'auto' | 'model' | 'rule'

/**
 * Emphasis rendering strategy applied to words containing Han ideographs or Japanese kana.
 */
export type WordEmphasisCjkMode = 'full' | 'wave' | 'none'

/**
 * Motion engine driving emphasis animation envelopes.
 */
export type WordEmphasisDriverMode = 'curve' | 'spring'

/**
 * Curve shape mapping word duration to normalized emphasis intensity.
 */
export type WordEmphasisIntensityMode = 'power' | 'linear' | 'fixed'

/**
 * Element granularity targeted by the glow effect.
 */
export type WordEmphasisGlowScope = 'char' | 'word'

/**
 * Composition mode governing how emphasis lift interacts with word-level float.
 */
export type WordEmphasisLiftMode = 'replace' | 'add'

/**
 * Trigger rules and syllable grouping controlling which words receive vocal emphasis.
 */
export interface WordEmphasisTriggerConfig {
  /**
   * Determines how emphasis eligibility is decided across the lyric.
   *
   * `'auto'` uses model annotations when any word in the lyric carries `emphasis`, falling back to local rules otherwise.
   * `'model'` strictly follows `word.emphasis.value`.
   * `'rule'` evaluates local rules while still honoring explicit non-derived declarations (`derived === false`).
   *
   * @default 'auto'
   */
  source?: WordEmphasisTriggerSource
  /**
   * Minimum word duration in milliseconds required by rule-based triggering.
   *
   * @default 1000
   */
  minDuration?: number
  /**
   * Minimum trimmed grapheme count for non-CJK words under rule-based triggering.
   *
   * @default 2
   */
  minChars?: number
  /**
   * Maximum trimmed grapheme count for non-CJK words under rule-based triggering.
   *
   * @default 7
   */
  maxChars?: number
  /**
   * Emphasis rendering strategy for words containing Han ideographs or Japanese kana.
   *
   * `'full'` applies all configured channels.
   * `'wave'` applies per-character wave lift only without scale, spread, or glow.
   * `'none'` disables emphasis on CJK words.
   *
   * @default 'full'
   */
  cjk?: WordEmphasisCjkMode
  /**
   * Groups adjacent non-CJK syllables without intervening whitespace into one emphasis unit while keeping per-syllable highlight masks independent.
   *
   * @default true
   */
  mergeAdjacent?: boolean
}

/**
 * Keyframe curve settings driving WAAPI emphasis envelopes.
 */
export interface WordEmphasisCurveConfig {
  /**
   * Normalized time offset (`0 < peakOffset < 1`) where the emphasis reaches peak intensity.
   *
   * @default 0.5
   */
  peakOffset?: number
  /**
   * Share of the word's emphasis duration spread across per-character start delays (`duration * staggerRatio / charCount`).
   * Zero starts all characters together.
   *
   * @default 0.4
   */
  staggerRatio?: number
  /**
   * CSS easing function applied from rest to peak.
   *
   * @default 'cubic-bezier(0.2, 0.4, 0.58, 1)'
   */
  riseEasing?: string
  /**
   * CSS easing function applied from peak back to rest.
   *
   * @default 'cubic-bezier(0.3, 0, 0.58, 1)'
   */
  fallEasing?: string
}

/**
 * Second-order spring physics parameters driving Apple Music-style elastic emphasis envelopes.
 */
export interface WordEmphasisSpringConfig {
  /**
   * Maximum natural period in milliseconds for arrival, decay, and glow envelope springs.
   *
   * @default 3000
   */
  maxPeriod?: number
  /**
   * Damping ratio (`zeta`) shared by arrival, decay, and glow envelope springs.
   * A value of `1` is critically damped, while values below `1` introduce subtle elastic overshoot.
   *
   * @default 1
   */
  dampingRatio?: number
  /**
   * Maximum per-character arrival stagger cap in milliseconds for non-CJK words.
   *
   * @default 400
   */
  staggerCap?: number
  /**
   * Maximum per-character arrival stagger cap in milliseconds for CJK wave lift.
   *
   * @default 800
   */
  ideographicStaggerCap?: number
  /**
   * Multiplier controlling how long each character holds before decay triggers (`duration * holdRatio / charCount`).
   *
   * @default 2
   */
  holdRatio?: number
  /**
   * Stiffness coefficient (`k`) for the baseline neighbor lift spring in CJK wave mode.
   *
   * @default 14
   */
  neighborStiffness?: number
  /**
   * Damping coefficient (`c`) for the baseline neighbor lift spring in CJK wave mode.
   *
   * @default 7
   */
  neighborDamping?: number
}

/**
 * Motion engine settings for vocal emphasis.
 */
export interface WordEmphasisDriverConfig {
  /**
   * Motion engine driving emphasis envelopes.
   *
   * `'curve'` uses compositor-driven WAAPI keyframes.
   * `'spring'` uses closed-form second-order spring physics.
   *
   * @default 'curve'
   */
  mode?: WordEmphasisDriverMode
  /**
   * Keyframe curve settings used when `mode` is `'curve'`.
   */
  curve?: WordEmphasisCurveConfig
  /**
   * Second-order spring settings used when `mode` is `'spring'`.
   */
  spring?: WordEmphasisSpringConfig
}

/**
 * Maps word duration to normalized `[0, 1]` main and glow emphasis intensities.
 */
export interface WordEmphasisIntensityConfig {
  /**
   * Duration-to-intensity mapping curve.
   *
   * `'power'` applies an asymmetric cubic-to-sqrt curve.
   * `'linear'` scales proportionally to the reference duration.
   * `'fixed'` always yields `1`.
   *
   * @default 'power'
   */
  mode?: WordEmphasisIntensityMode
  /**
   * Minimum effective duration in milliseconds used for emphasis timing and intensity calculation.
   *
   * @default 1000
   */
  minDuration?: number
  /**
   * Reference duration in milliseconds for scale and spread intensity.
   *
   * @default 2000
   */
  scaleReference?: number
  /**
   * Reference duration in milliseconds for glow intensity.
   *
   * @default 3000
   */
  glowReference?: number
  /**
   * Lower bound (`0` to `1`) applied to computed main intensity.
   *
   * @default 0
   */
  min?: number
  /**
   * Upper bound (`0` to `1`) applied to computed main intensity.
   *
   * @default 1
   */
  max?: number
}

/**
 * Extra amplification applied to the last sung word in a line.
 */
export interface WordEmphasisLastWordConfig {
  /**
   * Amplifies intensity, glow, and duration for the last sung word in a line.
   *
   * @default true
   */
  enabled?: boolean
  /**
   * Multiplier applied to the computed main intensity before clamping to `[min, max]`.
   *
   * @default 1.6
   */
  intensityScale?: number
  /**
   * Multiplier applied to the computed glow intensity before clamping to `[0, 1]`.
   *
   * @default 1.5
   */
  glowScale?: number
  /**
   * Multiplier applied to the effective emphasis duration.
   *
   * @default 1.2
   */
  durationScale?: number
}

/**
 * Character scaling channel for vocal emphasis.
 */
export interface WordEmphasisScaleConfig {
  /**
   * Scales emphasized characters around their transform origin.
   *
   * @default true
   */
  enabled?: boolean
  /**
   * Maximum scale increment at full intensity `1` (for example `0.12` reaches `1.12x`).
   *
   * @default 0.12
   */
  amount?: number
  /**
   * CSS `transform-origin` applied to emphasized characters.
   *
   * @default 'center'
   */
  origin?: string
}

/**
 * Outward character spread channel accompanying emphasis scaling.
 */
export interface WordEmphasisSpreadConfig {
  /**
   * Pushes characters outward from the word center and subtly shifts them vertically during emphasis.
   *
   * @default true
   */
  enabled?: boolean
  /**
   * Maximum horizontal outward spread in `em` per character offset from center at full intensity `1`.
   *
   * @default 0.036
   */
  horizontal?: number
  /**
   * Maximum vertical shift in `em` at full intensity `1`.
   * Negative values move upward.
   *
   * @default -0.03
   */
  vertical?: number
}

/**
 * Luminous glow channel for vocal emphasis.
 */
export interface WordEmphasisGlowConfig {
  /**
   * Renders a soft glow around emphasized text.
   *
   * @default true
   */
  enabled?: boolean
  /**
   * Element granularity targeted by the glow effect.
   *
   * `'char'` animates per-character staggered glow.
   * `'word'` applies one unified glow envelope across the word.
   *
   * @default 'char'
   */
  scope?: WordEmphasisGlowScope
  /**
   * CSS color for the glow.
   * `'currentColor'` adapts automatically to light and dark themes.
   *
   * @default 'currentColor'
   */
  color?: string
  /**
   * Maximum glow blur radius in `em` at full glow intensity `1`.
   *
   * @default 0.3
   */
  radius?: number
  /**
   * Maximum glow opacity (`0` to `1`) at full glow intensity `1`.
   *
   * @default 0.8
   */
  opacity?: number
}

/**
 * Character lift channel for vocal emphasis.
 */
export interface WordEmphasisLiftConfig {
  /**
   * Lifts emphasized characters with a smooth vertical swell over the word duration.
   *
   * @default true
   */
  enabled?: boolean
  /**
   * Composition mode with word-level float.
   *
   * `'replace'` hands lift control to emphasis and disables word-level float on emphasized words while holding the float baseline.
   * `'add'` stacks emphasis lift on top of word-level float.
   *
   * @default 'replace'
   */
  mode?: WordEmphasisLiftMode
  /**
   * Peak swell vertical offset in `em`.
   * Negative values move upward, matching `float.to` and `spread.vertical`.
   *
   * @default -0.05
   */
  offset?: number
  /**
   * Multiplier applied to lift offset on background vocal lines.
   *
   * @default 2
   */
  backgroundScale?: number
  /**
   * Lead-in time in milliseconds before the word starts.
   *
   * @default 0
   */
  lead?: number
  /**
   * Multiplier scaling lift duration in `'curve'` mode and baseline lift spring period in `'spring'` mode.
   *
   * @default 1.4
   */
  durationScale?: number
}

/**
 * Visual channels composed during vocal emphasis.
 */
export interface WordEmphasisEffectsConfig {
  scale?: WordEmphasisScaleConfig
  spread?: WordEmphasisSpreadConfig
  glow?: WordEmphasisGlowConfig
  lift?: WordEmphasisLiftConfig
}

/**
 * Wind-down behavior when a line deactivates while emphasis is still playing.
 */
export interface WordEmphasisReleaseConfig {
  /**
   * Maximum wind-down duration in milliseconds when the line becomes inactive.
   *
   * @default 250
   */
  duration?: number
}

/**
 * Customizable vocal emphasis animation settings for timed words.
 */
export interface WordEmphasisConfig extends WordEffectConfig {
  trigger?: WordEmphasisTriggerConfig
  driver?: WordEmphasisDriverConfig
  intensity?: WordEmphasisIntensityConfig
  lastWord?: WordEmphasisLastWordConfig
  effects?: WordEmphasisEffectsConfig
  release?: WordEmphasisReleaseConfig
}

/**
 * Effects for timed source segments in word display mode.
 */
export interface WordConfig {
  /**
   * Sweeps the highlight across each timed source segment.
   */
  mask?: WordEffectConfig
  /**
   * Moves each word between the configured offsets and returns it when its source line becomes inactive.
   */
  float?: WordFloatConfig
  /**
   * Accents the characters of words marked for vocal emphasis.
   */
  emphasis?: WordEmphasisConfig
}

/**
 * Fully resolved word effect configuration with all defaults applied.
 */
export type WordConfigRequired = DeepRequired<WordConfig>

/**
 * Fully resolved vocal emphasis configuration with all defaults applied.
 */
export type WordEmphasisConfigRequired = WordConfigRequired['emphasis']

/**
 * Normalized runtime snapshot of word-level effects passed to `TimedWords`.
 */
export interface WordEffects {
  readonly mask: boolean
  readonly float: Readonly<WordConfigRequired['float']>
  readonly emphasis: Readonly<WordEmphasisConfigRequired>
  readonly activeColor: string
  readonly reducedMotion: boolean
  readonly hasModelEmphasis: boolean
}

const deepFreeze = <T>(value: T): Readonly<T> => {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) {
      deepFreeze(child)
    }
    Object.freeze(value)
  }

  return value
}

const DEFAULT_EMPHASIS: Readonly<WordEmphasisConfigRequired> = deepFreeze({
  enabled: true,
  trigger: {
    source: 'auto',
    minDuration: 1000,
    minChars: 2,
    maxChars: 7,
    cjk: 'full',
    mergeAdjacent: true,
  },
  driver: {
    mode: 'curve',
    curve: {
      peakOffset: 0.5,
      staggerRatio: 0.4,
      riseEasing: 'cubic-bezier(0.2, 0.4, 0.58, 1)',
      fallEasing: 'cubic-bezier(0.3, 0, 0.58, 1)',
    },
    spring: {
      maxPeriod: 3000,
      dampingRatio: 1,
      staggerCap: 400,
      ideographicStaggerCap: 800,
      holdRatio: 2,
      neighborStiffness: 14,
      neighborDamping: 7,
    },
  },
  intensity: {
    mode: 'power',
    minDuration: 1000,
    scaleReference: 2000,
    glowReference: 3000,
    min: 0,
    max: 1,
  },
  lastWord: {
    enabled: true,
    intensityScale: 1.6,
    glowScale: 1.5,
    durationScale: 1.2,
  },
  effects: {
    scale: {
      enabled: true,
      amount: 0.12,
      origin: 'center',
    },
    spread: {
      enabled: true,
      horizontal: 0.036,
      vertical: -0.03,
    },
    glow: {
      enabled: true,
      scope: 'char',
      color: 'currentColor',
      radius: 0.3,
      opacity: 0.8,
    },
    lift: {
      enabled: true,
      mode: 'replace',
      offset: -0.05,
      backgroundScale: 2,
      lead: 0,
      durationScale: 1.4,
    },
  },
  release: {
    duration: 250,
  },
})

/**
 * Default configuration snapshot for word-level mask, float, and emphasis effects.
 */
export const DEFAULT: WordConfigRequired = deepFreeze({
  mask: { enabled: true },
  float: { enabled: true, from: 0, to: -2 },
  emphasis: DEFAULT_EMPHASIS,
})

const EMPHASIS_LIMITS = {
  minChars: 1,
  peakOffsetMin: 0.05,
  peakOffsetMax: 0.95,
  staggerRatioMin: 0,
  staggerRatioMax: 2,
  dampingRatioMin: 0.1,
  dampingRatioMax: 2,
  holdRatioMin: 0.1,
  neighborStiffnessMin: 1,
  neighborDampingMin: 0.1,
  referenceDurationMin: 1,
  durationScaleMin: 0.1,
} as const

const finite = (value: number, fallback: number): number => {
  return Number.isFinite(value) ? value : fallback
}

const nonEmptyString = (value: string, fallback: string): string => {
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : fallback
}

/**
 * Clamps and normalizes an emphasis configuration snapshot so invalid numeric or string inputs cannot break animation math.
 */
export const resolveWordEmphasisConfig = (config: Readonly<WordEmphasisConfigRequired>): WordEmphasisConfigRequired => {
  const minChars = Math.max(EMPHASIS_LIMITS.minChars, Math.floor(finite(config.trigger.minChars, DEFAULT_EMPHASIS.trigger.minChars)))
  const maxChars = Math.max(minChars, Math.floor(finite(config.trigger.maxChars, DEFAULT_EMPHASIS.trigger.maxChars)))
  const min = clamp(finite(config.intensity.min, DEFAULT_EMPHASIS.intensity.min), 0, 1)
  const max = clamp(finite(config.intensity.max, DEFAULT_EMPHASIS.intensity.max), min, 1)

  return {
    enabled: Boolean(config.enabled),
    trigger: {
      source: config.trigger.source === 'model' || config.trigger.source === 'rule' ? config.trigger.source : 'auto',
      minDuration: Math.max(0, finite(config.trigger.minDuration, DEFAULT_EMPHASIS.trigger.minDuration)),
      minChars,
      maxChars,
      cjk: config.trigger.cjk === 'wave' || config.trigger.cjk === 'none' ? config.trigger.cjk : 'full',
      mergeAdjacent: Boolean(config.trigger.mergeAdjacent),
    },
    driver: {
      mode: config.driver.mode === 'spring' ? 'spring' : 'curve',
      curve: {
        peakOffset: clamp(
          finite(config.driver.curve.peakOffset, DEFAULT_EMPHASIS.driver.curve.peakOffset),
          EMPHASIS_LIMITS.peakOffsetMin,
          EMPHASIS_LIMITS.peakOffsetMax,
        ),
        staggerRatio: clamp(
          finite(config.driver.curve.staggerRatio, DEFAULT_EMPHASIS.driver.curve.staggerRatio),
          EMPHASIS_LIMITS.staggerRatioMin,
          EMPHASIS_LIMITS.staggerRatioMax,
        ),
        riseEasing: nonEmptyString(config.driver.curve.riseEasing, DEFAULT_EMPHASIS.driver.curve.riseEasing),
        fallEasing: nonEmptyString(config.driver.curve.fallEasing, DEFAULT_EMPHASIS.driver.curve.fallEasing),
      },
      spring: {
        maxPeriod: Math.max(MIN_SPRING_PERIOD_MS, finite(config.driver.spring.maxPeriod, DEFAULT_EMPHASIS.driver.spring.maxPeriod)),
        dampingRatio: clamp(
          finite(config.driver.spring.dampingRatio, DEFAULT_EMPHASIS.driver.spring.dampingRatio),
          EMPHASIS_LIMITS.dampingRatioMin,
          EMPHASIS_LIMITS.dampingRatioMax,
        ),
        staggerCap: Math.max(0, finite(config.driver.spring.staggerCap, DEFAULT_EMPHASIS.driver.spring.staggerCap)),
        ideographicStaggerCap: Math.max(0, finite(config.driver.spring.ideographicStaggerCap, DEFAULT_EMPHASIS.driver.spring.ideographicStaggerCap)),
        holdRatio: Math.max(EMPHASIS_LIMITS.holdRatioMin, finite(config.driver.spring.holdRatio, DEFAULT_EMPHASIS.driver.spring.holdRatio)),
        neighborStiffness: Math.max(
          EMPHASIS_LIMITS.neighborStiffnessMin,
          finite(config.driver.spring.neighborStiffness, DEFAULT_EMPHASIS.driver.spring.neighborStiffness),
        ),
        neighborDamping: Math.max(
          EMPHASIS_LIMITS.neighborDampingMin,
          finite(config.driver.spring.neighborDamping, DEFAULT_EMPHASIS.driver.spring.neighborDamping),
        ),
      },
    },
    intensity: {
      mode: config.intensity.mode === 'linear' || config.intensity.mode === 'fixed' ? config.intensity.mode : 'power',
      minDuration: Math.max(0, finite(config.intensity.minDuration, DEFAULT_EMPHASIS.intensity.minDuration)),
      scaleReference: Math.max(
        EMPHASIS_LIMITS.referenceDurationMin,
        finite(config.intensity.scaleReference, DEFAULT_EMPHASIS.intensity.scaleReference),
      ),
      glowReference: Math.max(EMPHASIS_LIMITS.referenceDurationMin, finite(config.intensity.glowReference, DEFAULT_EMPHASIS.intensity.glowReference)),
      min,
      max,
    },
    lastWord: {
      enabled: Boolean(config.lastWord.enabled),
      intensityScale: Math.max(0, finite(config.lastWord.intensityScale, DEFAULT_EMPHASIS.lastWord.intensityScale)),
      glowScale: Math.max(0, finite(config.lastWord.glowScale, DEFAULT_EMPHASIS.lastWord.glowScale)),
      durationScale: Math.max(EMPHASIS_LIMITS.durationScaleMin, finite(config.lastWord.durationScale, DEFAULT_EMPHASIS.lastWord.durationScale)),
    },
    effects: {
      scale: {
        enabled: Boolean(config.effects.scale.enabled),
        amount: Math.max(0, finite(config.effects.scale.amount, DEFAULT_EMPHASIS.effects.scale.amount)),
        origin: nonEmptyString(config.effects.scale.origin, DEFAULT_EMPHASIS.effects.scale.origin),
      },
      spread: {
        enabled: Boolean(config.effects.spread.enabled),
        horizontal: finite(config.effects.spread.horizontal, DEFAULT_EMPHASIS.effects.spread.horizontal),
        vertical: finite(config.effects.spread.vertical, DEFAULT_EMPHASIS.effects.spread.vertical),
      },
      glow: {
        enabled: Boolean(config.effects.glow.enabled),
        scope: config.effects.glow.scope === 'word' ? 'word' : 'char',
        color: nonEmptyString(config.effects.glow.color, DEFAULT_EMPHASIS.effects.glow.color),
        radius: Math.max(0, finite(config.effects.glow.radius, DEFAULT_EMPHASIS.effects.glow.radius)),
        opacity: clamp(finite(config.effects.glow.opacity, DEFAULT_EMPHASIS.effects.glow.opacity), 0, 1),
      },
      lift: {
        enabled: Boolean(config.effects.lift.enabled),
        mode: config.effects.lift.mode === 'add' ? 'add' : 'replace',
        offset: finite(config.effects.lift.offset, DEFAULT_EMPHASIS.effects.lift.offset),
        backgroundScale: Math.max(0, finite(config.effects.lift.backgroundScale, DEFAULT_EMPHASIS.effects.lift.backgroundScale)),
        lead: Math.max(0, finite(config.effects.lift.lead, DEFAULT_EMPHASIS.effects.lift.lead)),
        durationScale: Math.max(
          EMPHASIS_LIMITS.durationScaleMin,
          finite(config.effects.lift.durationScale, DEFAULT_EMPHASIS.effects.lift.durationScale),
        ),
      },
    },
    release: {
      duration: Math.max(0, finite(config.release.duration, DEFAULT_EMPHASIS.release.duration)),
    },
  }
}

const isEqualValue = (a: unknown, b: unknown): boolean => {
  if (Object.is(a, b)) {
    return true
  }

  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') {
    return false
  }

  const left = a as Record<string, unknown>
  const right = b as Record<string, unknown>
  const keys = Object.keys(left)
  if (keys.length !== Object.keys(right).length) {
    return false
  }

  for (const key of keys) {
    if (!Object.hasOwn(right, key) || !isEqualValue(left[key], right[key])) {
      return false
    }
  }

  return true
}

/**
 * Compares two `WordEffects` snapshots structurally to avoid unnecessary word DOM rebuilds.
 */
export const isSameWordEffects = (a: WordEffects | undefined, b: WordEffects): boolean => {
  return a !== undefined && isEqualValue(a, b)
}

const hasActiveFullChannel = (emphasis: Readonly<WordEmphasisConfigRequired>): boolean => {
  const { scale, spread, glow, lift } = emphasis.effects
  return Boolean(scale.enabled || spread.enabled || glow.enabled || lift.enabled)
}

/**
 * Returns true when transitioning from `previous` to `next` requires rebuilding `TimedWords` DOM nodes, grapheme splits, syllable groups, or float ownership.
 */
export const needsWordRebuild = (previous: WordEffects, next: WordEffects): boolean => {
  if (
    previous.mask !== next.mask ||
    previous.reducedMotion !== next.reducedMotion ||
    previous.hasModelEmphasis !== next.hasModelEmphasis ||
    !isEqualValue(previous.float, next.float)
  ) {
    return true
  }

  const prevEmp = previous.emphasis
  const nextEmp = next.emphasis
  const prevEnabled = Boolean(prevEmp.enabled)
  const nextEnabled = Boolean(nextEmp.enabled)
  if (!prevEnabled && !nextEnabled) {
    return false
  }

  if (prevEnabled !== nextEnabled || !isEqualValue(prevEmp.trigger, nextEmp.trigger)) {
    return true
  }

  if (
    Boolean(prevEmp.effects.lift.enabled) !== Boolean(nextEmp.effects.lift.enabled) ||
    (prevEmp.effects.lift.mode === 'add') !== (nextEmp.effects.lift.mode === 'add') ||
    hasActiveFullChannel(prevEmp) !== hasActiveFullChannel(nextEmp)
  ) {
    return true
  }

  return false
}
