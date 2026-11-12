import { containment, mode, P_ATTACH, P_DETACH } from '@flowgen/attach-core';
import type {
  Agent,
  AttachEvent,
  AttachState,
  Gate,
  State,
  StepResult,
  Tick,
  Tunables,
} from './types.ts';

/**
 * Doc 02 G5, as a pure function. `step(state, tick, agent, tunables) -> {state, events}`.
 *
 * ## Motive
 *
 * `attach-core` answers *is the user inside this agent, and how sure are we*. That answer
 * changes every tick and is noisy, and a product cannot speak and fall silent at the rate
 * a probability wobbles. This package is the thing between them: it turns a stream of
 * confidences into a small number of **decisions**, and it is the only place in phase 1
 * where hysteresis, dwell and cooldown live.
 *
 * ## Why a reducer, and why pure
 *
 * No clock, no database, no I/O. Time arrives as `tick.t` and tunables arrive as an
 * argument, which is what makes a ten-minute walk a loop over an array in a test that
 * runs in milliseconds — and what lets M1's simulator, M2's web harness and M6's phone
 * share one implementation rather than three that agree until they do not.
 *
 * The persistence is deliberately *outside*: `events` comes back as plain objects shaped
 * like `attach_event` rows and the caller writes them. `attach-core` must not import a
 * database driver, and neither must this, for the same reason — phase 2 has to be able to
 * answer the SQLite question without a rewrite.
 *
 * ## What is deliberately not here
 *
 * - **G0 and G1.** Fix plausibility and the stationary freeze need a rolling window of raw
 *   fixes; see `types.ts` on {@link Tick}. `d` and `sigma` arrive already filtered.
 * - **Candidate arbitration.** This machine runs per agent. Doc 02 §Resolving multiple
 *   candidates sits above it and decides which `attached` agent wins when two fire.
 * - **The earcon itself.** `idle -> pulling` is the signal doc 06 needs; what sound plays,
 *   and whether it plays at all this hour, is M4's problem.
 *
 * ## Summary of the transitions
 *
 * | from | to | gate | condition |
 * | --- | --- | --- | --- |
 * | `idle` | `pulling` | G2 | `containment(d, R, σ) ≥ notifyThreshold` |
 * | `pulling` | `idle` | G2 | it falls back below |
 * | `pulling` | `attached` | G3 | `≥ P_ATTACH`, mode `auto`, speed `< vAttachMps`, held `dwellMs` |
 * | `attached` | `stretching` | G4 | `d > R` |
 * | `stretching` | `attached` | G4 | `containment(d, R, σ) ≥ P_ATTACH` — *not* `d ≤ R` |
 * | `stretching` | `cooldown` | G5 | `containment(d, exitRatio·R, σ) ≤ P_DETACH`, held `exitMs`, `stepsBreak` steps |
 * | `cooldown` | `idle` | G6 | `cooldownMs` elapsed |
 *
 * At most one transition per tick, so `events` has length 0 or 1. That is a property worth
 * keeping: a tick that produces two rows is a tick where two things happened to one user
 * at one instant, and no reader of `attach_event` would be able to order them.
 */

/** The thresholds that are policy rather than per-agent knobs, named where they are used. */
const POLICY = { attach: P_ATTACH, detach: P_DETACH } as const;

/**
 * The state a (session, agent) pair starts in.
 *
 * `t` is needed because `since` is a timestamp, not a duration — a machine born with
 * `since = 0` against a `Date.now()` clock is instantly 56 years old, and `cooldown` would
 * expire on its first tick. Phase 1 never starts in `cooldown`, but phase 2 restores these
 * from the database, where that is exactly what it would mean.
 */
export function initial(t: number): AttachState {
  if (!Number.isFinite(t)) throw new RangeError(`initial: t must be finite, got ${t}`);
  return { state: 'idle', since: t, heldSince: null, stepsHeld: 0 };
}

