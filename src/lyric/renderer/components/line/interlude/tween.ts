const BEZIER_ERROR_EPSILON = 1e-6
const BEZIER_DERIVATIVE_EPSILON = 1e-12
const BEZIER_MAX_ITERATIONS = 8

export type EasingFunction = (progress: number) => number

export interface TweenOptions {
  /**
   * Segment duration in milliseconds.
   */
  duration?: number

  /**
   * Initial wait in milliseconds before the first segment begins.
   */
  delay?: number

  /**
   * Easing curve mapping linear `[0, 1]` progress to output progress.
   */
  easing?: EasingFunction

  /**
   * Reverses direction after reaching a boundary instead of finishing immediately.
   */
  autoReverse?: boolean

  /**
   * Loops indefinitely across segments until paused or reset.
   */
  repeat?: boolean
}

const TweenState = {
  Idle: 0,
  Delayed: 1,
  Running: 2,
  Stopping: 3,
  Paused: 4,
  Complete: 5,
} as const

type TweenStateValue = (typeof TweenState)[keyof typeof TweenState]

const clamp01 = (value: number): number => {
  return Math.min(1, Math.max(0, value))
}

/**
 * Identity easing returning linear progress unchanged.
 */
export const linearEasing: EasingFunction = (progress: number): number => {
  return clamp01(progress)
}

/**
 * Quadratic ease-in-out curve matching smooth symmetric acceleration and deceleration.
 */
export const quadInOutEasing: EasingFunction = (progress: number): number => {
  const clamped = clamp01(progress)
  if (clamped < 0.5) {
    return 2 * clamped * clamped
  }

  const tail = 2 - 2 * clamped
  return 1 - tail * tail * 0.5
}

/**
 * Builds an easing function for any CSS `cubic-bezier(x1, y1, x2, y2)` curve via Newton-Raphson inversion.
 */
export const createCubicBezier = (x1: number, y1: number, x2: number, y2: number): EasingFunction => {
  const cx = 3 * x1
  const bx = 3 * (x2 - x1) - cx
  const ax = 1 - cx - bx
  const cy = 3 * y1
  const by = 3 * (y2 - y1) - cy
  const ay = 1 - cy - by

  const sampleX = (t: number): number => {
    return ((ax * t + bx) * t + cx) * t
  }

  const sampleDerivativeX = (t: number): number => {
    return (3 * ax * t + 2 * bx) * t + cx
  }

  const sampleY = (t: number): number => {
    return ((ay * t + by) * t + cy) * t
  }

  return (progress: number): number => {
    if (progress <= 0 || progress >= 1) {
      return clamp01(progress)
    }

    let t = progress
    for (let iteration = 0; iteration < BEZIER_MAX_ITERATIONS; iteration++) {
      const error = sampleX(t) - progress
      if (Math.abs(error) < BEZIER_ERROR_EPSILON) {
        break
      }

      const derivative = sampleDerivativeX(t)
      if (Math.abs(derivative) < BEZIER_DERIVATIVE_EPSILON) {
        break
      }

      t -= error / derivative
    }

    return sampleY(clamp01(t))
  }
}

/**
 * CSS `ease` curve (`cubic-bezier(0.25, 0.1, 0.25, 1)`).
 */
export const easeBezier: EasingFunction = createCubicBezier(0.25, 0.1, 0.25, 1)

/**
 * Single-track tween with delay carry-over, optional ping-pong looping, and graceful pause convergence at boundaries.
 */
export class Tween {
  readonly duration: number

  private readonly easing: EasingFunction
  private readonly autoReverse: boolean
  private readonly repeat: boolean
  private state: TweenStateValue = TweenState.Idle
  private delay: number
  private elapsed = 0
  private current = 0
  private forward = true

  constructor(options: TweenOptions = {}) {
    this.duration = Math.max(0, options.duration ?? 0)
    this.delay = Math.max(0, options.delay ?? 0)
    this.easing = options.easing ?? quadInOutEasing
    this.autoReverse = options.autoReverse ?? false
    this.repeat = options.repeat ?? false
  }

