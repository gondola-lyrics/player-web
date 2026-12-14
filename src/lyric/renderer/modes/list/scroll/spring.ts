import { DEFAULT } from './config'
import { MIN_SPRING_DAMPING_RATIO, MIN_SPRING_RESPONSE } from './schedule'

const CRITICAL_EPSILON = 1e-6
const POSITION_EPSILON = 0.05
const VELOCITY_EPSILON = 0.5
const ACCELERATION_EPSILON = 5

const resolveOmega = (responseMs: number): number => {
  const safeResponse = Number.isFinite(responseMs) ? Math.max(MIN_SPRING_RESPONSE, responseMs) : DEFAULT.animation.driver.spring.response

  return (2 * Math.PI) / (safeResponse / 1000)
}

const resolveDampingRatio = (dampingRatio: number): number => {
  if (!Number.isFinite(dampingRatio)) {
    return DEFAULT.animation.driver.spring.dampingRatio
  }

  return Math.max(MIN_SPRING_DAMPING_RATIO, dampingRatio)
}

const finiteOrZero = (value: number): number => {
  return Number.isFinite(value) ? value : 0
}

/**
 * Closed-form second-order spring supporting underdamped, critically damped, and overdamped motion.
 */
export class AnalyticSpring {
  private omega: number
  private dampingRatio: number
  private currentPosition: number
  private currentVelocity = 0
  private targetPosition: number
  private settled = true

  private constructor(omega: number, dampingRatio: number, initial: number) {
    const start = finiteOrZero(initial)
    this.omega = omega
    this.dampingRatio = dampingRatio
    this.currentPosition = start
    this.targetPosition = start
  }

  /**
   * Creates a spring from its natural response period in milliseconds and damping ratio.
   */
  static fromResponse(responseMs: number, dampingRatio: number, initial = 0): AnalyticSpring {
    return new AnalyticSpring(resolveOmega(responseMs), resolveDampingRatio(dampingRatio), initial)
  }

  /**
   * Creates a spring directly from stiffness, damping, and mass coefficients.
   */
  static fromCoefficients(stiffness: number, damping: number, initial = 0, mass = 1): AnalyticSpring {
    const safeMass = Number.isFinite(mass) && mass > 0 ? mass : 1
    const safeStiffness = Number.isFinite(stiffness) && stiffness > 0 ? stiffness : 1
    const omega = Math.sqrt(safeStiffness / safeMass)
    const rawRatio = Number.isFinite(damping) && damping > 0 ? damping / (2 * Math.sqrt(safeStiffness * safeMass)) : 1

    return new AnalyticSpring(omega, Math.max(MIN_SPRING_DAMPING_RATIO, rawRatio), initial)
  }

  private isAtRest(): boolean {
    const displacement = Math.abs(this.currentPosition - this.targetPosition)
    const speed = Math.abs(this.currentVelocity)
    const accel = Math.abs(this.acceleration)

    return (
      displacement <= POSITION_EPSILON &&
      speed <= VELOCITY_EPSILON &&
      // Bounds remaining kinetic overshoot to POSITION_EPSILON even for slow springs.
      speed <= POSITION_EPSILON * this.omega &&
      accel <= ACCELERATION_EPSILON
    )
  }

  private evaluate(dt: number) {
    const y0 = this.currentPosition - this.targetPosition
    const v0 = this.currentVelocity
    const omega = this.omega
    const zeta = this.dampingRatio

    let y = 0
    let v = 0

    if (Math.abs(zeta - 1) <= CRITICAL_EPSILON) {
      const decay = Math.exp(-omega * dt)
      if (decay > 0) {
        const b = v0 + omega * y0
        y = decay * (y0 + b * dt)
        v = decay * (v0 - omega * b * dt)
      }
    } else if (zeta < 1) {
      const gamma = zeta * omega
      const decay = Math.exp(-gamma * dt)
      if (decay > 0) {
        const omegaD = omega * Math.sqrt(1 - zeta * zeta)
        const angle = omegaD * dt
        const cos = Math.cos(angle)
        const sin = Math.sin(angle)
        const b = (v0 + gamma * y0) / omegaD

        y = decay * (y0 * cos + b * sin)
        v = decay * (v0 * cos - ((gamma * v0 + omega * omega * y0) / omegaD) * sin)
      }
    } else {
      const root = Math.sqrt(zeta * zeta - 1)
      // Rationalize the slow root to prevent catastrophic cancellation at high damping ratios.
      const r2 = -omega * (zeta + root)
      const r1 = (omega * omega) / r2
      const c1 = (v0 - r2 * y0) / (r1 - r2)
      const c2 = y0 - c1
      const e1 = Math.exp(r1 * dt)
      const e2 = Math.exp(r2 * dt)

      y = c1 * e1 + c2 * e2
      v = c1 * r1 * e1 + c2 * r2 * e2
    }

    this.currentPosition = this.targetPosition + y
    this.currentVelocity = v
  }

