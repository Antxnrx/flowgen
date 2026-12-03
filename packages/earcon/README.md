# `@flowgen/earcon`

Doc 06's `selectEarcon` and its suppression ladder, as a pure function. **No clock, no
database, no I/O** — one dependency, `@flowgen/attach-core`, which has none of its own.

## Motive

The earcon is how a user with a dark screen and a phone in their pocket learns an agent is
there. Doc 06 G5 names what kills it: not latency but **habituation**. A venue has dozens of
agents and a visit lasts an hour, and a chime that repeats without consequence stops being
heard — at which point the dark-screen product has no voice at all.

This package is the policy that keeps the chime rare enough to mean something. It is
separated from the sound (FG-26, phase 2) so it can be tested against a thousand synthetic
walks a minute instead of debugged through an earpiece (FG-18 §Why).

## API

```ts
selectEarcon(candidates, now, state, policy = DEFAULT_POLICY)
  → { decision, state, events }

decision: { kind: 'chime', agentId, p, sigma }      // exactly one agent
        | { kind: 'suppressed', suppressedBy }      // or exactly one reason
        | { kind: 'none' }                          // nothing cleared the threshold
events:   EarconEvent[]                             // one earcon_event row per candidate considered

recordOutcome(state, agentId, 'attached' | 'approached' | 'ignored' | 'exited') → state
initialEarconState(quietMode = false) → state
```

`Candidate` is `{ agentId, p, sigma, notifyThreshold? }`, where `p` is attach-core's
`containment(d, R, σ)` — the same function the attach test reads — and `notifyThreshold`
is that agent's `agent_bubble.notify_threshold`, defaulting to `P_NOTIFY`. There is no
speed and no dwell field: doc 06 G1 removes both gates, because the passer-by attachment
excludes is exactly who the chime is for.

`state` is plain data and comes back new; the input is never mutated. `events` are rows
for the caller to write, as with `attach-state`: `session_id` and `id` are the caller's.

## The ladder

| # | `suppressed_by` | scope | rule |
| --- | --- | --- | --- |
| 1 | `quiet_mode` | session | the in-app toggle — iOS has no ringer-switch API |
| 2 | `budget` | session | `SESSION_BUDGET` = 5 chimes |
| 3 | `cooldown` | session | `T_COOL` = 20 s since any chime |
| 4 | `greeted` | agent | attached at least once this session |
| 5 | `ignored` | agent | `IGNORE_LIMIT` = 2 chimes ended `ignored` |
| 6 | `rearm` | agent | `REARM_MS` = 45 min since this agent chimed |
| 7 | `cooldown` | agent | outranked: another overlapping bubble won this call |

A candidate failing several rules is logged with the first. Rules 1–3 suppress the whole
call. The survivors are ranked by containment (ties by `agentId`, so a replay is identical
whatever order the caller listed agents in); the first one that passes 4–6 chimes and every
other passer is logged as rule 7.

**Every candidate at or above its threshold gets exactly one row**, suppressed or not.
Below threshold it is not a candidate and gets none — the schema has no `suppressed_by`
value for "did not clear it", and its comment on `p_containment` is "the value that cleared
the threshold".

## Decisions doc 06 left open

| What doc 06 says | What this does | Why |
| --- | --- | --- |
| Per-agent filters in a `.filter` chain: greeted, ignored, re-arm. Prose lists them in another order; FG-18 says only "then per-agent filters" | The code's order | Most-permanent first, so the logged reason is the one that is still true next time |
| Losers of an overlap get "an `earcon_event` row with its reason" — but no reason in the schema says *outranked* | `cooldown` | Doc 06 §Suppression policy: the global cooldown defends against "a chord of chimes when bubbles overlap". The winner's chime starts it at `now`. No schema change |
| `nearestReason(candidates, s, now)` — called, never defined | The highest-ranked candidate's own reason | The nearest bubble is the one the user most plausibly noticed missing |
| With no candidates, the reference code still returns `quiet_mode` / `budget` / `cooldown` | `{ kind: 'none' }`, no rows | A reason with no row behind it is not a suppression of anything |
| `Map` and `Set` in `EarconState` | `Record` and `string[]` | JSON-round-trippable, like `attach-state`'s types — phase 2 restores this from a row |
| "chimed, never approached" defines ignored | `recordOutcome` counts `ignored` only, not `exited` | Whoever classifies the outcome decides. Flagged below |

## What a candidate should be

Whatever the caller passes — but the intended caller passes the agents whose
`attach-state` machine **just made the G2 `idle → pulling` transition**. That gives one row
per *entry* into a bubble, and it is what "one chime, ever, regardless of how many bubbles
overlap" needs: the outranked bubble is logged once as `cooldown` and does not chime 20 s
later. Passing every in-band agent every tick works too, but writes a row per agent per
second and lets an outranked overlap chime as soon as the cooldown lapses.

## Not here, and where it goes

**Withdrawing the notification on exit** — doc 06 §The chime is a promise, and one of
FG-18's two design choices to preserve. It is not selection-layer behaviour: it is an
action on a delivered notification, FG-26's done-when owns it
(`removeDeliveredNotifications`), and phase 1 posts no notification to withdraw. Two
things FG-26 inherits from this package:

- The trigger is per-agent containment falling back under its `notifyThreshold` **for the
  exit hold** (doc 06; doc 07 G5 says the same of `Armed → Idle`). **Neither document gives
  the exit hold a value.** `T_EXIT` (5 s) is doc 02's break dwell and the obvious
  candidate, but nothing says so. And `attach-state`'s `pulling → idle` has no hold at all.
- Withdrawal without attaching is when an outcome becomes `exited`, which is the question
  in the last row of the table above: does it count toward ignore-decay?

## Running it

```bash
npm test --workspace @flowgen/earcon
npm run typecheck          # from the repo root
```

| path | what |
| --- | --- |
| `src/select.ts` | `selectEarcon`, `recordOutcome`, `initialEarconState`, `DEFAULT_POLICY`, `LADDER` |
| `src/types.ts` | The row and state shapes. Mirrors `earcon_event` |
| `test/select.test.ts` | FG-18's done-when, one test per clause, plus doc 06 G5 as a 30-agent walk |
| `test/schema-match.test.ts` | Both CHECK constraints and the column list, against the migration as text |

The numbers live in `attach-core/src/constants.ts` — `REARM_MS`, `SESSION_BUDGET`,
`IGNORE_LIMIT`, and the existing `T_COOL` and `P_NOTIFY` — and
`attach-core/test/constants-match-doc06.test.ts` pins them against doc 06's reference
implementation and its §Suppression policy table. Doc 08 Invariant C.

## Why a new package

`attach-core` is the maths and says so — "this package is that answer and nothing else".
`attach-state` is a machine per *(session, agent)* pair; this is one ladder per *session*,
across agents, with state of a different shape and lifetime. Folding it into either would
have mixed two lifetimes in one state object.

## Sources

- [`docs/06-ambient-presence-and-earcons.md`](../../docs/06-ambient-presence-and-earcons.md)
  — G1, G5, §Suppression policy, §The chime is a promise, §Schema addition, §Reference
  implementation.
- [`docs/02-bubble-attachment-spec.md`](../../docs/02-bubble-attachment-spec.md) — `T_COOL`.
- [`docs/07-audio-path-and-voice-loop.md`](../../docs/07-audio-path-and-voice-loop.md) — the
  same 0.35 is the preheat threshold, and the same unspecified exit hold.
- [`db/001_phase1.up.sql`](../../db/001_phase1.up.sql) — `earcon_event`.