/**
 * Advance one agent's state machine by one tick.
 *
 * @param prev     The state this (session, agent) pair was last left in.
 * @param tick     One evaluated position. `t` must not go backwards.
 * @param agent    The agent being evaluated — its radius, and its id for the event rows.
 * @param tunables That agent's `agent_bubble` row. **Passed, not imported**; see
 *                 {@link Tunables}.
 */
export function step(
  prev: AttachState,
  tick: Tick,
  agent: Agent,
  tunables: Tunables,
): StepResult {
  assertTick(prev, tick);

  const R = agent.radiusM;
  const { d, sigma, t } = tick;

  // Both are needed by every branch, including the ones that do not read position — an
  // `attach_event` row records the conditions at the instant of the transition, and a row
  // with a blank `p_containment` would be a row nobody can re-derive later.
  const p = containment(d, R, sigma);
  const m = mode(R, sigma, tunables.floorRatio, tunables.sigmaMaxM);

  const emit = (toState: State, gate: Gate): AttachEvent => ({
    agentId: agent.id,
    fromState: prev.state,
    toState,
    gate,
    dM: d,
    rM: R,
    sigmaM: sigma,
    // Always containment at `R`, never at the exit ring, so the column means one thing in
    // every row. The G5 value is `containment(d, exitRatio * R, sigma)` and is recoverable
    // from `d_m`, `r_m`, `sigma_m` and the `tunables` snapshot alongside it.
    pContainment: p,
    speedMps: tick.speed,
    mode: m,
    tunables,
    thermalState: tick.thermal ?? null,
  });

  const go = (toState: State, gate: Gate): StepResult => ({
    state: { state: toState, since: t, heldSince: null, stepsHeld: 0 },
    events: [emit(toState, gate)],
  });

  const stay = (heldSince: number | null = null, stepsHeld = 0): StepResult => ({
    state: { state: prev.state, since: prev.since, heldSince, stepsHeld },
    events: [],
  });

  // G6 is evaluated before the quality check because it is the one decision that reads no
  // position at all. Freezing a stopwatch because the GPS got worse would extend a
  // suppression window for a reason unrelated to the thing being suppressed — and
  // re-attachment is impossible while `unavailable` anyway, so the suppression is moot
  // there. Elapsed time is knowable even when nothing else is.
  if (prev.state === 'cooldown') {
    return t - prev.since >= tunables.cooldownMs ? go('idle', 'G6') : stay();
  }

  // G2, the `unavailable` arm. Doc 02's third mode is "say so rather than guess", and the
  // machine's way of saying so is to stop deciding: an attached agent stays attached
  // rather than being cut off by weather (G4's stated failure to prevent), and nothing new
  // attaches on evidence this weak.
  //
  // The pending timer *is* cleared. `dwellMs` and `exitMs` are satisfied by the predicate
  // holding across every tick in the window, and a window with no usable ticks in it has
  // not demonstrated anything. Leaving `heldSince` set would let wall-clock time alone
  // satisfy a dwell — a user could walk into a tunnel mid-approach and attach on the first
  // fix out the far side, which is the single-lucky-fix failure the dwell exists to stop.
  if (m === 'unavailable') return stay();

  switch (prev.state) {
    case 'idle':
      // Deliberately not gated on `m === 'auto'`. The earcon is a statement that an agent
      // is here, and that is true in picker mode too; doc 06 wants the chime, and doc 02
      // wants the picker, and neither is helped by pretending the agent is absent.
      return p >= tunables.notifyThreshold ? go('pulling', 'G2') : stay();

    case 'pulling': {
      if (p < tunables.notifyThreshold) return go('idle', 'G2');

      // G3. Three conditions, and the dwell below makes it four.
      //
      // `speed === null` fails. The speed gate is what stops attachment to agents the user
      // merely walked through, and a gate that cannot be evaluated has not been passed —
      // the conservative direction is to not attach. It is also the rarer case than it
      // looks: speed is usually absent on network-derived fixes, which carry the large
      // sigma that puts `mode` in `picker` regardless. How often `speed` is null *while*
      // mode is `auto` is a real measurement and FG-17 should report it, because if the
      // answer is "often" this line silently disables auto-attach on that platform.
      const attachable =
        m === 'auto' &&
        p >= POLICY.attach &&
        tick.speed !== null &&
        tick.speed < tunables.vAttachMps;

      if (!attachable) return stay();
      const heldSince = prev.heldSince ?? t;
      return t - heldSince >= tunables.dwellMs ? go('attached', 'G3') : stay(heldSince);
    }

    case 'attached':
      // Plain `d > R`, with no confidence anywhere in it. Leaving `attached` is cheap —
      // `stretching` thins the audio but does not end the conversation — so the cost of
      // being wrong here is low and the test can afford to be twitchy. The expensive
      // decision is the one below.
      return d > R ? go('stretching', 'G4') : stay();

    case 'stretching': {
      // The band is asymmetric on purpose: out at `d > R`, back at `containment >= 0.90`,
      // which is strictly *inside* `R`. A user loitering on the radius with noisy GPS
      // crosses the plain `d = R` line repeatedly; making the return trip harder than the
      // outbound one means that costs at most one flip rather than one per wobble.
      //
      // It is hysteresis bought without inventing a thirteenth tunable, and it degenerates
      // correctly: as sigma goes to zero the attach edge converges on `d = R` and the band
      // closes, because with perfect knowledge there is no noise left to resist.
      if (p >= POLICY.attach) return go('attached', 'G4');

      // G5. Confidence, dwell and steps — the step floor being the part drift cannot fake.
      if (containment(d, tunables.exitRatio * R, sigma) > POLICY.detach) return stay();

      const heldSince = prev.heldSince ?? t;
      // The steps from the interval that straddles `heldSince` are counted. They are the
      // steps that carried the user out past the ring, so excluding them would ask the
      // user to walk the distance and then walk it again.
      const stepsHeld = (prev.heldSince === null ? 0 : prev.stepsHeld) + tick.stepsSincePrev;

      return t - heldSince >= tunables.exitMs && stepsHeld >= tunables.stepsBreak
        ? go('cooldown', 'G5')
        : stay(heldSince, stepsHeld);
    }
  }
}