  private finishSegment(paused: boolean) {
    this.elapsed = this.duration
    if (paused || this.state === TweenState.Stopping) {
      this.current = this.forward ? 1 : 0
      this.state = TweenState.Paused
      return
    }

    if (this.autoReverse) {
      const wasForward = this.forward
      this.forward = !wasForward
      this.elapsed = 0
      if (!this.repeat && !wasForward) {
        this.current = 0
        this.state = TweenState.Complete
      }
      return
    }

    if (this.repeat) {
      this.elapsed = 0
      return
    }

    this.current = 1
    this.state = TweenState.Complete
  }

  /**
   * Starts the tween from its delay or initial segment, completing immediately when both delay and duration are zero.
   */
  start() {
    if (this.delay > 0) {
      this.state = TweenState.Delayed
      return
    }

    if (this.duration <= 0) {
      this.current = this.forward ? 1 : 0
      this.state = TweenState.Complete
      return
    }

    this.state = TweenState.Running
  }

  /**
   * Positions a non-looping tween at `elapsedMs` from its start, bypassing any initial delay.
   */
  seek(elapsedMs: number) {
    this.delay = 0
    this.forward = true
    if (this.duration <= 0 || elapsedMs >= this.duration) {
      this.elapsed = this.duration
      this.current = 1
      this.state = TweenState.Complete
      return
    }

    this.elapsed = Math.max(0, elapsedMs)
    this.current = clamp01(this.elapsed / Math.max(1e-6, this.duration))
    this.state = TweenState.Running
  }

  /**
   * Current raw linear progress in `[0, 1]`.
   */
  get value(): number {
    return this.current
  }

  /**
   * Whether the tween has never been started.
   */
  get isIdle(): boolean {
    return this.state === TweenState.Idle
  }

  /**
   * Whether the tween has permanently finished all segments.
   */
  get isComplete(): boolean {
    return this.state === TweenState.Complete
  }

  /**
   * Whether the tween has passed its delay and is actively contributing or finished.
   */
  get isActive(): boolean {
    return this.state === TweenState.Running || this.state === TweenState.Stopping || this.state === TweenState.Complete
  }

  /**
   * Whether another wall-clock frame is required before the tween rests at a pause boundary or completes.
   */
  get needsFrame(): boolean {
    return this.state === TweenState.Delayed || this.state === TweenState.Running || this.state === TweenState.Stopping
  }

  /**
   * Advances the tween by `dtMs` milliseconds, finishing the active segment cleanly when `paused` is true.
   */
  tick(dtMs: number, paused: boolean) {
    if (this.state === TweenState.Delayed) {
      this.delay -= dtMs
      if (this.delay > 0) {
        return
      }

      const overflow = -this.delay
      this.delay = 0
      if (this.duration <= 0) {
        this.current = this.forward ? 1 : 0
        this.state = paused ? TweenState.Paused : TweenState.Complete
        return
      }

      this.elapsed = overflow
      this.state = paused ? TweenState.Stopping : TweenState.Running
      if (this.elapsed >= this.duration) {
        this.finishSegment(paused)
      }
    } else if (this.state === TweenState.Running || this.state === TweenState.Stopping) {
      if (this.state === TweenState.Running && paused) {
        this.state = TweenState.Stopping
      } else if (this.state === TweenState.Stopping && !paused) {
        this.state = TweenState.Running
      }

      this.elapsed += dtMs
      if (this.elapsed >= this.duration) {
        this.finishSegment(paused)
      }
    } else if (this.state === TweenState.Paused && !paused) {
      if (this.autoReverse) {
        this.state = TweenState.Running
        this.elapsed = 0
        this.forward = !this.forward
      } else if (this.repeat) {
        this.state = TweenState.Running
        this.elapsed = 0
      } else {
        this.state = TweenState.Complete
      }
    }

    if (this.state === TweenState.Running || this.state === TweenState.Stopping) {
      const progress = clamp01(this.elapsed / Math.max(1e-6, this.duration))
      this.current = this.forward ? progress : 1 - progress
    }
  }

  /**
   * Evaluates the configured easing curve at the current linear progress.
   */
  eased(): number {
    return this.easing(this.current)
  }
}
