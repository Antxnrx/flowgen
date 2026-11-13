import { SIGMA_FALLBACK_DIV, TICK_HZ_ACTIVE, fromLocal, type LatLon } from '@flowgen/attach-core';
import { truthSeries, durationS, type Path } from './path.ts';
import { gaussian, substream } from './rng.ts';
import type { FixRow, SessionRow } from './rows.ts';

/**
 * σ for a run: one number, or a piecewise-linear schedule of `[seconds, sigmaM]` knots.
 *
 * Variable *within* a run because real GPS is: it degrades under tree cover and between
 * buildings and recovers in the open (FG-17 §Done when). Paths are deterministic, so a
 * schedule in time is a schedule in space — "σ doubles for the ten seconds the walker is
 * under the trees" is two pairs of knots. Before the first knot and after the last, σ holds.
 * Two knots at the same instant give a step change.
 */
export type SigmaSchedule = number | ReadonlyArray<readonly [tS: number, sigmaM: number]>;

/**
 * The error model. **Default: isotropic 2-D Gaussian, independent per fix** — exactly what
 * doc 02's containment integral assumes, so the distance from truth is Rayleigh(σ) and
 * `containment()` is calibrated against these fixes by construction.
 *
 * Doc 02 §Containment probability is explicit that real GNSS is neither isotropic nor
 * Gaussian nor independent, and that this is *unmeasured*. Each option below breaks one of
 * those three assumptions on purpose, so the state machine can be shown what the model
 * does not cover before a field walk shows it the hard way:
 *
 * | option | breaks | what it models | what σ means then |
 * | --- | --- | --- | --- |
 * | `correlationS` | independence | the slow wander of real GNSS error — first-order Gauss-Markov, AR(1), time constant τ | unchanged: each fix's marginal is still N(0, σ²) per axis |
 * | `axisRatio` | isotropy | satellite geometry: an error *ellipse*, doc 02 falsification test 7 | unchanged: σ² is the mean of the two axis variances, so `sigmaFrom` still recovers it |
 * | `outlierProb` | Gaussianity | multipath: a fraction of fixes drawn `outlierScale` times wider | **inflated** to σ·√(1 − p + p·s²). σ names the core, as a platform would |
 */
export interface NoiseModel {
  /** AR(1) time constant, seconds. 0 (default) is independent fixes. */
  correlationS?: number;
  /** Major / minor axis standard deviation, `>= 1`. 1 (default) is circular. */
  axisRatio?: number;
  /** Compass bearing of the major axis. Default 0. */
  axisBearingDeg?: number;
  /** Probability a fix is an outlier, `[0, 1)`. Default 0. */
  outlierProb?: number;
  /** Outlier σ as a multiple of the core σ. Default 5. */
  outlierScale?: number;
}

/**
 * What `accuracy_m` means on the platform being imitated. Doc 02 §Getting σ, and FG-15
 * §The trap to avoid: the same field name carries two confidence levels ~1.6× apart.
 *
 * - `w3c` (default) — the W3C 95% 2-D radius, `σ × SIGMA_FALLBACK_DIV` (2.45).
 * - `sigma` — already one standard deviation, as a surveyed point or a test fixture.
 *
 * The divisor is `attach-core`'s constant, imported, not restated: if 2.45 moves, what a
 * synthetic W3C fix claims moves with it.
 *
 * Names match FG-38's `RawFix.accuracyConvention` (`'w3c' | 'android' | 'sigma'`), so a
 * synthetic row maps onto the fix pipeline's input without translation. **`android` is
 * deliberately absent:** FG-38 defines it as the 68% 2-D radius, 1.51σ, via
 * `attach-core`'s `P_ACCURACY_ANDROID`, which is not on `main` yet. Adding it here before
 * that constant lands would be a third definition of a convention that already has two
 * (doc 02's prose says "one σ"). Add it as an import once FG-38 merges.
 */
export type AccuracyConvention = 'w3c' | 'sigma';

