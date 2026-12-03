/**
 * The shapes the runner moves between. Plain data, JSON-round-trippable, no methods — the
 * rule every package under it already follows, because a frame is something FG-19 draws,
 * a phone persists, and a test compares with `deepEqual`.
 */
import type { LatLon, Mode } from '@flowgen/attach-core';
import type { AttachEvent, AttachState, State, Tunables } from '@flowgen/attach-state';
import type {
  Decision,
  EarconEvent,
  EarconPolicy,
  EarconState,
  Outcome,
} from '@flowgen/earcon';
import type {
  AgentTick,
  Estimate,
  PipelineConfig,
  PipelineState,
  RawFix,
  Rejection,
} from '@flowgen/fix-pipeline';
import type { FixSource } from '@flowgen/synth-fixes';

export type { FixSource };

/**
 * One raw fix, as the runner takes it: fix-pipeline's {@link RawFix} plus `fix.source`.
 *
 * `source` is carried to every {@link Frame} and **read by nothing**. That is the whole of
 * FG-20's "identical code path": a live fix, a synthetic fix and a replayed fix differ in
 * this one field and nowhere else, and `test/source.test.ts` runs one walk under all three
 * values and asserts the frames are equal once `source` is masked.
 */
export interface SimFix extends RawFix {
  source: FixSource;
}

/**
 * One agent: where it is, how big, and its `agent_bubble` row.
 *
 * The anchor is here, not in `attach-state`'s `Agent`, because the runner is where an
 * agent first needs to be a *place* — `tickFor` measures the estimate's distance from it.
 */
export interface SimAgent extends LatLon {
  id: string;
  radiusM: number;
  /** That agent's `agent_bubble` row. Passed to `step` as-is; see `attach-state` §Tunables. */
  tunables: Tunables;
}

/**
 * Everything a run is a function of, apart from the fixes. Build one with `setup()`, or
 * from a walk file with `setupFromWalk()`, and vary it with `withOverrides()`.
 */
export interface SimSetup {
  agents: readonly SimAgent[];
  /** G0/G1. Per **user** — one config for the whole run, never per agent. */
  pipeline: PipelineConfig;
  /** Doc 06's ladder. Per **session**. */
  earcon: EarconPolicy;
  /**
   * How a chimed agent that falls back to `idle` without attaching is recorded. Doc 06
   * defines `ignored` as "chimed, never approached"; `@flowgen/earcon`'s README defines
   * the same event as `exited`, and leaves open whether it counts toward ignore-decay.
   *
   * `false` (default): recorded `exited`, which `recordOutcome` does not count — so
   * `IGNORE_LIMIT` is never reached in a run. `true`: recorded `ignored`, and it is.
   * A switch rather than a choice, because FG-33 is the ticket that should pick, by sweep.
   */
  exitedCountsAsIgnored: boolean;
}

/** Partial changes to a {@link SimSetup}. What a sweep varies. */
export interface Overrides {
  /** Applied to every agent's `agent_bubble` row. */
  tunables?: Partial<Tunables>;
  /** Per agent, applied after {@link tunables}. `radiusM` moves the agent's radius too. */
  agents?: Readonly<Record<string, Partial<Tunables> & { radiusM?: number }>>;
  pipeline?: Partial<PipelineConfig>;
  earcon?: Partial<EarconPolicy>;
  exitedCountsAsIgnored?: boolean;
}

/**
 * State the runner starts a session in, when it is not "nothing seen". The field-walk
 * protocol requires the recorder to write this down (FG-31 §Recorder requirements,
 * "Initial pipeline state"): a phone that carries σ across sessions and an export that
 * does not will fail V1 for reasons that are not bugs.
 */
export interface SimInit {
  pipeline?: PipelineState;
  earcon?: EarconState;
}

/** Everything the runner remembers between fixes, for one session. Constant-size. */
export interface SimState {
  pipeline: PipelineState;
  /** agentId -> that agent's G5 machine. */
  agents: Readonly<Record<string, AttachState>>;
  earcon: EarconState;
  /** agentId -> `firedAt` of its chime still awaiting an outcome. */
  pendingChimes: Readonly<Record<string, number>>;
  /** Fixes consumed so far. The next frame's `i`. */
  i: number;
}

/** One agent's view of one fix. */
export interface AgentFrame {
  agentId: string;
  radiusM: number;
  /** What `step` was given, or `null` when G0 discarded the fix and `step` did not run. */
  tick: AgentTick | null;
  /** `containment(d, R, σ)` — the number FG-19 shows live. `null` when there was no tick. */
  p: number | null;
  /** Doc 02 §Three modes at this tick's σ, with this agent's `floorRatio` and `sigmaMaxM`. */
  mode: Mode | null;
  /** The machine's state **after** this fix. */
  state: State;
  /**
   * When the current gate's condition started holding, or `null` — attach-state's own
   * `AttachState.heldSince`, after this fix. In `pulling` it is G3's dwell clock, in
   * `stretching` G5's. Carried so FG-19 can show *how far* into a dwell the user is without
   * re-deriving the reducer's hold logic, which would be a second copy of it.
   */
  heldSince: number | null;
  /** `AttachState.stepsHeld` after this fix: steps counted toward G5's `stepsBreak`. */
  stepsHeld: number;
  /** `attach_event` rows this fix produced for this agent: zero or one. */
  transitions: AttachEvent[];
}

/** An earcon outcome resolved on this fix, for a chime made on an earlier one. */
export interface OutcomeResolution {
  agentId: string;
  /** The chime's `firedAt`: together with `agentId`, the key of its `earcon_event` row. */
  firedAt: number;
  outcome: Outcome;
}

/** The earcon layer's view of one fix. */
export interface EarconFrame {
  /** Agents that entered `pulling` on this fix — the candidates `selectEarcon` was given. */
  candidates: string[];
  /** `none` when there were no candidates. */
  decision: Decision;
  /** One `earcon_event` row per candidate, suppressed or not. `outcome` is `null` here. */
  events: EarconEvent[];
  /** Earlier chimes whose outcome became known on this fix. */
  outcomes: OutcomeResolution[];
}

/**
 * One fix, everything that happened because of it. **The unit FG-19 draws and scrubs.**
 *
 * Exactly one frame per input fix, rejected or not, so `frames[i]` is always `fixes[i]`.
 */
export interface Frame {
  i: number;
  t: number;
  source: FixSource;
  fix: SimFix;
  /** Where the pipeline put the user — lat, lon, σ, σ's source, `still`. `null` when rejected. */
  estimate: Estimate | null;
  /** Why G0 discarded the fix. `null` when it was accepted. */
  rejected: Rejection | null;
  /** One per agent, in `setup.agents` order. */
  agents: AgentFrame[];
  earcon: EarconFrame;
}

/** An `attach_event` row with the two things a replay comparison needs that the row lacks. */
export interface TimedTransition extends AttachEvent {
  /** The tick's `t`. The table's `at` defaults to `now()`, which is not when it happened. */
  t: number;
  /** Index of the fix that produced it. */
  i: number;
}

/** A whole run. */
export interface SimResult {
  frames: Frame[];
  /** Every frame's transitions, flattened, in order. */
  transitions: TimedTransition[];
  /** Every frame's earcon rows, flattened, with `outcome` filled in where it became known. */
  earconEvents: Array<EarconEvent & { i: number }>;
  /** State after the last fix — resume from it with `simStep`. */
  final: SimState;
  /**
   * Things about the setup that are legal but probably not what was meant. Never thrown:
   * a recorded walk with a quirk is still worth replaying.
   */
  warnings: string[];
}
