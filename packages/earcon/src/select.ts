import {
  IGNORE_LIMIT,
  P_NOTIFY,
  REARM_MS,
  SESSION_BUDGET,
  T_COOL,
} from '@flowgen/attach-core';
import type {
  Candidate,
  EarconEvent,
  EarconPolicy,
  EarconState,
  Outcome,
  SelectResult,
  SuppressedBy,
} from './types.ts';

/**
 * Doc 06 `selectEarcon`, as a pure function.
 *
 * ## Motive
 *
 * A venue has dozens of agents and a visit lasts an hour. Doc 06 G5: the thing that kills
 * the earcon is not latency but habituation — a chime that repeats without consequence
 * gets filtered out, and then the dark-screen product has no way to say anything at all.
 * This is the policy that keeps the chime rare enough to still mean something, separated
 * from the sound so it can be tested against synthetic walks instead of debugged through
 * an earpiece (FG-18 §Why).
 *
 * ## The ladder
 *
 * Checked in this order; a candidate that fails several rules is logged with the first:
 *
 * | # | rule | scope | parameter |
 * | --- | --- | --- | --- |
 * | 1 | `quiet_mode` | session | the in-app toggle |
 * | 2 | `budget` | session | {@link SESSION_BUDGET} chimes |
 * | 3 | `cooldown` | session | {@link T_COOL}, global across agents |
 * | 4 | `greeted` | agent | attached at least once this session |
 * | 5 | `ignored` | agent | {@link IGNORE_LIMIT} unanswered chimes |
 * | 6 | `rearm` | agent | {@link REARM_MS} since this agent last chimed |
 * | 7 | `cooldown` | agent | outranked: another bubble won this tick |
 *
 * Rules 1–3 are doc 06's code and FG-18's done-when, verbatim. Rules 4–6 follow the
 * order of doc 06's reference `.filter` chain, which neither the ticket nor the prose
 * fixes; it also happens to run most-permanent first, so the logged reason is the one
 * that will still be true next time. Rule 7 is the concurrency rule — see `types.ts` on
 * {@link SuppressedBy} for why it is labelled `cooldown`.
 *
 * ## What a candidate is
 *
 * Whatever the caller passes. Below its `notifyThreshold` a candidate is not an earcon
 * candidate at all and produces no row — the schema's own comment on `p_containment` is
 * "the value that cleared the threshold", and there is no `suppressed_by` value for
 * "did not clear it". At or above, it always produces exactly one row.
 *
 * The intended caller passes the agents whose `@flowgen/attach-state` machine just made
 * the G2 `idle -> pulling` transition: one row per *entry*, which is what "one chime,
 * ever, regardless of how many bubbles overlap" needs. Passing every in-band agent every
 * tick also works, but writes a row per agent per second and lets an outranked bubble
 * chime 20 s later — a second chime for one overlap.
 *
 * ## Not here
 *
 * **Withdrawing the notification on exit.** Doc 06 §The chime is a promise requires it;
 * FG-26's done-when owns it (`removeDeliveredNotifications`), and it is a statement about
 * a notification that phase 1 does not post. See the README.
 */
export function selectEarcon(
  candidates: readonly Candidate[],
  now: number,
  state: EarconState,
  policy: EarconPolicy = DEFAULT_POLICY,
): SelectResult {
  if (!Number.isFinite(now)) throw new RangeError(`selectEarcon: now must be finite, got ${now}`);
  validate(candidates);

  const ranked = candidates
    .filter((c) => c.p >= (c.notifyThreshold ?? P_NOTIFY))
    .sort((a, b) => b.p - a.p || (a.agentId < b.agentId ? -1 : a.agentId > b.agentId ? 1 : 0));

  if (ranked.length === 0) return { decision: { kind: 'none' }, state, events: [] };

  const row = (c: Candidate, suppressedBy: SuppressedBy | null): EarconEvent => ({
    agentId: c.agentId,
    firedAt: now,
    pContainment: c.p,
    sigmaM: c.sigma,
    suppressedBy,
    outcome: null,
  });

  // rules 1-3: the whole call is suppressed, and every candidate carries the same reason
  const global = sessionReason(now, state, policy);
  if (global !== null) {
    return {
      decision: { kind: 'suppressed', suppressedBy: global },
      state,
      events: ranked.map((c) => row(c, global)),
    };
  }

  // rules 4-7: highest-ranked eligible candidate wins; eligible losers are outranked
  let w: Candidate | null = null;
  const events: EarconEvent[] = [];
  for (const c of ranked) {
    const reason = agentReason(c.agentId, now, state, policy);
    if (reason !== null) events.push(row(c, reason));
    else if (w !== null) events.push(row(c, 'cooldown'));
    else {
      w = c;
      events.push(row(c, null));
    }
  }

  if (w === null) {
    // doc 06 calls this `nearestReason` and does not define it. Here it is the reason
    // the highest-containment candidate — the nearest one — was refused.
    const nearest = events[0]!.suppressedBy!;
    return { decision: { kind: 'suppressed', suppressedBy: nearest }, state, events };
  }

  return {
    decision: { kind: 'chime', agentId: w.agentId, p: w.p, sigma: w.sigma },
    state: {
      ...state,
      lastAnyChimeAt: now,
      lastChimeAt: { ...state.lastChimeAt, [w.agentId]: now },
      chimesThisSession: state.chimesThisSession + 1,
    },
    events,
  };
}

