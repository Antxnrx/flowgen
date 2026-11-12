# Database — phase 1

The six tables the simulator writes into. Spec is
[05-data-model-and-contracts.md](../docs/05-data-model-and-contracts.md) §Tables, with
`earcon_event` from [06](../docs/06-ambient-presence-and-earcons.md) §Schema addition and
`agent_bubble`'s defaults from [02](../docs/02-bubble-attachment-spec.md) §Parameters.

## Running it

```bash
npm run db:up        # postgis on localhost:55432
npm run db:migrate   # apply 001_phase1.up.sql
npm run db:verify    # up, assert, down, assert, up again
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

## Verification

`db/verify.sh` is a test of the migration, not of our code. It applies up, asserts the
tables and that the constraints actually *reject* bad rows, applies down, asserts nothing
is left behind, then applies up again — because a down that cannot be followed by an up is
not reversible, only destructive.

Last run 2026-11-12 against `postgis/postgis:16-3.4`: **14 assertions, all pass.**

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
