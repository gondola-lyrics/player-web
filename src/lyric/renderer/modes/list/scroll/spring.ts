import { DEFAULT } from './config'

export const MIN_SPRING_RESPONSE = 10
export const MIN_SPRING_DAMPING_RATIO = 0.1

// Treat damping ratios this close to 1 as critically damped to avoid near-zero sqrt(|1 - zeta^2|) denominators.
const CRITICAL_DAMPING_EPSILON = 1e-6

// Absorbs accumulated floating-point drift across frame deltas when checking batch completion.
const BATCH_DEADLINE_EPSILON = 1e-12

// Absorbs floating-point drift from layout recomputation when a row's effective viewport target did not move.
const TARGET_EPSILON = 1e-6

// Thresholds in px, px/s, and px/s^2 for snapping exponentially decaying springs to rest and stopping the frame loop.
const REST_POSITION_EPSILON = 0.05
const REST_VELOCITY_EPSILON = 0.5
const REST_ACCELERATION_EPSILON = 5

// Normalized residual amplitude ratios used to estimate settling deadlines and automatic lead time.
const BATCH_ENVELOPE_THRESHOLD = 0.001
const CONTINUOUS_LEAD_ENVELOPE_THRESHOLD = 0.00073

// Bounds and convergence tolerance (rad/s) keeping the Newton duration solver well-conditioned for extreme inputs.
const MIN_FIT_DURATION_SECONDS = 0.01
const MAX_FIT_DURATION_SECONDS = 10
const FALLBACK_FIT_DURATION_SECONDS = 0.2
const FIT_CONVERGENCE_EPSILON = 1e-3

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

const isSameTarget = (a: number, b: number): boolean => {
  return Math.abs(a - b) <= TARGET_EPSILON
}

/**
 * Estimates the finite settling duration in milliseconds for a zero-initial-velocity batch spring at a 0.001 envelope threshold.
 */
export const estimateBatchDurationMs = (responseMs: number, dampingRatio: number): number => {
  const omega = resolveOmega(responseMs)
  const zeta = resolveDampingRatio(dampingRatio)

  if (zeta < 1) {
    return (Math.log((1 + zeta / Math.sqrt(1 - zeta * zeta)) / BATCH_ENVELOPE_THRESHOLD) / (zeta * omega)) * 1000
  }

  // Approximates the negative Lambert W branch to solve (1 + omega * t) * exp(-omega * t) = threshold.
  const a = -1 - Math.log(Math.exp(-1) * BATCH_ENVELOPE_THRESHOLD)
  const correction = 1 - 1 / (1 + (0.3361 * Math.sqrt(a * 0.5)) / (1 - Math.exp(-0.0201 * Math.sqrt(a)) * 0.0042 * a))
  const seconds = -((-1 - a + correction * -5.950609937518595) * omega + omega) / (omega * omega)

  return Math.max(MIN_SPRING_RESPONSE, seconds * 1000)
}

/**
 * Estimates lead time in milliseconds for a continuous analytic spring using a 0.00073 envelope threshold.
 */
export const estimateContinuousLeadMs = (responseMs: number, dampingRatio: number): number => {
  const omega = resolveOmega(responseMs)
  const zeta = resolveDampingRatio(dampingRatio)
  const seconds =
    zeta >= 1
      ? -Math.log(CONTINUOUS_LEAD_ENVELOPE_THRESHOLD) / (omega * zeta)
      : Math.log(1 / (Math.sqrt(1 - zeta * zeta) * CONTINUOUS_LEAD_ENVELOPE_THRESHOLD)) / (omega * zeta)

  return Math.max(0, seconds * 1000)
}

/**
 * Solves for a tightened natural response period (ms) that reaches the 0.001 batch envelope in `durationMs` while preserving damping ratio.
 */