/** Doc 06's numbers, from attach-core. Nothing is redeclared here — doc 08 Invariant C. */
export const DEFAULT_POLICY: Readonly<EarconPolicy> = Object.freeze({
  cooldownMs: T_COOL,
  rearmMs: REARM_MS,
  sessionBudget: SESSION_BUDGET,
  ignoreLimit: IGNORE_LIMIT,
});

/** The ladder, in the order it is checked. Rule 7 reuses `cooldown` and is not listed. */
export const LADDER: readonly SuppressedBy[] = Object.freeze([
  'quiet_mode', 'budget', 'cooldown', 'greeted', 'ignored', 'rearm',
] as const);

/** A session with nothing chimed, nothing greeted and nothing ignored. */
export function initialEarconState(quietMode = false): EarconState {
  return {
    lastAnyChimeAt: null,
    lastChimeAt: {},
    greeted: [],
    ignoredCount: {},
    chimesThisSession: 0,
    quietMode,
  };
}

/**
 * Feed an outcome back into the ladder's memory. Pure; returns the next state.
 *
 * - `attached` → greeted, permanently for the session. Call it for **every** attach, not
 *   only chimed ones: doc 06 defines greeted as "attached at least once this session",
 *   and an agent the user found on screen without a chime is still one they have met.
 * - `ignored` → one more toward {@link IGNORE_LIMIT}.
 * - `approached`, `exited` → no change. Doc 06 defines ignored as "chimed, never
 *   approached", which an `exited` arguably is; whoever classifies the outcome decides,
 *   and this function does not second-guess it. Flagged in the README.
 *
 * Writing `outcome` back onto the `earcon_event` row is the caller's, as every write is.
 */
export function recordOutcome(state: EarconState, agentId: string, outcome: Outcome): EarconState {
  switch (outcome) {
    case 'attached':
      return state.greeted.includes(agentId)
        ? state
        : { ...state, greeted: [...state.greeted, agentId] };
    case 'ignored':
      return {
        ...state,
        ignoredCount: { ...state.ignoredCount, [agentId]: lookup(state.ignoredCount, agentId, 0) + 1 },
      };
    case 'approached':
    case 'exited':
      return state;
  }
}

function sessionReason(now: number, s: EarconState, policy: EarconPolicy): SuppressedBy | null {
  if (s.quietMode) return 'quiet_mode';
  if (s.chimesThisSession >= policy.sessionBudget) return 'budget';
  if (s.lastAnyChimeAt !== null && now - s.lastAnyChimeAt < policy.cooldownMs) return 'cooldown';
  return null;
}

function agentReason(
  agentId: string, now: number, s: EarconState, policy: EarconPolicy,
): SuppressedBy | null {
  if (s.greeted.includes(agentId)) return 'greeted';
  if (lookup(s.ignoredCount, agentId, 0) >= policy.ignoreLimit) return 'ignored';
  const last = lookup<number | null>(s.lastChimeAt, agentId, null);
  if (last !== null && now - last < policy.rearmMs) return 'rearm';
  return null;
}

/** Own-property lookup, so an agent id can never resolve to something on the prototype. */
function lookup<T>(rec: Readonly<Record<string, number>>, key: string, fallback: T): number | T {
  return Object.hasOwn(rec, key) ? rec[key]! : fallback;
}

function validate(candidates: readonly Candidate[]): void {
  const seen = new Set<string>();
  for (const c of candidates) {
    if (seen.has(c.agentId)) {
      // two rows for one agent at one instant, with possibly different p, is unorderable
      throw new RangeError(`selectEarcon: agent ${c.agentId} is a candidate twice`);
    }
    seen.add(c.agentId);
    if (!(c.p >= 0 && c.p <= 1)) throw new RangeError(`selectEarcon: p out of [0, 1]: ${c.p}`);
    if (!(c.sigma >= 0) || !Number.isFinite(c.sigma)) {
      throw new RangeError(`selectEarcon: sigma must be finite and >= 0, got ${c.sigma}`);
    }
    const t = c.notifyThreshold;
    if (t !== undefined && !(t >= 0 && t <= 1)) {
      // the same range agent_bubble.notify_threshold's CHECK enforces
      throw new RangeError(`selectEarcon: notifyThreshold out of [0, 1]: ${t}`);
    }
  }
}