  get position(): number {
    return this.currentPosition
  }

  get velocity(): number {
    return this.currentVelocity
  }

  get target(): number {
    return this.targetPosition
  }

  get acceleration(): number {
    const displacement = this.currentPosition - this.targetPosition

    return -this.omega * this.omega * displacement - 2 * this.dampingRatio * this.omega * this.currentVelocity
  }

  /**
   * Returns true when displacement, speed, and acceleration are all within settling thresholds.
   */
  get isSettled(): boolean {
    return this.settled
  }

  /**
   * Updates response and damping parameters while preserving current position and instantaneous velocity.
   */
  setParameters(responseMs: number, dampingRatio: number) {
    this.omega = resolveOmega(responseMs)
    this.dampingRatio = resolveDampingRatio(dampingRatio)
    if (this.isAtRest()) {
      this.currentPosition = this.targetPosition
      this.currentVelocity = 0
      this.settled = true
    } else {
      this.settled = false
    }
  }

  /**
   * Retargets the spring while preserving current position and instantaneous velocity.
   */
  setTarget(target: number) {
    if (!Number.isFinite(target)) {
      return
    }

    this.targetPosition = target
    if (this.isAtRest()) {
      this.currentPosition = target
      this.currentVelocity = 0
      this.settled = true
    } else {
      this.settled = false
    }
  }

  /**
   * Atomically updates target and optional spring parameters while preserving current position and velocity.
   */
  retarget(target: number, responseMs?: number, dampingRatio?: number) {
    if (responseMs !== undefined) {
      this.omega = resolveOmega(responseMs)
    }
    if (dampingRatio !== undefined) {
      this.dampingRatio = resolveDampingRatio(dampingRatio)
    }

    this.setTarget(target)
  }

  /**
   * Immediately snaps the spring to a position with zero velocity and enters the settled state.
   */
  jumpToTarget(value = this.targetPosition) {
    const safe = finiteOrZero(value)
    this.currentPosition = safe
    this.targetPosition = safe
    this.currentVelocity = 0
    this.settled = true
  }

  /**
   * Advances the spring analytically by `dtSeconds` and returns true while motion remains active.
   */
  step(dtSeconds: number): boolean {
    if (this.settled) {
      return false
    }

    if (!Number.isFinite(dtSeconds) || dtSeconds <= 0) {
      return true
    }

    this.evaluate(dtSeconds)
    if (this.isAtRest()) {
      this.currentPosition = this.targetPosition
      this.currentVelocity = 0
      this.settled = true
      return false
    }

    return true
  }
}

interface PendingSpringTarget {
  /**
   * Target position in CSS pixels applied once the delay expires.
   */
  target: number

  /**
   * Remaining wait time in seconds before applying this target.
   */
  delay: number

  /**
   * Optional spring response period in milliseconds applied alongside this target.
   */
  response?: number

  /**
   * Optional spring damping ratio applied alongside this target.
   */
  dampingRatio?: number

  /**
   * Snaps directly to `target` on expiry instead of starting spring motion.
   */
  immediate: boolean
}

/**
 * Coordinates an `AnalyticSpring` with a single-slot delayed target so staggered rows keep their existing trajectory until release.
 */
export class SpringChannel {
  private readonly spring: AnalyticSpring
  private pending?: PendingSpringTarget

  constructor(initial = 0, responseMs = DEFAULT.animation.driver.spring.response, dampingRatio = DEFAULT.animation.driver.spring.dampingRatio) {
    this.spring = AnalyticSpring.fromResponse(responseMs, dampingRatio, initial)
  }

