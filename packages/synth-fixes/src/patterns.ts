import { P_ATTACH, P_NOTIFY, reachOf } from '@flowgen/attach-core';
import type { Local } from '@flowgen/attach-core';
import { polar } from './path.ts';
import type { Leg, Path, PatternId } from './path.ts';

/**
 * The five walks FG-17 names. Each returns a {@link Path} — ground truth only, no noise —
 * in metres about the agent's anchor at `(0, 0)`.
 *
 * Each path carries a `pattern` id and a `variant` from the field-walk protocol (FG-31,
 * `docs/protocols/field-walk.md` §Walk patterns): `standing_still`, `straight_approach`,
 * `tangential_pass`, `boundary_loiter`, `walk_away_return`. Same vocabulary for real and
 * synthetic walks, so FG-20 can compare them by label. Where a default here matches a
 * protocol variant the variant is named for it; every constructor takes `variant` to
 * override, e.g. `tangentialPass({ missM: R, variant: 'grazing' })`.
 *
 * Bearings are compass degrees, clockwise from north, because that is how a walk is
 * described out loud. Every default below is chosen to be the *interesting* case for an
 * 8 m agent at σ = 2 m (doc 02 G3's worked example), and every one is overridable.
 *
 * 1.4 m/s is the walking pace doc 06 G2 uses; 0.7 m is a typical adult step, which makes
 * that pace 120 steps a minute — `generate` derives `steps_since_prev` from it.
 */

/** Doc 06 G2's walking pace. */
export const WALK_MPS = 1.4;

function finite(name: string, v: number, min = -Infinity, strict = false): void {
  if (!Number.isFinite(v) || (strict ? v <= min : v < min)) {
    throw new RangeError(`${name} must be finite and ${strict ? '>' : '>='} ${min}, got ${v}`);
  }
}

// ---------------------------------------------------------------------------------------

export interface StandStillOptions {
  /** Distance from the anchor, metres. Default 0 — on the anchor. */
  distanceM?: number;
  bearingDeg?: number;
  /** Default 600 s, the ten minutes falsification test 1 asks for. */
  durationS?: number;
  /** Default `anchor` at distance 0, else `offset`. */
  variant?: string;
}

/**
 * **Standing still.** The case G1 exists for: every fix moves, the user does not, and
 * `steps_since_prev` is zero throughout. Also the σ-recovery fixture — a long stand is a
 * direct sample of the noise distribution, which is exactly how M0's survey measures it.
 */
export function standStill(o: StandStillOptions = {}): Path {
  const { distanceM = 0, bearingDeg = 0, durationS = 600 } = o;
  finite('distanceM', distanceM, 0);
  finite('durationS', durationS, 0);
  return {
    pattern: 'standing_still',
    variant: o.variant ?? (distanceM === 0 ? 'anchor' : 'offset'),
    name: `stand-still d=${distanceM}`,
    start: polar(distanceM, bearingDeg),
    legs: [{ kind: 'stand', durationS }],
  };
}

// ---------------------------------------------------------------------------------------

export interface ApproachOptions {
  /** Start distance, metres. Default 40 — well outside the earcon edge. */
  fromM?: number;
  /** Where the walker comes from. Default 180, from the south. */
  bearingDeg?: number;
  speedMps?: number;
  /** Where they stop, metres from the anchor. Default 0 — the protocol's `stop_at_anchor`. */
  stopAtM?: number;
  /** How long they then stand. Default 60 s. */
  dwellS?: number;
  /** Default `stop_at_anchor` at 0, else `stop_short`. */
  variant?: string;
}

/**
 * **Straight approach and stop.** The case attachment is *for*: walk in, slow, stand. It
 * must produce both the earcon (`idle -> pulling`) and, once stopped and the dwell served,
 * `pulling -> attached`. The tangential pass is its control.
 */
export function straightApproach(o: ApproachOptions = {}): Path {
  const { fromM = 40, bearingDeg = 180, speedMps = WALK_MPS, stopAtM = 0, dwellS = 60 } = o;
  finite('fromM', fromM, 0);
  finite('stopAtM', stopAtM, 0);
  finite('speedMps', speedMps, 0, true);
  finite('dwellS', dwellS, 0);
  if (stopAtM > fromM) throw new RangeError(`stopAtM ${stopAtM} is further out than fromM ${fromM}`);
  return {
    pattern: 'straight_approach',
    variant: o.variant ?? (stopAtM === 0 ? 'stop_at_anchor' : 'stop_short'),
    name: `approach ${fromM}->${stopAtM} m`,
    start: polar(fromM, bearingDeg),
    legs: [
      { kind: 'walk', to: polar(stopAtM, bearingDeg), speedMps },
      { kind: 'stand', durationS: dwellS },
    ],
  };
}

