# `@flowgen/attach-core`

The positioning maths. **Pure** — no database driver, no platform API, no network, no
dependencies, no build step.

## Motive

Everything FlowGen does downstream of a GPS fix rests on one question: *is the user inside
this agent?* Phase 1 exists to answer it honestly before anything speaks, and this package
is that answer and nothing else. It is deliberately the most boring, most tested code in
the repository, because every later milestone inherits whatever it gets wrong.

The reframing that made the bubble specifiable: **the bubble is the position uncertainty.**
Attachment is a confidence test, not a distance test. `containment(d, R, sigma)` returns
the probability that the user's *true* position lies inside an agent of radius `R`, given
an estimate `d` metres from its centre and a per-axis uncertainty of `sigma` metres. The
attach decision and the earcon decision are the same call at two thresholds —
`P_ATTACH = 0.90` and `P_NOTIFY = 0.35` — which is why the chime lands in the `pulling`
band by construction rather than by tuning.

Keeping it pure is what lets the same function run in the simulator (M1), in the web
harness (M2), and on a phone (M6) with no second implementation to keep in step.

## Layout

| path | what |
| --- | --- |
| `src/containment.ts` | **The public primitive.** `containment`, `mode`, `minRadiusFor`, `radiusToHold`. |
| `src/margin.ts` | `reachOf` — containment inverted in `d`. Plus doc 02's two superseded distance gates, kept measurable. |
| `src/rice.ts` | The exact Rice / Marcum-Q integral. Windowed Simpson, 512 intervals. |
| `src/bessel.ts` | `i0e(z)` — exponentially scaled `I₀`, which is what makes the integral not overflow. |
| `src/normal.ts` | `phi` / `phiInverse` to ~machine epsilon. |
| `src/constants.ts` | Doc 02 §Parameters and doc 06's earcon ladder, once. Mirrors `agent_bubble` column defaults. |
| `tools/sweep.ts` | The measurement grid behind every "wrong by X" claim. Dev-only. |
| `tools/gen-table.ts` | Generates `containment-table.md`. |
| `containment-table.md` | **Start here if you want to check the maths without reading it.** |

## Running it

```bash
npm test                       # the whole suite — no build, no network, no database
npm run table                  # regenerate containment-table.md
npm run typecheck --prefix ../..  # tsc --noEmit over the whole repo
```

Node's native TypeScript type stripping runs the `.ts` sources directly, so there is no
compile step and no `dist/`. That is why this package has no dependencies at all — a build
pipeline would have been the first one. It needs Node ≥ 22.18, where stripping became
unflagged.

Stripping does not *check* types, though, so the repo root carries `typescript` as a dev
dependency purely for `tsc --noEmit`. The package still ships nothing. `erasableSyntaxOnly`
is on in `tsconfig.json`, which forbids the TypeScript syntax Node cannot strip — enums,
parameter properties, namespaces — so the type checker and the runtime cannot disagree
about what is legal.

## The first deviation: the containment function itself

Doc 02 §Containment probability specified a two-regime closed form. **This package does
not ship it.**

Doc 02's stated reason for the approximation was that the exact integral is "too expensive
per tick". Measured, it costs **7.8 µs** per call, so a tick scoring ten candidate agents
spends 78 µs once per second — a 0.008% duty cycle, and 0.08% on a phone engine ten times
slower. The premise was wrong by roughly four orders of magnitude.

What the approximation cost in exchange:

| defect | size | why it matters |
| --- | --- | --- |
| overstates containment at the feasibility floor | **0.117** at `R = 2.15σ, d = σ` | reports 0.901 where the truth is 0.784, and it is the *attach threshold* reading that number — auto-attach would fire believing it held 90% confidence |
| non-monotonic below `R = 1.6352σ` | up to 0.107 | probability *rises* as the user walks away, and doc 02 §Resolving multiple candidates ranks candidates by it |
| discontinuous at `d = σ` | up to 0.107, 0.026 at the floor | a state machine with hysteresis should not have to reason about a probability that teleports |
| changes the attach decision | 4.24% of sampled positions | 4.61% for the earcon |