export interface GenerateOptions {
  path: Path;
  /** The agent's anchor. Path coordinates are metres about it. */
  anchor: LatLon;
  /** Any integer. Same seed and options, same rows, bit for bit. */
  seed: number;
  /** Per-axis σ, metres. See {@link SigmaSchedule}. */
  sigma: SigmaSchedule;
  noise?: NoiseModel;
  /** Fix rate. Default `TICK_HZ_ACTIVE` from `attach-core`. */
  tickHz?: number;
  /** Epoch ms of the first fix. Default 2026-01-01T00:00:00Z — fixed, so rows are reproducible. */
  startMs?: number;
  /** Metres per step. Default 0.7; at 1.4 m/s that is 120 steps a minute. */
  stepLengthM?: number;
  /**
   * Doppler speed noise, m/s per axis. Default 0.1. Reported speed is the magnitude of a
   * noisy velocity vector, so a stationary user reads Rayleigh(0.1) — mean 0.13 m/s, never
   * negative, never exactly zero, which is what phones do.
   */
  speedSdMps?: number;
  /**
   * Probability `speed_mps` is null on a fix. Default 0. `attach-state` refuses to attach
   * on null speed, and its README asks how often that happens in `auto` mode — a question
   * only real hardware can answer. This knob exercises the consequence; it does not
   * answer the question.
   */
  speedNullProb?: number;
  accuracyConvention?: AccuracyConvention;
  /**
   * Multiplier on the claimed accuracy. Default 1 — the claim is honest *in its
   * convention*. Set it to make a platform over- or under-claim, which is the case doc 02
   * says to measure rather than trust.
   */
  accuracyMisreport?: number;
  /** Default: a UUID derived from the seed, so it is reproducible too. */
  sessionId?: string;
  /**
   * `session.label`. Default `synthetic/<pattern>/<variant>/<seed>` — the field-walk
   * protocol's `<walk_id>/<pattern>/<variant>/<rep>` shape (FG-31), with `synthetic` as the
   * walk id and the seed as the rep, so a synthetic and a live session of the same pattern
   * differ in exactly the segments that should differ.
   */
  label?: string;
}

/**
 * What a fix was generated *from*. Not stored — there is no column for the truth in
 * phase 3, and inventing one here would make synthetic sessions a different shape. It is
 * returned alongside, index-aligned with `fixes`, for tests and for FG-19 to draw.
 */
export interface TruthSample {
  /** Same as the fix's `t`. */
  t: number;
  /** True position, metres east and north of the anchor. */
  x: number;
  y: number;
  /** True distance from the anchor. */
  dM: number;
  /** The σ in force at this instant — the schedule's value, not anything measured. */
  sigmaM: number;
  /** True ground speed. */
  speedMps: number;
  /** Which leg of the path. */
  leg: number;
  /** The error added, metres. `fix − truth`, in the local frame. */
  ex: number;
  ey: number;
  /** Drawn from the outlier component. */
  outlier: boolean;
}

export interface SyntheticRun {
  session: SessionRow;
  /** One per tick, in time order. Insert these into `fix` as they are. */
  fixes: FixRow[];
  /** Index-aligned with `fixes`. */
  truth: TruthSample[];
  /**
   * What every row's `accuracyM` means. Run-level, because the `fix` table has no column
   * for it (FG-38 §What the `fix` table cannot carry) — a consumer building FG-38's
   * `RawFix` copies this onto each fix.
   */
  accuracyConvention: AccuracyConvention;
}

/** 2026-01-01T00:00:00Z. Arbitrary, fixed, and far from 1970 so a zero is never mistaken for it. */
export const DEFAULT_START_MS = Date.UTC(2026, 0, 1);

/**
 * Generate one synthetic run.
 *
 * Samples `path` at `tickHz`, adds noise from the model, and returns `fix` rows with
 * `source = 'synthetic'`, a `session` row for them to belong to, and the ground truth.
 * Pure: no clock, no I/O, no global randomness. Same options, same output.
 *
 * Each concern draws from its own seeded stream (`rng.ts` §Why named sub-streams), so the
 * position noise does not change when an unrelated knob does. In particular, two runs that
 * differ only in a constant σ have error vectors in exact proportion.
 */