  private applyPending(next: PendingSpringTarget) {
    if (next.immediate) {
      this.spring.jumpToTarget(next.target)
      return
    }

    this.spring.retarget(next.target, next.response, next.dampingRatio)
  }

  get position(): number {
    return this.spring.position
  }

  get velocity(): number {
    return this.spring.velocity
  }

  get target(): number {
    return this.pending ? this.pending.target : this.spring.target
  }

  get isSettled(): boolean {
    return this.spring.isSettled && this.pending === undefined
  }

  /**
   * Returns true while the spring is moving or a delayed target is still waiting to fire.
   */
  get isActive(): boolean {
    return !this.isSettled
  }

  /**
   * Updates the target immediately or after `delayMs`; overwriting an earlier pending target avoids queue buildup.
   */
  setTarget(target: number, delayMs = 0, responseMs?: number, dampingRatio?: number) {
    if (!Number.isFinite(target)) {
      return
    }

    const delaySeconds = Number.isFinite(delayMs) && delayMs > 0 ? delayMs / 1000 : 0
    if (delaySeconds <= 0) {
      this.pending = undefined
      this.spring.retarget(target, responseMs, dampingRatio)
      return
    }

    // Already at rest on this exact target with no queued change: avoid waking the frame loop needlessly.
    if (!this.pending && this.spring.isSettled && this.spring.position === target) {
      if (responseMs !== undefined && dampingRatio !== undefined) {
        this.spring.setParameters(responseMs, dampingRatio)
      }
      return
    }

    if (!this.spring.isSettled) {
      const targetDelta = target - this.spring.position
      const currentDelta = this.spring.target - this.spring.position
      if (targetDelta * currentDelta < 0 || targetDelta * this.spring.velocity < 0) {
        // Halt motion heading away from the queued target so stagger delays do not amplify opposite-direction drift.
        this.spring.jumpToTarget(this.spring.position)
      }
    }

    this.pending = {
      target,
      delay: delaySeconds,
      response: responseMs,
      dampingRatio,
      immediate: false,
    }
  }

  /**
   * Holds the current trajectory until `delayMs` elapses, then snaps directly to `target`.
   */
  scheduleSnap(target: number, delayMs: number) {
    if (!Number.isFinite(target)) {
      return
    }

    const delaySeconds = Number.isFinite(delayMs) && delayMs > 0 ? delayMs / 1000 : 0
    if (delaySeconds <= 0) {
      this.snap(target)
      return
    }

    if (!this.pending && this.spring.isSettled && this.spring.position === target) {
      return
    }

    this.pending = {
      target,
      delay: delaySeconds,
      immediate: true,
    }
  }

  /**
   * Applies live spring parameter updates to in-flight and queued targets without restarting settled rows.
   */
  updateParameters(responseMs: number, dampingRatio: number, promoteImmediate = false) {
    if (!this.spring.isSettled) {
      this.spring.setParameters(responseMs, dampingRatio)
    }

    if (this.pending) {
      if (this.pending.immediate && !promoteImmediate) {
        return
      }

      this.pending.response = responseMs
      this.pending.dampingRatio = dampingRatio
      if (promoteImmediate) {
        this.pending.immediate = false
      }
    }
  }

  /**
   * Halts current motion in place and discards any queued target.
   */
  freeze() {
    this.pending = undefined
    this.spring.jumpToTarget(this.spring.position)
  }

  /**
   * Discards any queued target and snaps directly to `target`.
   */
  snap(target: number) {
    this.pending = undefined
    this.spring.jumpToTarget(target)
  }

  /**
   * Advances the channel by `dtSeconds`, splitting frames cleanly at delay boundaries, and returns whether it remains active.
   */
  step(dtSeconds: number): boolean {
    if (!Number.isFinite(dtSeconds) || dtSeconds <= 0) {
      return this.isActive
    }

    let remaining = dtSeconds
    if (this.pending) {
      if (remaining < this.pending.delay) {
        this.pending.delay -= remaining
        this.spring.step(remaining)
        return true
      }

      const before = this.pending.delay
      const next = this.pending
      this.pending = undefined

      if (before > 0) {
        this.spring.step(before)
        remaining -= before
      }

      this.applyPending(next)
    }

    if (remaining > 0) {
      this.spring.step(remaining)
    }

    return this.isActive
  }
}
