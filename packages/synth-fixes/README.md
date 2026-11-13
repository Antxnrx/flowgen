# `@flowgen/synth-fixes`

Synthetic `fix` rows: seeded walks with controllable σ, shaped exactly like the rows a phone
will write in phase 3. **Pure.** No clock, no database, no I/O. One dependency,
`@flowgen/attach-core`, which has none of its own.

## Motive

Phase 1 has no real GPS, so the simulator is only as honest as its fake fixes (FG-17
§Why). A generator that produces clean tracks makes the state machine look right when it
is not. So this package does three things a toy would skip:

- It writes **real rows**: `FixRow` is the `fix` table in camelCase, `source = 'synthetic'`
  is the only thing that marks it, and a test reads the migration as text to keep the two
  in step. There is no second shape for anything downstream to special-case (doc 05 §Phase 1
  is implementable from here).
- Its noise **defaults to exactly the model doc 02 assumes** (isotropic 2-D Gaussian,
  independent fixes, so distance-from-truth is Rayleigh) and **can break that model on
  purpose**, one assumption at a time, because doc 02 says real GNSS breaks all three.
- It is **deterministic** from `(path, options, seed)`, so a failing walk is a reproducible
  bug, and two runs differing in one knob differ only in that knob.

## API

```ts
import {
  generate, toSql,
  standStill, straightApproach, tangentialPass, boundaryLoiter, walkAwayAndReturn,
  PATTERNS, PATTERN_IDS,
} from '@flowgen/synth-fixes';

const run = generate({
  path: tangentialPass({ missM: 3 }),   // ground truth, metres about the anchor
  anchor: { lat: 51.4779, lon: -0.0015 },
  seed: 7,
  sigma: [[0, 2], [30, 6], [60, 2]],    // or a number; knots are [seconds, σ metres]
  noise: { correlationS: 30 },          // optional — see the noise table
});
run.session;  // SessionRow — insert first
run.fixes;    // FixRow[]   — insert as-is; source = 'synthetic'
run.truth;    // TruthSample[], index-aligned: true x/y, σ in force, error added, leg
toSql(run);   // 'begin; insert into session …; insert into fix …; commit;'
```

| export | signature |
| --- | --- |
| `generate` | `(o: GenerateOptions) => SyntheticRun` |
| `standStill` | `(o?: { distanceM?, bearingDeg?, durationS?, variant? }) => Path` |
| `straightApproach` | `(o?: { fromM?, bearingDeg?, speedMps?, stopAtM?, dwellS?, variant? }) => Path` |
| `tangentialPass` | `(o?: { missM?, headingDeg?, lengthM?, speedMps?, variant? }) => Path` |
| `boundaryLoiter` | `(o: { radiusM, sigmaM, p?, bearingDeg?, durationS?, wanderM?, pauseS?, variant? }) => Path` |
| `walkAwayAndReturn` | `(o?: { nearM?, farM?, bearingDeg?, speedMps?, dwellS?, pauseS?, variant? }) => Path` |
| `PATTERNS` / `PATTERN_IDS` | the five constructors keyed by protocol id |
| `toSql` | `(run: { session, fixes }) => string` — checks every row against the table's CHECKs first |
| `toLatLon` / `toLocal` / `polar` | the WGS84 tangent plane about an anchor |
| `schedule` | `(SigmaSchedule) => (tS) => σ` — for a harness to draw the σ curve |
| `FIX_COLUMNS` / `SESSION_COLUMNS` / `violation` | the row ↔ column map and the CHECK predicate |

A `Path` is `{ pattern, variant, name, start, legs }`, where a leg is
`{ kind: 'stand', durationS }` or `{ kind: 'walk', to, speedMps }`. Plain JSON — FG-19 can
build custom tracks with `pattern: 'custom'`, and FG-20 can store one in an export file.

### Pattern identifiers are shared with the field-walk protocol

The five ids — `standing_still`, `straight_approach`, `tangential_pass`, `boundary_loiter`,
`walk_away_return` — are the ones FG-31's `docs/protocols/field-walk.md` §Walk patterns
proposes, and each `Path` carries a protocol `variant` (`through_centre`, `attach_edge`,
`stop_at_anchor`, …). The default `session.label` is the protocol's
`<walk_id>/<pattern>/<variant>/<rep>` shape with `synthetic` as the walk id and the seed as
the rep, so a real and a synthetic walk of the same pattern can be paired by label alone.
`patterns.test.ts` pins the ids against the protocol table in both directions; it skips
until FG-31 lands on `main`, then holds by itself. Defaults follow the protocol where it
names one: the approach stops **at** the anchor, the pass goes **through** it.

## Which pattern is for what

