/**
 * The shapes `selectEarcon` moves between. Plain data, JSON-round-trippable, no methods —
 * the same rule `@flowgen/attach-state` follows, for the same reason: phase 2 restores
 * this from a database row, and a `Map` or a `Set` does not survive `JSON.stringify`.
 *
 * That is the one shape change from doc 06's reference implementation, which declares
 * `lastChimeAt` and `ignoredCount` as `Map`s and `greeted` as a `Set`. The semantics are
 * identical; only the containers differ.
 */

/**
 * Why a candidate was not chimed. Mirrors `earcon_event.suppressed_by`'s CHECK constraint
 * exactly — `schema-match.test.ts` reads the migration as text and fails on any drift.
 *
 * `cooldown` carries two meanings, both of them doc 06's. It is the global 20 s cooldown
 * from the ladder, *and* the label on the losers when overlapping bubbles collapse to one
 * chime: the winner's chime starts that same cooldown at `now`, and doc 06 §Suppression
 * policy names "a chord of chimes when bubbles overlap" as the thing the global cooldown
 * defends against. The schema has no seventh value, and this needs none.
 */
export type SuppressedBy = 'cooldown' | 'rearm' | 'greeted' | 'ignored' | 'budget' | 'quiet_mode';

/** `earcon_event.outcome`'s CHECK constraint. Filled in later by the caller, never here. */
export type Outcome = 'attached' | 'approached' | 'ignored' | 'exited';

/**
 * One agent whose containment was evaluated this tick.
 *
 * `p` is `containment(d, R, σ)` from `@flowgen/attach-core` — **the same function the
 * attach test reads**, not a copy. Doc 06 G1: the earcon is the complement of the attach
 * test, at a lower threshold and with both behavioural gates removed. There is no speed
 * and no dwell field here on purpose; the walker this exists for is still walking.
 */
export interface Candidate {
  agentId: string;
  /** Containment probability, `[0, 1]`. */
  p: number;
  /** Position uncertainty, metres. Stored on the row because it is not reconstructible. */
  sigma: number;
  /**
   * This agent's `agent_bubble.notify_threshold`. Defaults to `P_NOTIFY` (0.35).
   *
   * Per-agent because the migration made it per-agent — sweeping it is FG-33's whole job —
   * and a selector that read only the constant would silently ignore the column, which is
   * the failure `attach-state`'s `Tunables` was written to prevent.
   */
  notifyThreshold?: number;
}

/**
 * The ladder's limits. Defaults are attach-core's constants; a simulator sweep passes its
 * own. Session policy, not per-agent — see `constants-match-db.test.ts` §NOT_STORED for
 * why none of these is an `agent_bubble` column.
 */
export interface EarconPolicy {
  /** Global, across agents. Doc 06 defines it as doc 02's `T_COOL`. */
  cooldownMs: number;
  /** Per agent, since that agent's last chime. */
  rearmMs: number;
  /** Chimes per session. */
  sessionBudget: number;
  /** Unanswered chimes after which an agent is silent for the session. */
  ignoreLimit: number;
}

/** Everything the ladder remembers, for one session. */
export interface EarconState {
  /** `now` of the most recent chime from any agent, or `null` before the first. */
  lastAnyChimeAt: number | null;
  /** agentId -> `now` of that agent's most recent chime. */
  lastChimeAt: Readonly<Record<string, number>>;
  /** Agents attached at least once this session. Permanent for the session. */
  greeted: readonly string[];
  /** agentId -> chimes that ended `ignored`. */
  ignoredCount: Readonly<Record<string, number>>;
  chimesThisSession: number;
  /** The in-app toggle. iOS exposes no ringer-switch API — doc 06 §The silent switch. */
  quietMode: boolean;
}

/**
 * One `earcon_event` row, less what the database or the caller fills in.
 *
 * `id` is a bigserial and `session_id` is the caller's. `firedAt` is **here** rather than
 * left to the column's `default now()`, unlike `attach_event.at`: the simulator runs a
 * thousand walks a minute (doc 06 §Phase mapping), so the wall clock at insert time is not
 * the time anything happened. It is `now` as passed in, on the caller's clock.
 *
 * `suppressedBy === null` is the chime. Exactly one row per call can have it.
 */
export interface EarconEvent {
  agentId: string;
  firedAt: number;
  pContainment: number;
  sigmaM: number;
  suppressedBy: SuppressedBy | null;
  /** Always `null` at selection; resolved later, see {@link recordOutcome}. */
  outcome: Outcome | null;
}

/**
 * One agent or one reason — never a list (FG-18 §Done-when).
 *
 * `none` is the third case the ticket does not name: no candidate cleared its threshold,
 * so nothing was considered and nothing was suppressed. Returning `quiet_mode` there, as
 * doc 06's reference code would, reports a reason with no row behind it.
 */
export type Decision =
  | { kind: 'chime'; agentId: string; p: number; sigma: number }
  | { kind: 'suppressed'; suppressedBy: SuppressedBy }
  | { kind: 'none' };

export interface SelectResult {
  decision: Decision;
  /** The next state. The same object as the input whenever nothing chimed. */
  state: EarconState;
  /**
   * One row per candidate that cleared its threshold, in rank order — containment
   * descending, `agentId` ascending on a tie — so the rows do not depend on the order the
   * caller happened to list agents in. M2's exit criterion is that a replay gives
   * identical events.
   */
  events: EarconEvent[];
}