export const fitSpringResponseForDuration = (dampingRatio: number, durationMs: number): { response: number; dampingRatio: number } => {
  const rawSeconds = Number.isFinite(durationMs) && durationMs > 0 ? durationMs / 1000 : FALLBACK_FIT_DURATION_SECONDS
  const time = Math.min(Math.max(rawSeconds, MIN_FIT_DURATION_SECONDS), MAX_FIT_DURATION_SECONDS)
  const ratio = resolveDampingRatio(dampingRatio)
  const zeta = Math.min(ratio, 1)
  const root = ratio < 1 ? Math.fround(Math.sqrt(Math.fround(1 - ratio * ratio))) : 0

  let omega = 0
  const solve = (guess: number, iterations: number): boolean => {
    omega = guess / time
    let excessiveStep = false

    for (let i = 0; i < iterations; i++) {
      const previous = omega
      let value: number
      let derivative: number

      if (ratio < 1) {
        const envelope = Math.exp(-time * ratio * omega) * ((omega * ratio) / (root * omega))
        value = BATCH_ENVELOPE_THRESHOLD - Math.abs(envelope)
        const numerator = ratio * ratio * time * -(omega * omega) * (envelope > 0 ? -1 : 1)
        derivative = numerator / (Math.fround(Math.exp(Math.fround(omega * time * ratio))) * root * omega * omega)
      } else {
        const phase = time * omega
        value = Math.fround(Math.exp(Math.fround(-phase))) * (phase + 1) - (omega >= 0 ? BATCH_ENVELOPE_THRESHOLD : -BATCH_ENVELOPE_THRESHOLD)
        derivative = -(time * time * omega) / Math.fround(Math.exp(Math.fround(phase)))
      }

      omega -= value / derivative
      if (!Number.isFinite(omega)) {
        return false
      }
      if (i >= 2 && Math.abs(omega - previous) <= FIT_CONVERGENCE_EPSILON) {
        return !excessiveStep
      }
      excessiveStep = previous - omega > 100
    }

    return true
  }

  // Try the faster primary initial guess first, falling back to a conservative guess if Newton steps diverge.
  if (!solve(5, 12)) {
    solve(1, 20)
  }

  const resolvedOmega = Number.isFinite(omega) && Math.abs(omega) > 0.1 ? Math.abs(omega) : (2 * Math.PI) / time
  const response = Math.max(MIN_SPRING_RESPONSE, ((2 * Math.PI) / resolvedOmega) * 1000)

  return { response, dampingRatio: zeta }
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
      displacement <= REST_POSITION_EPSILON &&
      speed <= REST_VELOCITY_EPSILON &&
      // Bounds remaining kinetic overshoot to REST_POSITION_EPSILON even for slow springs.
      speed <= REST_POSITION_EPSILON * this.omega &&
      accel <= REST_ACCELERATION_EPSILON
    )
  }

  private evaluate(dt: number) {
    const y0 = this.currentPosition - this.targetPosition
    const v0 = this.currentVelocity
    const omega = this.omega
    const zeta = this.dampingRatio

    let y = 0
    let v = 0

    if (Math.abs(zeta - 1) <= CRITICAL_DAMPING_EPSILON) {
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
  step(dtSeconds: number, allowSettle = true): boolean {
    if (this.settled) {
      return false
    }

    if (!Number.isFinite(dtSeconds) || dtSeconds <= 0) {
      return true
    }

    this.evaluate(dtSeconds)
    if (allowSettle && this.isAtRest()) {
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
   * Optional finite batch duration in seconds; when set, expiry restarts with zero velocity and snaps at the deadline.
   */
  batchDuration?: number

  /**
   * Snaps directly to `target` on expiry instead of starting spring motion.
   */
  immediate: boolean
}

/**
 * Coordinates an `AnalyticSpring` with a single-slot delayed target and optional deadline-wrapped batch motion.
 */
export class SpringChannel {
  private readonly spring: AnalyticSpring
  private pending?: PendingSpringTarget
  private deadline?: number
  private batchElapsed = 0
  private batchTarget = 0

  constructor(initial = 0, responseMs = DEFAULT.animation.driver.spring.response, dampingRatio = DEFAULT.animation.driver.spring.dampingRatio) {
    this.spring = AnalyticSpring.fromResponse(responseMs, dampingRatio, initial)
  }

  private clearBatch() {
    this.deadline = undefined
    this.batchElapsed = 0
  }

  private beginBatch(target: number, durationSeconds: number, responseMs?: number, dampingRatio?: number) {
    const start = this.spring.position
    if (durationSeconds <= 0 || start === target) {
      this.clearBatch()
      this.spring.jumpToTarget(target)
      if (responseMs !== undefined && dampingRatio !== undefined) {
        this.spring.setParameters(responseMs, dampingRatio)
      }
      return
    }

    this.deadline = durationSeconds
    this.batchElapsed = 0
    this.batchTarget = target
    // Restart from the current visual position with zero velocity so each batch follows a bounded envelope.
    this.spring.jumpToTarget(start)
    this.spring.retarget(target, responseMs, dampingRatio)
  }

  private applyPending(next: PendingSpringTarget) {
    if (next.immediate) {
      this.clearBatch()
      this.spring.jumpToTarget(next.target)
      return
    }

    if (next.batchDuration !== undefined) {
      this.beginBatch(next.target, next.batchDuration, next.response, next.dampingRatio)
      return
    }

    this.clearBatch()
    this.spring.retarget(next.target, next.response, next.dampingRatio)
  }

  private stepSpring(dtSeconds: number) {
    if (this.deadline !== undefined) {
      this.batchElapsed += dtSeconds
      if (this.deadline - this.batchElapsed < BATCH_DEADLINE_EPSILON) {
        this.spring.jumpToTarget(this.batchTarget)
        this.clearBatch()
        return
      }

      this.spring.step(dtSeconds, false)
      return
    }

    this.spring.step(dtSeconds, true)
  }

  private haltOppositeDrift(target: number) {
    if (this.spring.isSettled) {
      return
    }

    const targetDelta = target - this.spring.position
    const currentDelta = this.spring.target - this.spring.position
    if (targetDelta * currentDelta < 0 || targetDelta * this.spring.velocity < 0) {
      // Halt motion heading away from the queued target so stagger delays do not amplify opposite-direction drift.
      this.clearBatch()
      this.spring.jumpToTarget(this.spring.position)
    }
  }

  private hasSameSpringTarget(target: number): boolean {
    if (this.pending) {
      return !this.pending.immediate && isSameTarget(this.pending.target, target)
    }

    return isSameTarget(this.spring.target, target)
  }

  private syncSettledParameters(responseMs?: number, dampingRatio?: number) {
    if (!this.pending && this.deadline === undefined && this.spring.isSettled && (responseMs !== undefined || dampingRatio !== undefined)) {
      this.spring.retarget(this.spring.target, responseMs, dampingRatio)
    }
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
    return this.spring.isSettled && this.pending === undefined && this.deadline === undefined
  }

  /**
   * Returns true while the spring is moving, wrapped in an active batch, or waiting on a delayed target.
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

    // Preserve active or queued spring motion heading to the same target so unrelated layout refreshes do not stall or halt it.
    if (this.hasSameSpringTarget(target)) {
      this.syncSettledParameters(responseMs, dampingRatio)
      return
    }

    const delaySeconds = Number.isFinite(delayMs) && delayMs > 0 ? delayMs / 1000 : 0
    if (delaySeconds <= 0) {
      this.pending = undefined
      this.clearBatch()
      this.spring.retarget(target, responseMs, dampingRatio)
      return
    }

    this.haltOppositeDrift(target)

    this.pending = {
      target,
      delay: delaySeconds,
      response: responseMs,
      dampingRatio,
      immediate: false,
    }
  }

  /**
   * Starts or queues a zero-initial-velocity batch spring that snaps to `target` once `durationMs` elapses.
   */
  setBatchTarget(target: number, delayMs: number, durationMs: number, responseMs?: number, dampingRatio?: number) {
    if (!Number.isFinite(target)) {
      return
    }

    if (this.hasSameSpringTarget(target)) {
      this.syncSettledParameters(responseMs, dampingRatio)
      return
    }

    const delaySeconds = Number.isFinite(delayMs) && delayMs > 0 ? delayMs / 1000 : 0
    const durationSeconds = Number.isFinite(durationMs) && durationMs > 0 ? durationMs / 1000 : 0
    if (delaySeconds <= 0) {
      this.pending = undefined
      this.beginBatch(target, durationSeconds, responseMs, dampingRatio)
      return
    }

    this.haltOppositeDrift(target)

    this.pending = {
      target,
      delay: delaySeconds,
      response: responseMs,
      dampingRatio,
      batchDuration: durationSeconds,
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

    if (!this.pending && this.deadline === undefined && this.spring.isSettled && isSameTarget(this.spring.position, target)) {
      return
    }
    if (this.pending?.immediate && isSameTarget(this.pending.target, target)) {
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
    // Release any active batch deadline so live parameter edits keep instantaneous velocity instead of fighting an old cutoff.
    this.clearBatch()

    if (!this.spring.isSettled) {
      this.spring.setParameters(responseMs, dampingRatio)
    }

    if (this.pending) {
      if (this.pending.immediate && !promoteImmediate) {
        return
      }

      this.pending.response = responseMs
      this.pending.dampingRatio = dampingRatio
      this.pending.batchDuration = undefined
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
    this.clearBatch()
    this.spring.jumpToTarget(this.spring.position)
  }

  /**
   * Discards any queued target and snaps directly to `target`.
   */
  snap(target: number) {
    this.pending = undefined
    this.clearBatch()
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
        this.stepSpring(remaining)
        return true
      }

      const before = this.pending.delay
      const next = this.pending
      this.pending = undefined

      if (before > 0) {
        this.stepSpring(before)
        remaining -= before
      }

      this.applyPending(next)
    }

    if (remaining > 0) {
      this.stepSpring(remaining)
    }

    return this.isActive
  }
}