// ---------------------------------------------------------------------------------------

export interface PassOptions {
  /** Closest approach to the anchor, metres. Default 0 — the protocol's `through_centre`. */
  missM?: number;
  /** Direction of travel. Default 90, walking east. */
  headingDeg?: number;
  /** Total length walked, centred on the closest approach. Default 80 m. */
  lengthM?: number;
  speedMps?: number;
  /** Default `through_centre` at miss 0, else `offset`. The protocol's `grazing` is miss = R. */
  variant?: string;
}

/**
 * **Tangential pass — the passer-by.** Constant pace in a straight line, never stopping.
 *
 * This is the pattern that separates doc 06's earcon from doc 02's attachment: the earcon
 * has no dwell and no speed gate *because* it is for this person, and attachment has both
 * *because* it must exclude them. So a pass that comes near enough must chime and must not
 * attach. If both fire, or neither does, one of the two gates is wrong — FG-17 §Why the
 * tangential pass matters.
 *
 * The default walks straight over the anchor, which is the hard version: containment
 * reaches its maximum and only the speed gate stands between the walker and a
 * conversation they did not ask for.
 */
export function tangentialPass(o: PassOptions = {}): Path {
  const { missM = 0, headingDeg = 90, lengthM = 80, speedMps = WALK_MPS } = o;
  finite('missM', missM, 0);
  finite('lengthM', lengthM, 0, true);
  finite('speedMps', speedMps, 0, true);
  const closest = polar(missM, headingDeg - 90);
  const half = polar(lengthM / 2, headingDeg);
  return {
    pattern: 'tangential_pass',
    variant: o.variant ?? (missM === 0 ? 'through_centre' : 'offset'),
    name: `tangential pass miss=${missM} m`,
    start: { x: closest.x - half.x, y: closest.y - half.y },
    legs: [{ kind: 'walk', to: { x: closest.x + half.x, y: closest.y + half.y }, speedMps }],
  };
}

// ---------------------------------------------------------------------------------------

export interface LoiterOptions {
  /** The agent's radius, metres. Needed to find the edge. */
  radiusM: number;
  /** The σ the edge is computed at, metres. Use the run's σ. */
  sigmaM: number;
  /** Which containment to stand on. Default `P_ATTACH` — the flicker case. */
  p?: number;
  bearingDeg?: number;
  /** Default 1200 s, the twenty minutes FG-16's tracks used. */
  durationS?: number;
  /**
   * Shuffle radius, metres. Default 0: stand exactly on the edge. Above 0, the loiterer
   * drifts between points within this distance of the edge and pauses at each, which
   * produces real steps — and real steps are what G1's stationary freeze cannot freeze.
   */
  wanderM?: number;
  /** Pause at each shuffle point. Default 10 s. */
  pauseS?: number;
  /** Default `attach_edge` at `P_ATTACH`, `earcon_edge` at `P_NOTIFY`, else `custom`. */
  variant?: string;
}

/**
 * **Boundary loiter — the adversarial one.** A user standing exactly where
 * `containment(d, R, σ) = 0.90`, so every fix is a coin toss on the attach gate. Falsification
 * test 5 is this pattern for five minutes on real hardware; "any flip means hysteresis or
 * the stationary freeze failed".
 *
 * The edge is computed by `attach-core`'s `reachOf`, not restated here, so if `P_ATTACH`
 * or the containment integral ever move, the loiterer moves with them.
 *
 * With `wanderM > 0` it is worse: small shuffles generate steps, so a G1 that freezes on
 * "no steps" stops protecting, and only the state machine's own hysteresis remains.
 */
