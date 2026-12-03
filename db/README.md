# Database — phase 1

The six tables the simulator writes into. Spec is
[05-data-model-and-contracts.md](../docs/05-data-model-and-contracts.md) §Tables, with
`earcon_event` from [06](../docs/06-ambient-presence-and-earcons.md) §Schema addition and
`agent_bubble`'s defaults from [02](../docs/02-bubble-attachment-spec.md) §Parameters.

## Running it

```bash
npm run db:up        # postgis on localhost:55432
npm run db:migrate   # apply 001_phase1.up.sql, then 002_placement_survey.up.sql
npm run db:verify    # up, assert, down, assert, up again
npm run -s db:sql    # psql reading stdin, for piping ingest output in
npm run db:psql      # interactive shell
npm run db:down      # stop (add -v to drop the volume)
```

Port is **55432**, not 5432, so it cannot collide with a Postgres you already run.
Credentials are `flowgen` / `flowgen` / `flowgen` — this database holds synthetic walks
and nothing else, and never leaves the laptop.

## Why Postgres at all, when doc 05 says phase 1 needs neither

Doc 05 §Open questions defers *"SQLite on device, Postgres on server, or Postgres-only"*
to phase 2, noting "Phase 1 needs neither." That deferral is about the **on-device** store
and it still stands. This is the **development** store, and it runs the dialect the specs
are written in so `geography(Point,4326)`, `ST_DWithin` and the GiST index are exercised
from day one rather than discovered to be wrong in phase 3.

`attach-core` must not import a database driver. The positioning maths is pure, which is
what lets phase 2 answer the SQLite question without rewriting any of it.

## Deviations from doc 05's published SQL

All four are deliberate. **They need writing back into doc 05** — until that happens this
file and the migration are the truth and doc 05 is stale.

| # | Deviation | Why |
| --- | --- | --- |
| 1 | **Six tables, not five** | Doc 05's prose says "the simulator needs five tables"; its own §Tables marks six as phase 1. `earcon_event.session_id references session(id)`, so `session` is not optional — the five-table version does not run. `earcon_event` was added by doc 06 after that sentence was written and the count was never updated. `FG-14` inherited the error in its title and its Done-when list |
| 2 | **`agent.venue_id` has no foreign key** | Doc 05 publishes `venue_id uuid null references venue(id)`, but `venue` is a phase-3 table. As published, migration 001 is unrunnable. The column stays so the shape is right; the constraint arrives with `venue` in migration 003. Same for `session.venue_id` and `session.account_id` |
| 3 | **`agent_bubble` gains five columns** | Doc 05 ships eight; `FG-14` asks for doc 02's eleven tunables. The gap is `sigma_fallback_div` (2.45), `sigma_max_m` (50), `tick_hz_active` (1.0) and `tick_hz_idle` (0.2) — all hard-coded constants in doc 02's reference implementation, which defeats the table's stated purpose of letting the simulator sweep. `notify_threshold` (0.35) joins them from doc 06, because sweeping it is `FG-33`'s entire job |
| 4 | **`agent_bubble` drops `z_attach`** | Doc 05 publishes it and doc 02 used it to gate attachment — `d ≤ R − 1.28σ`. `FG-16` replaced both distance gates with containment thresholds (doc 02 §Attachment is a confidence test on both edges), and `Z90` is a parameter of neither. It now survives only in `attach-core/src/margin.ts`, which exists to keep the superseded forms measurable. A per-agent column nothing reads is worse than no column: someone tunes it, nothing happens, and the schema has told a lie. Net of deviation 3, `agent_bubble` carries **twelve** tunables |

Deviation 4 narrows `FG-14`'s delivered schema after it reached review. The column was
correct when written; what changed is the gate underneath it.

Two further additions that are not in doc 05 at all:

- **`fix.steps_since_prev`** — doc 02's G1 stationary freeze and G5 break gate both read a
  step count, and `plausible()` and `breakable()` take it as a parameter. There is nowhere
  else to carry it. Without it a stored track cannot be re-run through the same gates,
  which breaks `FG-20` (replay) by construction.
- **`attach_event.tunables jsonb`** — doc 05 §Contracts asks for "11 tunables + thermal"
  per transition. A JSON snapshot rather than eleven more columns, because the tunable
  *set* is itself under test during phase 1 (doc 02 marks seven of them `(tune)`) and a
  schema migration per tuning change is friction exactly where we want none. Numbers only,
  never prose — doc 03 §Security.

## Migration 002: `placement_survey` (FG-30)