/**
 * Reject a tick the machine cannot reason about, rather than computing a plausible answer
 * from it. `attach-core` takes the same line: a bad argument means something upstream is
 * corrupt, and phase 1 exists to find those while they are still cheap.
 *
 * Time going backwards is the one worth spelling out. Every gate here is a subtraction
 * against `since` or `heldSince`, so a clock that steps back does not fail — it silently
 * returns negative durations, nothing fires, and the machine looks merely sleepy. On a
 * phone this is a real event: a network time sync can move the wall clock mid-session,
 * which is why {@link Tick} asks for a monotonic source.
 */
function assertTick(prev: AttachState, tick: Tick): void {
  if (!Number.isFinite(tick.t)) throw new RangeError(`step: t must be finite, got ${tick.t}`);
  if (tick.t < prev.since) {
    throw new RangeError(
      `step: t went backwards — tick at ${tick.t}, state entered at ${prev.since}. ` +
        'Tick.t must come from a monotonic source.',
    );
  }
  if (!Number.isFinite(tick.stepsSincePrev) || tick.stepsSincePrev < 0) {
    throw new RangeError(`step: stepsSincePrev must be finite and >= 0, got ${tick.stepsSincePrev}`);
  }
  if (tick.speed !== null && (!Number.isFinite(tick.speed) || tick.speed < 0)) {
    throw new RangeError(`step: speed must be null or finite and >= 0, got ${tick.speed}`);
  }
  // d, R and sigma are left to containment()'s own assertions, which already cover them
  // and already carry the right error messages.
}