The error in auto mode is always in the same direction — the approximation reads high,
never low — so the failure mode is attaching while less confident than it claims.

`containmentTwoRegime` is still exported and still tested, so the deviation stays
*measured* rather than asserted, and the fallback is written if a real device ever
disagrees about the cost. **It must not be used on the tick path.**

The exact form is monotonic in all three arguments, continuous, and has no seam. Those are
properties the attach state machine (FG-16) can build hysteresis on without special cases.

Correcting it is also what exposed the second deviation below: once the probability was
right, the gate reading it turned out not to be reading it at all.

## The second deviation: doc 02 specified attachment twice

Its §Parameters table carried these on adjacent rows — the first captioned *"the decision
is a confidence test, **not a distance test**"*, the second being a distance test:

| Attach threshold | `P ≥ 0.90` |
| --- | --- |
| Attach distance | `d ≤ R − 1.28σ` |

`d ≤ R − Z90·σ` is a 1-D normal margin standing in for a 2-D confidence test on a curved
boundary, so it over-reaches — at **every** `R/σ`, always in the attach direction:

| `R/σ` | margin attaches out to | `P ≥ 0.90` holds to | true `P` at the margin edge |
| --- | --- | --- | --- |
| 2.15 (the gate) | 0.870 σ | 0.087 σ | **0.812** |
| 2.61 (the target) | 1.330 σ | 1.010 σ | **0.842** |
| 10 | 8.720 σ | 8.665 σ | 0.890 |
| 100 | 98.720 σ | 98.713 σ | 0.899 |

It converges on 0.90 as `R/σ → ∞` — which is what makes it a far-field approximation, and
why it looked right when written. Phase 1 does not live in the far field. Same defect class
as the two-regime containment form, same direction, on the other half of the same decision.

**Shipped: `containment(d, R, σ) ≥ P_ATTACH`.** `withinAttachMargin` keeps the old form
exported and measured.

The break gate changed too, but for a different reason. `d ≥ 1.6R + Z90σ` is *numerically
fine* — at `1.6R` the boundary really is locally flat relative to σ, the regime the
far-field form was derived for, so it lands within 0.13σ of the principled answer. What it
lacks is a meaning: read as the "separate, lower threshold" doc 02 and FG-16 both describe,
its containment spans **3.2e-3 at `R = 2.15σ` to 1.3e-13 at `R = 10σ`**. Ten orders of
magnitude in the quantity it was supposed to hold fixed. It agreed with the right answer by
arithmetic coincidence, and nothing would have reported the day it stopped.

**Shipped: `containment(d, EXIT_RATIO·R, σ) ≤ P_DETACH`,** where `P_DETACH = 1 − P_ATTACH`.
Attach means *90% confident the user is inside `R`*; detach means *90% confident the user is
outside `1.6R`*. One confidence level, two propositions, so the two edges cannot be given
inconsistent strictness.

The hysteresis stays in `EXIT_RATIO`, where doc 02 put it, and it has to: a pure confidence
dead band collapses onto `d = R` as `σ → 0`, handing back the boundary ping-pong exactly
when GPS gets good. Geometric hysteresis survives that limit — the detach ring tends to
`1.6R`, not to `R`. `margin.test.ts` pins both halves.

## Two findings doc 02 does not state