export function generate(o: GenerateOptions): SyntheticRun {
  const tickHz = o.tickHz ?? TICK_HZ_ACTIVE;
  const startMs = o.startMs ?? DEFAULT_START_MS;
  const stepLengthM = o.stepLengthM ?? 0.7;
  const speedSd = o.speedSdMps ?? 0.1;
  const nullProb = o.speedNullProb ?? 0;
  const convention = o.accuracyConvention ?? 'w3c';
  const misreport = o.accuracyMisreport ?? 1;
  const n = o.noise ?? {};
  const tau = n.correlationS ?? 0;
  const k = n.axisRatio ?? 1;
  const axisB = ((n.axisBearingDeg ?? 0) * Math.PI) / 180;
  const pOut = n.outlierProb ?? 0;
  const sOut = n.outlierScale ?? 5;

  if (!Number.isInteger(o.seed)) throw new RangeError(`seed must be an integer, got ${o.seed}`);
  // a tangent plane at a pole has no east, and the fix table's own CHECK stops at 90
  if (!(Math.abs(o.anchor.lat) < 89)) throw new RangeError(`anchor latitude must be within ±89°, got ${o.anchor.lat}`);
  if (!(Math.abs(o.anchor.lon) <= 180)) throw new RangeError(`anchor longitude must be within ±180°, got ${o.anchor.lon}`);
  positive('tickHz', tickHz);
  positive('stepLengthM', stepLengthM);
  nonNegative('speedSdMps', speedSd);
  nonNegative('correlationS', tau);
  nonNegative('accuracyMisreport', misreport);
  if (!Number.isFinite(startMs)) throw new RangeError(`startMs must be finite, got ${startMs}`);
  if (!(Number.isFinite(k) && k >= 1)) throw new RangeError(`axisRatio must be >= 1, got ${k}`);
  if (!(pOut >= 0 && pOut < 1)) throw new RangeError(`outlierProb must be in [0, 1), got ${pOut}`);
  if (!(nullProb >= 0 && nullProb <= 1)) throw new RangeError(`speedNullProb must be in [0, 1], got ${nullProb}`);
  positive('outlierScale', sOut);
  const sigmaAt = schedule(o.sigma);

  const dt = 1 / tickHz;
  const count = Math.floor(durationS(o.path) * tickHz + 1e-9) + 1;
  const tsS = Array.from({ length: count }, (_, i) => i * dt);
  const truth = truthSeries(o.path, tsS);

  // Unit-variance AR(1) per axis. rho = 0 is independent fixes.
  const rho = tau > 0 ? Math.exp(-dt / tau) : 0;
  const innov = Math.sqrt(1 - rho * rho);
  // Axis scales with a^2 + b^2 = 2, so the per-axis variance averages to sigma^2 at any
  // ratio — sigmaFrom's sqrt(ss / n / 2) reads sigma whatever the ellipse's shape.
  const aMaj = Math.sqrt((2 * k * k) / (1 + k * k));
  const aMin = Math.sqrt(2 / (1 + k * k));
  const maj = { x: Math.sin(axisB), y: Math.cos(axisB) };
  const min = { x: Math.cos(axisB), y: -Math.sin(axisB) };

  const gNoise = gaussian(substream(o.seed, 'noise'));
  const uOut = substream(o.seed, 'outlier');
  const gOut = gaussian(substream(o.seed, 'outlier-draw'));
  const gSpeed = gaussian(substream(o.seed, 'speed'));
  const uNull = substream(o.seed, 'speed-null');

  const sessionId = o.sessionId ?? uuidFrom(o.seed);
  const label = o.label ?? `synthetic/${o.path.pattern}/${o.path.variant}/${o.seed}`;

  const fixes: FixRow[] = [];
  const out: TruthSample[] = [];
  let z1 = 0;
  let z2 = 0;
  let prevWalked = 0;

  for (let i = 0; i < count; i++) {
    const tr = truth[i]!;
    const tS = tsS[i]!;
    const sigma = sigmaAt(tS);

    // Every stream advances by the same amount on every fix, whatever the options, so no
    // knob can shift another stream's alignment.
    const n1 = gNoise();
    const n2 = gNoise();
    z1 = i === 0 ? n1 : rho * z1 + innov * n1;
    z2 = i === 0 ? n2 : rho * z2 + innov * n2;
    const isOut = uOut() < pOut;
    const w1 = gOut();
    const w2 = gOut();
    const s1 = gSpeed();
    const s2 = gSpeed();
    const isNull = uNull() < nullProb;

    let ex: number;
    let ey: number;
    if (isOut) {
      ex = sigma * sOut * w1;
      ey = sigma * sOut * w2;
    } else {
      const u = sigma * aMaj * z1;
      const v = sigma * aMin * z2;
      ex = u * maj.x + v * min.x;
      ey = u * maj.y + v * min.y;
    }

    const steps = i === 0 ? 0 : Math.floor(tr.walkedM / stepLengthM) - Math.floor(prevWalked / stepLengthM);
    prevWalked = tr.walkedM;

    const t = startMs + Math.round(tS * 1000);
    const { lat, lon } = fromLocal(o.anchor, { x: tr.x + ex, y: tr.y + ey });
    const claimed = (convention === 'w3c' ? sigma * SIGMA_FALLBACK_DIV : sigma) * misreport;

    fixes.push({
      sessionId,
      t,
      lat,
      lon,
      accuracyM: claimed,
      speedMps: isNull ? null : Math.hypot(tr.speedMps + speedSd * s1, speedSd * s2),
      source: 'synthetic',
      stepsSincePrev: steps,
    });
    out.push({
      t,
      x: tr.x,
      y: tr.y,
      dM: Math.hypot(tr.x, tr.y),
      sigmaM: sigma,
      speedMps: tr.speedMps,
      leg: tr.leg,
      ex,
      ey,
      outlier: isOut,
    });
  }

  return {
    session: { id: sessionId, source: 'synthetic', label, startedAt: startMs },
    fixes,
    truth: out,
    accuracyConvention: convention,
  };
}

