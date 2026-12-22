const TWO_PI = 2 * Math.PI
const MIN_PERIOD_MS = 1
const MIN_DAMPING_RATIO = 0.05
const MAX_DAMPING_RATIO = 2

// Treat damping ratios near 1 as critically damped to avoid near-zero sqrt(|1 - zeta^2|) denominators.
const CRITICAL_DAMPING_EPSILON = 1e-6

// Normalized-space rest tolerances (for 0..1 animation channels rather than CSS pixels).
const REST_POSITION_EPSILON = 1e-3
const REST_VELOCITY_EPSILON = 1e-2
const REST_ACCELERATION_EPSILON = 1e-1

// Envelope ratio used to estimate finite settling duration for character wave cutoffs.
const SETTLE_ENVELOPE_THRESHOLD = 0.01
// Exact solution to `(1 + u) * exp(-u) = 0.01` for critically damped unit-step settling.
const CRITICAL_SETTLE_FACTOR = 6.64

const finiteOrZero = (value: number): number => {
  return Number.isFinite(value) ? value : 0
}

const resolvePeriodSeconds = (periodMs: number): number => {
  const safeMs = Number.isFinite(periodMs) ? Math.max(MIN_PERIOD_MS, periodMs) : 1000
  return safeMs / 1000
}

const resolveDampingRatio = (dampingRatio: number): number => {
  if (!Number.isFinite(dampingRatio)) {
    return 1
  }

  return Math.min(MAX_DAMPING_RATIO, Math.max(MIN_DAMPING_RATIO, dampingRatio))
}

/**
 * Closed-form second-order spring tuned for normalized `[0, 1]` animation envelopes.
 *
 * All public durations and frame deltas use milliseconds; physical integration converts internally to seconds.
 */
export class NormalizedSpring {
  private omega: number
  private ratio: number
  private currentPosition: number
  private currentVelocity = 0
  private targetPosition: number
  private settled = true

  private constructor(omega: number, dampingRatio: number, initial: number) {
    const start = finiteOrZero(initial)
    this.omega = omega
    this.ratio = dampingRatio
    this.currentPosition = start
    this.targetPosition = start
  }

  /**
   * Creates a normalized spring from its natural period in milliseconds and damping ratio.
   */
  static fromPeriod(periodMs: number, dampingRatio = 1, initial = 0): NormalizedSpring {
    const omega = TWO_PI / resolvePeriodSeconds(periodMs)
    return new NormalizedSpring(omega, resolveDampingRatio(dampingRatio), initial)
  }

  /**
   * Creates a normalized spring directly from stiffness `k`, damping `c`, and mass `m` coefficients.
   */
  static fromCoefficients(stiffness: number, damping: number, initial = 0, mass = 1): NormalizedSpring {
    const safeMass = Number.isFinite(mass) && mass > 0 ? mass : 1
    const safeStiffness = Number.isFinite(stiffness) && stiffness > 0 ? stiffness : 1
    const omega = Math.sqrt(safeStiffness / safeMass)
    const rawRatio = Number.isFinite(damping) && damping > 0 ? damping / (2 * Math.sqrt(safeStiffness * safeMass)) : 1

    return new NormalizedSpring(omega, Math.max(MIN_DAMPING_RATIO, rawRatio), initial)
  }

  private isAtRest(): boolean {
    const displacement = Math.abs(this.currentPosition - this.targetPosition)
    const speed = Math.abs(this.currentVelocity)
    const accel = Math.abs(this.acceleration)

    return (
      displacement <= REST_POSITION_EPSILON &&
      speed <= REST_VELOCITY_EPSILON &&
      // Prevent slow springs from snapping prematurely while crossing target with residual kinetic energy.
      speed <= REST_POSITION_EPSILON * this.omega &&
      accel <= REST_ACCELERATION_EPSILON
    )
  }

