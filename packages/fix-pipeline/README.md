# `@flowgen/fix-pipeline`

Doc 02's G0 (fix plausibility) and G1 (the stationary freeze) as a pure reducer over raw
fixes. **No clock, no database, no platform API.** One dependency, `@flowgen/attach-core`.

```
raw fix ──▶ normalise accuracy ──▶ G0 plausible? ──no──▶ Rejection (steps carried forward)
                                        │yes
                                        ▼
                               G1 steps in last T_STILL?
                          some │                  │ none
                               ▼                  ▼
                       position = fix     position = stationary mean
                       σ = fallback       σ = scatter (≥ N_SCATTER_MIN) else fallback
                               └────────┬─────────┘
                                        ▼
                      Estimate (per user) ──tickFor(agent)──▶ attach-state Tick
```

## Motive

FG-16 measured what `attach-state` does with raw fixes in front of it. A user standing 3 m
inside an 8 m agent at σ = 2 m, eight 20-minute tracks: **166 transitions**, zero detaches.
G5's step floor means drift never ends a conversation, but the audio thins and recovers 166
times, and G4 is right to notice, because the position really did move. No hysteresis
downstream substitutes for not moving the position when the user did not.

## API

```ts
import { ingest, initial, tickFor, DEFAULT_CONFIG } from '@flowgen/fix-pipeline';

let p = initial();
const r = ingest(p, fix);            // fix: RawFix — lat, lon, accuracyM, accuracyConvention,
p = r.state;                         //      speedMps | null, stepsSincePrev | null, t
if (r.estimate) {
  const tick = tickFor(r.estimate, agentAnchor);   // attach-state's Tick, for one agent
  const out = step(machine, tick, agent, tunables);
} else {
  r.rejected;                        // { gate: 'G0', reason, distM, allowanceM, vMps }
}
```

Per **user**, not per agent: where the user is does not depend on which agent is asking.
`tickFor` measures distance in the agent's tangent plane. The state is plain JSON, and a
round trip through `JSON.stringify` mid-track changes nothing (tested), so phase 2 can
persist it and FG-20 can replay through it.

Every estimate records **why**: `still` (`moving` / `settling` / `frozen` / `unknown`),
`sigmaSource` (`scatter` / `fallback`), `nScatter`, the `accuracyConvention` the fallback
came from, and `stepsKnown`.

## Measured

| | transitions, 8 seeds × 20 min, σ = 2 m, R = 8 m |
| --- | --- |
| user 3 m in, raw fixes into `attach-state` | **166** |
| same fixes through this pipeline | **0** |
| same fixes, no pedometer (`stepsSincePrev: null`) | **166** — G1 cannot engage |

`attach-state/test/reducer.test.ts` asserts all three exactly; that test is where FG-16's
three-line stand-in was, and it now imports this package instead.

The same grid across distances — every filtered transition below the radius falls inside the
first `T_STILL`, before G1 can engage, and none after:

| true d | raw | filtered |
| --- | --- | --- |
| 0 m | 6 | 0 |
| 1 m | 20 | 0 |
| 3 m | 166 | 0 |
| 5 m | 1409 | 4 (settling window) |
| 7 m | 1888 | 6 (settling window) |
| 8 m = R | 910 | 10 — the mean converges on `d = R`, a coin toss by definition |

Synthetic: mulberry32 + Box-Muller, seeds 1–8, 1 Hz. The real measurement is M0's
σ-scatter gate and the P3 field walk.

## Three decisions worth defending

### G0 is a correction, not a transcription

Doc 02's `plausible` reads `v = distance / dt` against 10 m/s, or 3 m/s with zero steps. It
treats GPS noise as motion. Two fixes of a user who has not moved sit
`Rayleigh(√(σa² + σb²))` apart, so on stationary tracks at 1 Hz, as written it rejects:

| σ | doc 02 as written | corrected |
| --- | --- | --- |
| 2 m | **57.2%** of fixes | 0.00% |
| 5 m | **91.7%** | 0.05% |
| 10 m | **98.0%** | 0.07% |

And the survivors are the fixes that landed close to their predecessor — a truncated sample —
so σ measured from them comes out low (`g0.test.ts`: under 0.8σ at σ = 5 m, keeping fewer
than half the fixes). Low σ is overconfident containment, the direction FG-15 and FG-16 each
caught a gate erring in.