| pattern | what it exercises | expected through the reducer, σ = 2, R = 8 |
| --- | --- | --- |
| `standing_still` | G1's whole reason to exist; σ recovery; falsification tests 1, 2, 7 | settles and stays |
| `straight_approach` | the case attachment is for | earcon, then attach **after** the walker stops |
| `tangential_pass` | the passer-by — the only pattern that drives the earcon and attach paths apart | earcon, **never** attach. If both fire or neither does, a gate is wrong |
| `boundary_loiter` | **adversarial**: stands where `containment = 0.90`, every fix a coin toss. `wanderM` adds shuffles, which produce steps, which defeat G1 | flickers: 1 522 transitions over 8 × 20 min raw, vs 22 on the anchor |
| `walk_away_return` | G4 → G5 → G6 → a second G3 | exactly one detach, one cooldown, two greetings |

`boundaryLoiter` asks `attach-core`'s `reachOf` where the edge is rather than restating
5.12 m, so the loiterer follows `P_ATTACH` and the integral if either ever moves.

## The noise model, stated explicitly

Per-axis σ, in metres. Default: **isotropic 2-D Gaussian, independent across fixes** —
mulberry32 + Box-Muller, the same pair `attach-core` validates its integral against. Under
the default, distance from truth is Rayleigh(σ) and `containment()` is calibrated against
these fixes by construction.

| option | breaks | models | what σ means then |
| --- | --- | --- | --- |
| `correlationS: τ` | independence | the slow wander of GNSS error: AR(1) / first-order Gauss-Markov, `ρ = exp(−Δt/τ)` | unchanged: each fix's marginal is still N(0, σ²) per axis |
| `axisRatio: k`, `axisBearingDeg` | isotropy | satellite geometry: an error ellipse (falsification test 7) | unchanged: axis variances average to σ², so `sigmaFrom` still reads σ |
| `outlierProb: p`, `outlierScale: s` | Gaussianity | multipath: a fraction of fixes `s×` wider | inflated to σ·√(1 − p + p·s²); `accuracy_m` still claims the core σ, as a platform would |

Also: σ is a number or a piecewise-linear schedule (variable **within** a run);
`accuracy_m` is claimed in the `w3c` 95% convention (`σ × SIGMA_FALLBACK_DIV`, default) or
as `sigma`, optionally mis-reported by a factor, and the run reports which as
`run.accuracyConvention`; reported speed is the magnitude of a
noisy velocity vector (Doppler, sd 0.1 m/s per axis), so a standing user reads a small
positive speed; `speedNullProb` drops speeds; `steps_since_prev` is derived from distance
walked at 0.7 m per step (120 steps a minute at 1.4 m/s).

**Every concern draws from its own seeded sub-stream.** Nulling speeds does not move a
single position; doubling a constant σ exactly doubles every error vector. FG-19 can drag
a σ slider and watch the *same* walk widen.

## Measured — on synthetic data, so a statement about the model and the code

All from this package's tests and a 200-seed sweep, σ = 2 m, R = 8 m, 1 Hz, 2026-11-14.

**σ recovery.** 20 001-fix stands recover σ to within 2% at σ = 1, 3, 8, by doc 02's
`sigmaFrom` *and* by M0's own survey instrument (`apps/survey/survey-math.js`
`summarise`), which shares no projection code with this package. d₉₀/σ lands on the
Rayleigh 2.146; W3C accuracy / measured σ lands on 2.45.

**Correlated error makes a short `sigmaFrom` window read σ low.** Doc 02 accepts ≥ 8
stationary fixes. Mean of 400 windows:

