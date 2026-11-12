/**
 * The shapes the reducer moves between. Deliberately plain data — no classes, no methods,
 * nothing that cannot survive a round trip through JSON and a database row.
 */

/** Doc 02 G5. Mirrors `attach_event.from_state` / `to_state`'s CHECK constraint exactly. */
export type State = 'idle' | 'pulling' | 'attached' | 'stretching' | 'cooldown';

/** Doc 02 §Gates. Mirrors `attach_event.gate`'s CHECK constraint. */
export type Gate = 'G0' | 'G1' | 'G2' | 'G3' | 'G4' | 'G5' | 'G6';

/** Doc 02 §Three modes. Re-declared rather than imported so the row shape is in one file. */
export type Mode = 'auto' | 'picker' | 'unavailable';

/** `attach_event.thermal_state`. Phase 1 has no thermal source, so it is nullable. */
export type ThermalState = 'nominal' | 'fair' | 'serious' | 'critical';

/**
 * One row of `agent_bubble`, in camelCase.
 *
 * **Passed in, never imported.** `attach-core/src/constants.ts` says it plainly: the
 * constants exist so the column defaults have one definition, not so they can be
 * hard-coded a second time. A reducer that imported them would read the default for every
 * agent and silently ignore the table — which is the exact failure `agent_bubble` was
 * created to prevent, and the one FG-16 §Done-when names.
 *
 * `z_attach` is absent because FG-16 removed the gates that used it; see db/README.md
 * §Deviations 4. Twelve fields, and `constants-match-db.test.ts` is what keeps that true.
 */
export interface Tunables {
  floorRatio: number;
  exitRatio: number;
  dwellMs: number;
  exitMs: number;
  cooldownMs: number;
  vAttachMps: number;
  stepsBreak: number;
  sigmaFallbackDiv: number;
  sigmaMaxM: number;
  tickHzActive: number;
  tickHzIdle: number;
  notifyThreshold: number;
}

/**
 * One evaluated position, relative to one agent.
 *
 * **`d` and `sigma` arrive already filtered.** Doc 02's G0 (fix plausibility) and G1 (the
 * stationary freeze) operate on the raw fix stream — they need a rolling window of
 * previous fixes, which is state of a different shape and lifetime from this machine's.
 * They belong to the fix pipeline, upstream. The reducer is told where the user is and how
 * well that is known; deciding those is not its job.
 *
 * This matters more than it sounds. G1 is doc 02's highest-value gate: without it a
 * stationary user's drift walks `d` across a threshold and back. The reducer is designed
 * to survive that anyway (see `reducer.ts` §The stretch band), but it is not the defence.
 */
export interface Tick {
  /** Milliseconds, monotonic. Only differences are used, so any epoch works. */
  t: number;
  /** Distance from the position estimate to the agent centre, metres. */
  d: number;
  /** Position uncertainty, one standard deviation, metres. */
  sigma: number;
  /** Metres per second, or `null` when the platform does not supply it. */
  speed: number | null;
  /** Steps counted since the previous tick. `fix.steps_since_prev`. */
  stepsSincePrev: number;
  /** Phase 3; `null` until there is a source for it. */
  thermal?: ThermalState | null;
}

/** The agent being evaluated. Just the radius — everything else is the tick's job. */
export interface Agent {
  id: string;
  radiusM: number;
}

/**
 * Everything the machine remembers between ticks, for one (session, agent) pair.
 *
 * Four fields, and three of them are timers. That is the whole trick: the decisions are
 * stateless functions of the current tick, and the state exists only to answer "how long
 * has this been true", which doc 02 insists is measured across *every* tick in the window
 * rather than sampled at the end.
 */
export interface AttachState {
  state: State;
  /** `t` at which the machine entered `state`. */
  since: number;
  /**
   * `t` at which the pending predicate most recently became true, or `null` if it is not
   * currently true. Any tick where it fails sets this back to `null`, which is what makes
   * the dwell a continuous run rather than a count.
   */
  heldSince: number | null;
  /** Steps accumulated since `heldSince`. Reset with it. Doc 02 G5's step requirement. */
  stepsHeld: number;
}

/**
 * One `attach_event` row, less the columns the database fills in.
 *
 * `id` is a bigserial, `at` defaults to `now()`, and `session_id` belongs to the caller —
 * the reducer does not know which session it is running in and should not. Everything
 * else is here, because doc 02's own comment on the table is that `sigma` in particular is
 * *not reconstructible later*: it comes from a rolling window of fixes that no longer
 * exists by the time anyone reads the row.
 */
export interface AttachEvent {
  agentId: string;
  fromState: State;
  toState: State;
  gate: Gate;
  dM: number;
  rM: number;
  sigmaM: number;
  pContainment: number;
  speedMps: number | null;
  mode: Mode;
  tunables: Tunables;
  thermalState: ThermalState | null;
}

/** What one tick produces: the next state, and the rows to append. */
export interface StepResult {
  state: AttachState;
  events: AttachEvent[];
}