- **`FLOOR = 2.15` is a gate, not a size.** It inverts the Rayleigh form, which is the
  probability at `d = 0` — a single point. At exactly `R = 2.15σ` the region where
  containment really is ≥ 0.90 reaches `d = 0.087σ`: **0.2% of the bubble's area**, and at
  σ = 5 m that is an auto-attach trigger zone **43 cm wide** — narrower than GPS can
  localise or a pedestrian can aim for. So an agent built at the floor has auto-attach
  enabled and never fires it.

  Hence `R_TARGET = 2.61`, added after this was measured: 90% held out to `d = σ`, a 5.05 m
  trigger zone at σ = 5 m, for 21.0% more radius and 46.5% more area. `FLOOR` decides
  *whether* an agent may auto-attach (`mode()`); `R_TARGET` decides *how big to build it*
  (authoring, and M5 once an anchor has a surveyed σ). Collapsing the two was doc 02's
  original error, and `floor.test.ts` now fails if anyone collapses them again.

  (`containment-table.md` §4 prints 47.0% for the same trade, because that column divides
  by the unrounded 2.1460 rather than the published 2.15. Both baselines are pinned.)
- **The two 90% constants round in opposite directions.** `FLOOR = 2.15` rounds up from
  2.1459660 (conservative, delivers 0.90086); `Z90 = 1.28` rounds down from 1.2815516
  (optimistic, delivers 0.8997274). Neither error is field-significant, but they are not
  consistent, and `floor.test.ts` pins both so nobody has to rediscover it.

## Why the tests look paranoid

Numerical code fails silently. A wrong integrand still returns a plausible number, and it
will pass every self-consistency and convergence check it is given. So each piece is
anchored against something that shares **no code and no method** with it:

- `phi` against composite Simpson over the pdf, 200k intervals — checking the rational
  coefficients against the *definition*, not against a recalled table.
- `i0e`'s asymptotic branch against a duplicated ascending series, **at the same `z`**.
- `containmentExact` against the closed-form Rayleigh at `d = 0`, and against **Monte
  Carlo** — 4M samples, fixed seed, mulberry32 + Box-Muller.
- `constants.ts` against `db/001_phase1.up.sql` parsed as *text*, both directions, so a
  column added without a constant fails and a constant added without a column fails.
  Reading a `.sql` file is not importing a driver, so purity holds.
- The earcon ladder's numbers (`REARM_MS`, `SESSION_BUDGET`, `IGNORE_LIMIT`, plus `T_COOL`
  and `P_NOTIFY`) against doc 06's reference implementation and §Suppression policy table,
  also parsed as text, because the doc is a second copy that cannot import the first.

This is doc 08 **Invariant C** — *a value stated in two places is pinned by a test, or it
is stated in one place* — which was written there after this package had tripped over it
three times, and tripped over it twice more before it landed. Invariants A and B are about
traceability between tickets and prose; neither says anything about two source files
disagreeing about a number, which is the failure that keeps happening. Doc 08 §Invariant C
has the ledger of all five.

Two false failures during FG-15 came from probing a function near a seam with a finite
step, measuring the function's own slope instead of the discontinuity. The lesson is
written into `bessel.test.ts` and `containment.test.ts`: **measure both methods at one
point, not one method at two points.**

## Sources

- [`docs/02-bubble-attachment-spec.md`](../../docs/02-bubble-attachment-spec.md) —
  §Containment probability, §Attachment is a confidence test on both edges, §Three modes,
  §Parameters, G2b, G3. All corrected to match this package; neither deviation above is
  still a deviation, and both are kept as named, tested comparisons.
- [`docs/06-ambient-presence-and-earcons.md`](../../docs/06-ambient-presence-and-earcons.md)
  — `P_NOTIFY`.
- [`docs/08-work-tracking-and-agent-conventions.md`](../../docs/08-work-tracking-and-agent-conventions.md)
  — §Invariant C, which this package is the reason for.
- [`docs/09-v1-milestones.md`](../../docs/09-v1-milestones.md) — M0's σ gate, M5's radius
  choice, M4's earcon timing. All three read numbers from this package.
- [`db/001_phase1.up.sql`](../../db/001_phase1.up.sql) — `agent_bubble` defaults.
- [`containment-table.md`](./containment-table.md) — the generated reference table.