Where an agent's coordinate came from, and how well we know it. Spec is doc 05
§Provenance; the rows are written by [`apps/survey/ingest.ts`](../apps/survey/README.md#placement-fg-30)
from a file the survey page saves. `db:migrate` applies 001 and then 002.

```bash
node apps/survey/ingest.ts apps/survey/data/placement-*.json | npm run -s db:sql
```

One transaction per file: a `session`, its `fix` rows (`source = 'live'`), the `agent` if
this is the first survey of its id, and the `placement_survey` row. A re-survey never moves
the agent; it is stored beside it and shows up in the `placement_survey_drift` view as a
distance from the anchor. Ingesting the same file twice fails on the survey id and changes
nothing.

There are seven deviations from doc 05's `placement_survey` sketch, each deliberate. Like
the four above, they need writing back into doc 05:

| # | Deviation | Why |
| --- | --- | --- |
| 1 | **`agent_id` is not the primary key** | FG-30 requires re-survey to be supported and comparable. With `agent_id` as PK, the second survey of an agent is a key conflict. Each survey has its own `id`, many per agent |
| 2 | **The floor is 300 fixes for `gps_average`, not 8** | 8 is `sigmaFrom`'s floor for a *live* running estimate, where the `n` vs `n − 1` divisor moves σ by 7%. At 300 it moves it by 0.17%, so the stored number stops depending on that choice. See below |
| 3 | **`fix_count` and `sigma_m` are nullable** | Doc 05 makes them not-null with `fix_count >= 8`, beside a `method` enum that includes `map_pick`, which has no fixes. As published, the sketch rejects every `map_pick` row. They are now required only when `method = 'gps_average'`, by a named constraint |
| 4 | **The centroid is stored per survey** | Without it, two surveys of one point can be compared only by σ, never by where each one put the point |
| 5 | **Conditions: `ended_at`, `tz`, `environment`, `sky`, `operator`, `device`** | FG-30 asks for operator, time of day and sky. Time of day needs the zone it was in, so `tz` is an IANA name and `placement_survey_drift.local_hour` derives from it |
| 6 | **`session_id` links the raw fixes** | They live in `fix` with `source = 'live'`. As with FG-39, the fixes are the measurement and the summary columns are a cache of it |
| 7 | **`axis_ratio`, `d90_over_sigma`, `accuracy_median_m`** | Doc 02 falsification tests 2 and 7, per placement. An anchor whose scatter is an ellipse has a σ that is not one number, which is worth knowing about that anchor specifically |

`surveyed_by` has no foreign key, for the same reason as `session.account_id`: `account`
arrives in migration 003. Until then it is one opaque uuid per browser, with the human name in
`operator`.

**Which σ is stored: the `n` divisor (doc 02's `sigmaFrom`).** The FG-30 handoff left
this open. The reasoning:

- An anchor's σ and a live σ get compared and combined downstream, so they have to come from
  the same estimator, and the live one is `sigmaFrom`.
- `n − 1` is only the unbiased correction for *independent* samples. Fixes at 1 Hz are
  correlated over minutes, so the real correction is `n_eff / (n_eff − 1)` for an `n_eff`
  nobody has measured yet. Switching divisors would swap one known bias for an unknown one.
- At the 300-fix floor the two forms differ by 0.17%, which is below anything a re-survey
  can resolve. Correlation is the larger bias, and duration is what controls it, which is
  why the page still asks for ten minutes.
- The choice is reversible without loss. `fix_count` is stored beside `sigma_m`, so the
  `n − 1` form is exactly `sigma_m * sqrt(fix_count / (fix_count - 1))` for every row ever
  written. That is also why it has no column of its own.

The 300 should be revisited once FG-39's runs show the GPS correlation time.
`apps/survey/test/placement.test.ts` pins the floor, the enums, the column list and this
section's deviation count against the migration text (doc 08 Invariant C).

## Verification

`db/verify.sh` is a test of the migrations, not of our code. It applies up, asserts the
tables and that the constraints actually *reject* bad rows, applies down, asserts nothing
is left behind, then applies up again — because a down that cannot be followed by an up is
not reversible, only destructive. For 002 it also pushes a synthetic placement file through
`ingest.ts` into the real database, re-surveys the same agent, and checks that the re-survey
neither moved the agent nor could be ingested twice.

Last run 2026-11-12 against `postgis/postgis:16-3.4`: **14 assertions, all pass.** That
covers 001 only. The 002 assertions were added on 2026-11-14 with Docker not running, so
they have **not yet run against PostGIS**. They were checked against a local Postgres 15
with PostGIS stubbed out, which exercises the DDL, the constraints, the view and the ingest
SQL but not real geography.

## Two traps already hit, so nobody hits them twice

**The healthcheck must force TCP.** During `initdb` the postgres entrypoint runs a
bootstrap server with `listen_addresses=''` — unix socket only. A plain `pg_isready`
connects over that socket and reports **healthy while the database is still being built**.
`docker compose up --wait` then returns, the migration connects mid-init, and its
`create extension if not exists postgis` races the image's own `10_postgis.sh`. The loser
gets `duplicate key value violates unique constraint "pg_extension_name_index"`, which
fails the init script and kills the container with exit 3. `pg_isready -h 127.0.0.1`
cannot pass until the real server is listening.

**The image is amd64-only.** The PostGIS project publishes no arm64 for any tag as of
2026-11-12 (checked `16-3.4`, `16-3.5`, `17-3.5`, `17-master`). `platform: linux/amd64` is
pinned explicitly so both machines get the same image rather than one silently resolving
differently. On Apple Silicon this means Rosetta emulation — fine for synthetic walks, and
worth revisiting if phase 3 ever needs real query performance.