  private evaluate(dtSeconds: number) {
    const y0 = this.currentPosition - this.targetPosition
    const v0 = this.currentVelocity
    const omega = this.omega
    const zeta = this.ratio

    let y = 0
    let v = 0

    if (Math.abs(zeta - 1) <= CRITICAL_DAMPING_EPSILON) {
      const decay = Math.exp(-omega * dtSeconds)
      if (decay > 0) {
        const b = v0 + omega * y0
        y = decay * (y0 + b * dtSeconds)
        v = decay * (v0 - omega * b * dtSeconds)
      }
    } else if (zeta < 1) {
      const gamma = zeta * omega
      const decay = Math.exp(-gamma * dtSeconds)
      if (decay > 0) {
        const omegaD = omega * Math.sqrt(1 - zeta * zeta)
        const angle = omegaD * dtSeconds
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
      const e1 = Math.exp(r1 * dtSeconds)
      const e2 = Math.exp(r2 * dtSeconds)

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

  get dampingRatio(): number {
    return this.ratio
  }

  get acceleration(): number {
    const displacement = this.currentPosition - this.targetPosition
    return -this.omega * this.omega * displacement - 2 * this.ratio * this.omega * this.currentVelocity
  }

  /**
   * Returns true when position, velocity, and acceleration are within normalized settling tolerances.
   */
  get isSettled(): boolean {
    return this.settled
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
   * Updates target, natural period (ms), and damping ratio while preserving current position and velocity.
   */
  retarget(target: number, periodMs: number, dampingRatio = 1) {
    this.omega = TWO_PI / resolvePeriodSeconds(periodMs)
    this.ratio = resolveDampingRatio(dampingRatio)
    this.setTarget(target)
  }

  /**
   * Updates stiffness `k`, damping `c`, and mass `m` while preserving current position, target, and velocity.
   */
  setCoefficients(stiffness: number, damping: number, mass = 1) {
    const safeMass = Number.isFinite(mass) && mass > 0 ? mass : 1
    const safeStiffness = Number.isFinite(stiffness) && stiffness > 0 ? stiffness : 1
    this.omega = Math.sqrt(safeStiffness / safeMass)
    const rawRatio = Number.isFinite(damping) && damping > 0 ? damping / (2 * Math.sqrt(safeStiffness * safeMass)) : 1
    this.ratio = Math.max(MIN_DAMPING_RATIO, rawRatio)

    if (this.isAtRest()) {
      this.currentPosition = this.targetPosition
      this.currentVelocity = 0
      this.settled = true
    } else {
      this.settled = false
    }
  }

  /**
   * Snaps immediately to `value` with zero velocity and enters the settled state.
   */
  jumpToTarget(value = this.targetPosition) {
    const safe = finiteOrZero(value)
    this.currentPosition = safe
    this.targetPosition = safe
    this.currentVelocity = 0
    this.settled = true
  }

  /**
   * Advances the spring analytically by `dtMs` milliseconds and returns true while motion remains active.
   */
  step(dtMs: number, allowSettle = true): boolean {
    if (this.settled) {
      return false
    }

    if (!Number.isFinite(dtMs) || dtMs <= 0) {
      return true
    }

    this.evaluate(dtMs / 1000)
    if (allowSettle && this.isAtRest()) {
      this.currentPosition = this.targetPosition
      this.currentVelocity = 0
      this.settled = true
      return false
    }

    return true
  }

  /**
   * Estimates the settling duration in milliseconds to reach the 1% residual envelope threshold.
   */
  settlingDurationMs(): number {
    const omega = this.omega
    const zeta = this.ratio

    if (Math.abs(zeta - 1) <= CRITICAL_DAMPING_EPSILON) {
      return (CRITICAL_SETTLE_FACTOR / omega) * 1000
    }

    if (zeta > 1) {
      // Overdamped decay is governed by the slow root `r1 = -omega / (zeta + sqrt(zeta^2 - 1))`.
      const root = Math.sqrt(zeta * zeta - 1)
      const slowRate = omega / (zeta + root)
      const slowWeight = (zeta + root) / (2 * root)
      return (Math.log(slowWeight / SETTLE_ENVELOPE_THRESHOLD) / slowRate) * 1000
    }

    const seconds = Math.max(4 / (omega * Math.sqrt(1 - zeta * zeta)), -Math.log(SETTLE_ENVELOPE_THRESHOLD) / (omega * zeta))
    return seconds * 1000
  }
}
