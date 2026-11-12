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
| `src/rice.ts` | The exact Rice / Marcum-Q integral. Windowed Simpson, 512 intervals. |
| `src/bessel.ts` | `i0e(z)` — exponentially scaled `I₀`, which is what makes the integral not overflow. |
| `src/normal.ts` | `phi` / `phiInverse` to ~machine epsilon. |
| `src/constants.ts` | Doc 02 §Parameters, once. Mirrors `agent_bubble` column defaults. |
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

## The one deviation from doc 02

Doc 02 §Containment probability specifies a two-regime closed form. **This package does
not ship it**, and `docs/02-bubble-attachment-spec.md` is stale until that is written back.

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

Worth noting what doc 08 does **not** cover. Its Invariant A is that every ticket cites
the doc section specifying it; Invariant B is that every live open question has exactly
one owning ticket. Both are about traceability between tickets and prose. Neither says
anything about two source files disagreeing about a number — and that failure has now
happened three times in this repo: stale `docs/` paths in the migration header, a
deviation note claiming four new columns where there are five, and a sweep percentage
that read 4.63% in a test and 4.24% in a generated table. A third invariant belongs in
doc 08: *a value stated in two places is pinned by a test, or it is stated in one place.*

Two false failures during FG-15 came from probing a function near a seam with a finite
step, measuring the function's own slope instead of the discontinuity. The lesson is
written into `bessel.test.ts` and `containment.test.ts`: **measure both methods at one
point, not one method at two points.**

## Sources

- [`docs/02-bubble-attachment-spec.md`](../../docs/02-bubble-attachment-spec.md) —
  §Containment probability (stale, see above), §Three modes, §Parameters.
- [`docs/06-ambient-presence-and-earcons.md`](../../docs/06-ambient-presence-and-earcons.md)
  — `P_NOTIFY`.
- [`docs/08-work-tracking-and-agent-conventions.md`](../../docs/08-work-tracking-and-agent-conventions.md)
  — §Invariants, and what they do not yet cover.
- [`docs/09-v1-milestones.md`](../../docs/09-v1-milestones.md) — M0's σ gate, M5's radius
  choice, M4's earcon timing. All three read numbers from this package.
- [`db/001_phase1.up.sql`](../../db/001_phase1.up.sql) — `agent_bubble` defaults.
- [`containment-table.md`](./containment-table.md) — the generated reference table.