| error | 8 fixes | 600 fixes |
| --- | --- | --- |
| independent | 0.931 σ (the centroid's √(7/8)) | — |
| AR(1), τ = 30 s | **0.275 σ** | 0.943 σ |

If real GNSS wanders on a 30 s scale, eight fixes report σ at about a quarter of itself — an
agent four times too confident, `mode()` saying `auto` where it should say `picker`.
Whether it does is M0's question. **FG-38's `sigmaFrom` should not assume it does not.**

**A null speed delays attach.** `attach-state` refuses to attach on `speed === null` and
asks how often that happens in `auto` mode. Synthetic rows cannot answer *how often* — that
is a platform property — but they can price it. `straight_approach`, stop at the anchor,
stand 120 s, 200 seeds:

| `speedNullProb` | median latency after stopping | p90 | never attached in 120 s |
| --- | --- | --- | --- |
| 0 | 3 s | 6 s | 0 / 200 |
| 0.05 | 3 s | 7 s | 0 / 200 |
| 0.10 | 3 s | 9 s | 0 / 200 |
| 0.25 | 7 s | 18 s | 0 / 200 |
| 0.50 | 22 s | 70 s | 7 / 200 |
| 0.75 | 57 s | 103 s | 149 / 200 |

The mechanism is the dwell: every tick in the 2.5 s window must pass, so one null anywhere
in it restarts the window. The tail moves first — p90 is already 50% worse at a 10% null
rate — and by 25% the median is past falsification test 4's "over ~3 s feels broken". So
the question attach-state asked has a threshold now: **if real platforms drop speed on more
than ~10% of `auto`-mode fixes, the null-speed rule needs a step-rate fallback.**

## Fitting FG-38's fix pipeline (PR #10, unmerged as this lands)

The intended order is `generate` → FG-38 `ingest(state, RawFix)` → `tickFor(estimate,
anchor)` → `attach-state` `step`. This branch is **not** rebased onto FG-38; the two are
kept compatible instead:

- **`FixRow` → `RawFix` is a field copy** plus `accuracyConvention: run.accuracyConvention`
  (the table has no column for it). Convention names are FG-38's: `w3c`, `sigma`.
  `android` is left out on purpose — FG-38 defines it as the 68% 2-D radius (1.51σ) through
  `P_ACCURACY_ANDROID`, which is not on `main`; adding it here first would be a third
  definition (doc 02's prose says "one σ"). Add it as an import after FG-38 merges.
- **Steps are always explicit integers.** `fix.steps_since_prev` is `NOT NULL DEFAULT 0`,
  so a stored row cannot say "no pedometer" — it reads as "stood still", and G1 freezes on
  it. FG-38's `RawFix` allows `null` for exactly this; this generator never produces it,
  and a synthetic run cannot represent a pedometer-less phone until the migration can.
  Migration 001 is left alone; that is a later ticket's call.
- **Projection: `src/geo.ts` is a copy, and should be deleted after both merge.** FG-38
  adds `toLocal` / `fromLocal` to `attach-core/src/geo.ts` with the same WGS84 constants
  and the same argument order (`fromLocal` is this package's `toLatLon`). Until then
  `geo.test.ts` pins this copy against the survey's, which keeps all three in agreement by
  transitivity — but three copies is two too many (doc 08 Invariant C). Whoever merges
  second: switch the imports, delete `src/geo.ts`, keep the survey round-trip test.

## What this package does not do

- **G0 / G1.** No plausibility filter, no stationary freeze, no `sigmaFrom` — that is FG-38.
  `test/reducer.test.ts` bridges fix → tick with the thinnest honest stand-in and says so.
- **Write to Postgres itself.** `toSql` emits text; the column set is pinned against the
  migration by `rows-match-db.test.ts`. Docker was not running when this was built, so the
  emitted SQL has **not yet been applied to the live PostGIS harness**:

  ```bash
  npm run db:up && npm run db:migrate
  npm run sql --silent --workspace @flowgen/synth-fixes -- straight_approach --seed 7 \
    | docker compose -f db/docker-compose.yml exec -T db psql -U flowgen -d flowgen
  ```
- **The protocol's `walk_away_return/dead_band` variant** (pace slowly in the dead band). It
  is a few legs and can be built as a `custom` path; it is not a constructor yet.
- **Replace `attach-state`'s private `stationaryTrack`.** That test file belongs to FG-16;
  it can switch to `generate({ path: standStill(…) })` when its owner chooses.

## Layout

| path | what |
| --- | --- |
| `src/generate.ts` | `generate`, the noise model, σ schedules |
| `src/patterns.ts` | the five patterns and `PATTERNS` |
| `src/path.ts` | `Path`, `Leg`, `PATTERN_IDS`, sampling truth |
| `src/rows.ts` | `FixRow`, `SessionRow`, column maps, CHECK predicate |
| `src/sql.ts` | `toSql` |
| `src/geo.ts` | WGS84 tangent plane — a second copy of the survey's, pinned by `geo.test.ts` |
| `src/rng.ts` | mulberry32, Box-Muller, named sub-streams |
| `tools/emit-sql.ts` | `npm run sql -- <pattern>` |

```bash
npm test --workspace @flowgen/synth-fixes   # ~1 s
npm run typecheck                           # from the repo root
```

## Sources

- [`docs/02-bubble-attachment-spec.md`](../../docs/02-bubble-attachment-spec.md) —
  §Getting σ, §Containment probability (the model and its unverified assumptions), G1, G5,
  §Falsification tests 1–5, 7.
- [`docs/05-data-model-and-contracts.md`](../../docs/05-data-model-and-contracts.md) — `fix`,
  `source = synthetic`; [`db/001_phase1.up.sql`](../../db/001_phase1.up.sql) is authoritative.
- [`docs/06-ambient-presence-and-earcons.md`](../../docs/06-ambient-presence-and-earcons.md)
  — the passer-by, and the 1.4 m/s pace (pinned by `rows-match-db.test.ts`).
- [`packages/attach-state`](../attach-state/README.md) — §What FG-16's done-when got wrong,
  and the null-speed question answered in part above.
- FG-31 `docs/protocols/field-walk.md` — the pattern ids.
