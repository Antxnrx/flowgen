# `@flowgen/attach-state`

Doc 02 G5 as a pure reducer. **No clock, no database, no I/O** — one dependency,
`@flowgen/attach-core`, which has none of its own.

## Motive

`attach-core` answers *is the user inside this agent, and how sure are we*. That answer
changes every tick and it is noisy, and no product can start and stop talking at the rate a
probability wobbles. This package is the thing in between: it turns a stream of confidences
into a small number of **decisions**, and it is the only place in phase 1 where hysteresis,
dwell and cooldown live.

Everything here is a `step(state, tick, agent, tunables) → { state, events }`. Time arrives
as `tick.t`, tunables arrive as an argument, and `events` comes back as plain objects shaped
like `attach_event` rows for the caller to write. That is what makes a twenty-minute walk a
loop over an array in a test that runs in 200 ms, and what lets M1's simulator, M2's web
harness and M6's phone share one implementation rather than three that agree until they do
not.

## The transitions

```
            G2                G3
  ┌──────┐ ────> ┌─────────┐ ────> ┌──────────┐
  │ idle │       │ pulling │       │ attached │
  └──────┘ <──── └─────────┘       └──────────┘
      ^       G2                     │      ^
      │                           G4 v      │ G4
      │                        ┌────────────┐
      │                        │ stretching │
      │                        └────────────┘
      │     G6   ┌──────────┐     │
      └───────── │ cooldown │ <───┘
                 └──────────┘   G5
```

| from | to | gate | condition |
| --- | --- | --- | --- |
| `idle` | `pulling` | G2 | `containment(d, R, σ) ≥ notifyThreshold` |
| `pulling` | `idle` | G2 | it falls back below |
| `pulling` | `attached` | G3 | `≥ P_ATTACH`, mode `auto`, speed `< vAttachMps`, held `dwellMs` |
| `attached` | `stretching` | G4 | `d > R` |
| `stretching` | `attached` | G4 | `containment(d, R, σ) ≥ P_ATTACH` — *not* `d ≤ R` |
| `stretching` | `cooldown` | G5 | `containment(d, exitRatio·R, σ) ≤ P_DETACH`, held `exitMs`, `stepsBreak` steps |
| `cooldown` | `idle` | G6 | `cooldownMs` elapsed |

At most one transition per tick, so `events` has length 0 or 1. Two rows at one instant for
one user would be unorderable by anyone reading `attach_event` later.

## Layout

| path | what |
| --- | --- |
| `src/types.ts` | The row shapes. Plain data, JSON-round-trippable, no methods. |
| `src/reducer.ts` | `step` and `initial`. The whole machine, ~120 lines of decision. |
| `test/reducer.test.ts` | 36 tests. The last six are the claim; the rest localise failure. Three of them run raw fixes through `@flowgen/fix-pipeline` (FG-38) first. |

```bash
npm test --workspace @flowgen/attach-state
npm run typecheck          # from the repo root
```

## Three decisions worth defending

### The stretch band is asymmetric

Out at `d > R`; back at `containment(d, R, σ) ≥ P_ATTACH`, which is strictly *inside* `R` —
5.12 m for an 8 m agent at σ = 2 m. A user loitering on the radius crosses the plain
`d = R` line constantly, and making the return trip harder than the outbound one costs them
at most one flip per excursion rather than one per wobble.

Measured on eight 20-minute stationary tracks standing exactly on the radius: **5.2×** fewer
transitions than a symmetric `d ≤ R` rule, 11.5× at `d = 1.1R`. It buys that without a
thirteenth tunable, and it degenerates correctly — as σ → 0 the attach edge converges on
`d = R` and the band closes, because with perfect knowledge there is no noise left to
resist.

It does **not** make the boundary quiet. See below.

### `unavailable` freezes the machine; it does not detach

Doc 02's third mode is "say so rather than guess", and the machine's way of saying so is to
stop deciding. An attached agent stays attached rather than being cut off by weather —
G4's named failure to prevent is *conversations severed by noise* — and nothing new attaches
on evidence that weak.