export function boundaryLoiter(o: LoiterOptions): Path {
  const { radiusM, sigmaM, p = P_ATTACH, bearingDeg = 0, durationS = 1200, wanderM = 0, pauseS = 10 } = o;
  finite('radiusM', radiusM, 0, true);
  finite('sigmaM', sigmaM, 0);
  finite('durationS', durationS, 0);
  finite('wanderM', wanderM, 0);
  finite('pauseS', pauseS, 0, true);
  const edgeM = reachOf(p, radiusM, sigmaM);
  const at = polar(edgeM, bearingDeg);
  const name = `boundary loiter p=${p} at ${edgeM.toFixed(2)} m`;
  const pattern: PatternId = 'boundary_loiter';
  const variant = o.variant ?? (p === P_ATTACH ? 'attach_edge' : p === P_NOTIFY ? 'earcon_edge' : 'custom');
  if (wanderM === 0) return { pattern, variant, name, start: at, legs: [{ kind: 'stand', durationS }] };

  // Deterministic shuffle: golden-angle points at alternating radii about the edge point.
  // No randomness here on purpose — the path is the truth, and the truth should not
  // depend on the noise seed. Slow, short moves: 0.5 m/s, a pace that still counts steps.
  const legs: Leg[] = [];
  let t = 0;
  let prev: Local = at;
  for (let k = 0; t < durationS; k++) {
    const r = wanderM * (k % 2 === 0 ? 1 : 0.4);
    const off = polar(r, k * 137.50776405);
    const to = { x: at.x + off.x, y: at.y + off.y };
    const walkS = Math.hypot(to.x - prev.x, to.y - prev.y) / 0.5;
    if (t + walkS > durationS) {
      // no time for another shuffle: stand out the remainder, so the run is as long as asked
      legs.push({ kind: 'stand', durationS: durationS - t });
      break;
    }
    legs.push({ kind: 'walk', to, speedMps: 0.5 });
    const stay = Math.min(pauseS, Math.max(0, durationS - t - walkS));
    legs.push({ kind: 'stand', durationS: stay });
    t += walkS + stay;
    prev = to;
  }
  return { pattern, variant, name: `${name}, wander ${wanderM} m`, start: at, legs };
}

// ---------------------------------------------------------------------------------------

export interface AwayAndReturnOptions {
  /** Where the user stands before and after, metres. Default 0, the protocol's `full`. */
  nearM?: number;
  /** How far out they walk, metres. Default 40 — past the 15.22 m detach edge. */
  farM?: number;
  bearingDeg?: number;
  speedMps?: number;
  /** Standing time at `nearM`, before leaving and again after returning. Default 30 s. */
  dwellS?: number;
  /** Standing time at `farM`. Default 15 s. */
  pauseS?: number;
  /** Default `full`. */
  variant?: string;
}

/**
 * **Walk away and return.** Attached, leave for real, come back. Exercises every edge of
 * the machine in order — G4 out, G5 break, G6 cooldown, and a second G3 on return — and is
 * the case that shows the cooldown is long enough to stop a greeting loop but short enough
 * that someone who genuinely comes back is greeted again.
 */
export function walkAwayAndReturn(o: AwayAndReturnOptions = {}): Path {
  const { nearM = 0, farM = 40, bearingDeg = 0, speedMps = WALK_MPS, dwellS = 30, pauseS = 15 } = o;
  finite('nearM', nearM, 0);
  finite('farM', farM, 0);
  finite('speedMps', speedMps, 0, true);
  finite('dwellS', dwellS, 0);
  finite('pauseS', pauseS, 0);
  if (farM <= nearM) throw new RangeError(`farM ${farM} must be beyond nearM ${nearM}`);
  const near = polar(nearM, bearingDeg);
  const far = polar(farM, bearingDeg);
  return {
    pattern: 'walk_away_return',
    variant: o.variant ?? 'full',
    name: `away ${nearM}->${farM}->${nearM} m`,
    start: near,
    legs: [
      { kind: 'stand', durationS: dwellS },
      { kind: 'walk', to: far, speedMps },
      { kind: 'stand', durationS: pauseS },
      { kind: 'walk', to: near, speedMps },
      { kind: 'stand', durationS: dwellS },
    ],
  };
}

// ---------------------------------------------------------------------------------------

/**
 * The five constructors keyed by their protocol id, for callers that hold the id as data —
 * a CLI argument, a replay's `session.label`, a harness dropdown.
 */
export const PATTERNS = {
  standing_still: standStill,
  straight_approach: straightApproach,
  tangential_pass: tangentialPass,
  boundary_loiter: boundaryLoiter,
  walk_away_return: walkAwayAndReturn,
} as const satisfies Record<Exclude<PatternId, 'custom'>, unknown>;