/** Compile a {@link SigmaSchedule} into `tS -> sigmaM`. Exported for the harness to draw. */
export function schedule(s: SigmaSchedule): (tS: number) => number {
  if (typeof s === 'number') {
    nonNegative('sigma', s);
    return () => s;
  }
  if (s.length === 0) throw new RangeError('sigma schedule needs at least one knot');
  s.forEach(([t, v], i) => {
    if (!Number.isFinite(t)) throw new RangeError(`sigma knot ${i}: time must be finite`);
    nonNegative(`sigma knot ${i}`, v);
    if (i > 0 && t < s[i - 1]![0]) throw new RangeError(`sigma knot ${i}: times must not decrease`);
  });
  return (tS) => {
    const first = s[0]!;
    if (tS <= first[0]) return first[1];
    for (let i = 1; i < s.length; i++) {
      const [t1, v1] = s[i]!;
      if (tS < t1) {
        const [t0, v0] = s[i - 1]!;
        return v0 + ((v1 - v0) * (tS - t0)) / (t1 - t0);
      }
    }
    return s[s.length - 1]![1];
  };
}

/** A v4-shaped UUID from the seed. Reproducible, which a random one would not be. */
function uuidFrom(seed: number): string {
  const u = substream(seed, 'session');
  const bytes = Array.from({ length: 16 }, () => Math.floor(u() * 256));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const h = bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function positive(name: string, v: number): void {
  if (!(Number.isFinite(v) && v > 0)) throw new RangeError(`${name} must be finite and > 0, got ${v}`);
}

function nonNegative(name: string, v: number): void {
  if (!(Number.isFinite(v) && v >= 0)) throw new RangeError(`${name} must be finite and >= 0, got ${v}`);
}