The pending timer **is** cleared, though. A dwell is satisfied by the predicate holding
across every tick in the window, and a window with no usable ticks in it has demonstrated
nothing. Leaving `heldSince` set would let wall-clock time alone serve a dwell: walk into a
tunnel mid-approach, attach on the first fix out the far side, which is exactly the
single-lucky-fix failure the dwell exists to stop.

The one exception is `cooldown`, which expires on schedule even while unavailable. It is the
only decision here that reads no position at all, and freezing a stopwatch because the GPS
got worse would extend a suppression window for a reason unrelated to what is being
suppressed.

### `speed === null` does not attach

The speed gate is what stops attaching to agents the user merely walked through, and a gate
that cannot be evaluated has not been passed. `coords.speed` is genuinely nullable on the
W3C API, −1 on iOS, and absent behind `hasSpeed()` on Android.

The conservative direction is not to attach — but this is a **silent** product failure if
null is common, so it is worth measuring rather than assuming. It should be rarer than it
looks: speed is usually absent on network-derived fixes, which carry the large σ that puts
`mode` in `picker` anyway. **FG-17 should report how often `speed` is null while mode is
`auto`.** If the answer is "often", this line quietly disables auto-attach on that platform
and the gate needs a step-rate fallback.

## What FG-16's done-when got wrong

The ticket asked for *a synthetic stationary track with noisy GPS produces zero
transitions*. This package cannot deliver that, and neither can any state machine, because
the premise is wrong: a user standing 3 m off-centre in an 8 m agent at σ = 2 m produces
2.5σ excursions past the radius as a matter of routine. Over eight 20-minute tracks the raw
stream yields **166 transitions**. Hysteresis reduces that; nothing at this layer removes
it.

What removes it is **G1, the stationary freeze**, which lives upstream in the fix pipeline.
Replacing the position with its held value whenever no steps were counted takes the same
eight tracks to **zero** — and that is the crudest possible version of G1, which really
freezes a running mean and keeps updating σ. `reducer.test.ts` runs both and asserts both
numbers, which is the measurement behind doc 02's claim that G1 is the highest-value gate.

So the done-when splits in two:

| claim | owner | status |
| --- | --- | --- |
| a stationary user never **detaches** | this package | ✅ 0 across 5 distances × 8 seeds × 20 min |
| a stationary user produces no **transitions** | G1, in [`fix-pipeline`](../fix-pipeline/README.md) | ✅ FG-38 — 166 → 0, asserted in `reducer.test.ts` |
| a user who walks away detaches **exactly once** | this package | ✅ |

The second row was not this package's to close, and FG-38 closed it: the three-line
stand-in in `reducer.test.ts` is gone, and the same test now imports `@flowgen/fix-pipeline`
and asserts 166 raw, 0 filtered — and 166 again with no pedometer, because G1 cannot freeze
on a step count it does not have.

## Two changes this made elsewhere

- **`attach-core`'s `mode()` took its thresholds from the constants.** It was the one
  function in that package that imported defaults into a *decision* rather than a default,
  which `constants.ts` explicitly warns against — and this reducer cannot call it that way
  without silently ignoring `agent_bubble`. `floorRatio` and `sigmaMaxM` are now optional
  parameters defaulting to the constants.
- **`constants.ts`'s own header had gone stale**, opening with "Thirteen of these" and "the
  other three" after FG-16 dropped `z_attach`. The count was pinned in the migration header
  and nowhere else. `constants-match-db.test.ts` pins both now. Doc 08 wants this as
  Invariant C: *a value stated in two places is pinned by a test, or it is stated in one
  place.*

## Sources

- [`docs/02-bubble-attachment-spec.md`](../../docs/02-bubble-attachment-spec.md) — G1, G2,
  G3, G4, G5, G6, §Parameters, §Reference implementation, falsification test 5.
- [`docs/06-ambient-presence-and-earcons.md`](../../docs/06-ambient-presence-and-earcons.md)
  — `notifyThreshold` and what `pulling` is for.
- [`db/001_phase1.up.sql`](../../db/001_phase1.up.sql) — `agent_bubble` is `Tunables`,
  `attach_event` is `AttachEvent`. Both CHECK constraints are mirrored in `types.ts`.
- [`packages/attach-core`](../attach-core/README.md) — `containment`, `mode`, `reachOf`, and
  the two deviations from doc 02 that this machine's edges inherit.