The correction keeps doc 02's thresholds and changes what they are compared to: the distance
noise alone cannot explain, `dist − minRadiusFor(P_FIX_NOISE, σ_pair)`, over `dt`. At
`P_FIX_NOISE = 0.999` a stationary pair is called motion at most one time in a thousand. A
300 m teleport is rejected; an 8 m/s sprint is not. `plausibleAsWritten` stays exported and
tested, as `containmentTwoRegime` does, so the deviation stays measured.

### Sigma is one fix's sigma, not the mean's

While frozen, the position is the mean of n fixes, and if GPS errors were independent the
mean would be known √n better. They are not: GPS error is autocorrelated over minutes
(multipath, constellation geometry), so √n is a claim nobody has measured. The pipeline
reports the scatter σ — doc 02's `sigmaFrom`, `√(ss / n / 2)` — which is what `mode()` and
the containment thresholds were derived for. Conservative, and doc 02's definition.

### `null` steps are not zero steps

`stepsSincePrev: null` means no step source. G1 does not engage (`still: 'unknown'`), G0's
stepless rule is off (the 10 m/s ceiling still applies), and the estimate carries
`stepsSincePrev: 0, stepsKnown: false` — a lower bound, so G5 cannot detach on steps it was
never told about. The cost is measured above: without a pedometer, the stationary user is
back to 166.

## What the `fix` table cannot carry

Two interface gaps in `db/001_phase1.up.sql`, **not fixed here** — they need a migration,
and that is FG-14's table:

1. **`steps_since_prev int not null default 0`** cannot say "unknown". A walk recorded
   without a pedometer is stored as a walk with zero steps, and replays (FG-20) as a user
   standing still: G1 freezes them to the mean of where they have been. `pipeline.test.ts`
   §the hazard demonstrates it. The column should be nullable with no default.
2. **No accuracy convention column.** `accuracy_m` alone cannot be normalised on replay — the
   same number is σ × 2.45 from a browser and σ × 1.51 from Android. Needs
   `accuracy_convention text check (... in ('w3c', 'android', 'sigma'))`.

And one in `agent_bubble`: **`sigma_fallback_div` is a per-agent column for a per-user
quantity.** The pipeline decides σ once, before any agent is scored, so it takes one divisor
(default `SIGMA_FALLBACK_DIV`) and cannot honour per-agent values without placing one user at
different σ for different agents.

## Known limits

- **First-fix spike.** G0 judges each fix against the last *accepted* one. If the very first
  fix is a spike, true fixes are rejected until `dt` grows enough to excuse the distance —
  about 100 s for a 300 m spike with no steps. Self-healing, not instant.
- **A large-σ spike is accepted**, by design (its own accuracy excuses it), and while frozen
  it is averaged into the mean unweighted, per doc 02's centroid. Inverse-variance weighting
  would fix it; falsification test 7's heavy tail is the evidence that would justify it.
- **Unbounded window.** Welford moments over the whole stationary period; σ̂ lags a change
  in conditions during a long stand. Constant-size state, though.
- **Repeated identical fixes** (browsers re-serve a cached position) would drive σ̂ toward
  zero. Unmeasured; M0's survey logs will show whether it happens.

## Layout

| path | what |
| --- | --- |
| `src/pipeline.ts` | `ingest`, `initial`, `tickFor`, `DEFAULT_CONFIG` |
| `src/g0.ts` | `plausible` (corrected) and `plausibleAsWritten` (doc 02, measurement only) |
| `src/sigma.ts` | accuracy normalisation; Welford scatter; `sigmaFrom` |
| `src/types.ts` | `RawFix`, `Estimate`, `PipelineState`, `Rejection`, `AgentTick` |
| `test/` | 26 tests. The end-to-end claim is in `attach-state/test/reducer.test.ts` |

Thresholds are `attach-core` constants, passed via `DEFAULT_CONFIG`: `V_FIX_MAX`,
`V_STEPLESS_MAX`, `P_FIX_NOISE`, `T_STILL`, `N_SCATTER_MIN`, `SIGMA_FALLBACK_DIV`,
`P_ACCURACY_ANDROID`. None is an `agent_bubble` column, each with its reason in
`constants-match-db.test.ts` §NOT_STORED.

```bash
npm test --workspace @flowgen/fix-pipeline
npm run typecheck
```
