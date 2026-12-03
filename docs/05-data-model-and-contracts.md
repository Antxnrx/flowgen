# 05 — Data Model and Contracts

## Motive

Docs 01–04 settled *what* FlowGen is. None of them says what a row looks like, so no code can
be written against them. This document is the contract: schemas, the agent bundle format, the
pool envelope, and where coordinates come from.

It is scoped deliberately to **the three build phases Anton named** and no further:

1. Bubble simulator against a virtual box containing an agent.
2. Actually talking to an agent.
3. One agent in a real geographical area, observed in the field.

Anything that only matters at venue scale — self-serve authoring, moderation queues,
multi-tenant billing — is **out of scope here on purpose.** Writing it now would be inventing
requirements. What is in scope is making sure phase 1's schema does not have to be thrown away
at phase 3.

Status: **contract proposal. Phase 1 is implementable from this document.**

---

## Graphs

### G1 — The three phases need three slices of the same schema

Build the whole shape, populate it in thirds.

```mermaid
flowchart TD
    A["Phase 1 - simulator"] --> B["agent, bubble params, fix, session"]
    B --> C["No audio, no network, no account"]
    D["Phase 2 - talking"] --> E["adds turn, pool_entry, action"]
    E --> F["Still one agent, still local"]
    G["Phase 3 - real geography"] --> H["adds venue, placement survey, geofence set"]
    H --> I["Adds account and sync"]
    C --> E
    F --> H
```

The rule that keeps this honest: **phase 1 writes real rows into the real tables**, with the
later columns nullable. A simulator that invents its own toy types teaches you nothing about
phase 3.

### G2 — Where the trust boundary sits in the data

Doc 04 established the personal agent as the only trusted component. That is a *schema*
statement, not a prose one.

```
   writes                                     reads
   ──────                                     ─────
   personal agent  ──►  pool_entry  ◄──────── personal agent only
                            ▲
                            │ validated structured intent
                            │
   venue agent  ────────────┘  (never writes directly, never reads)

   venue agent  ──►  agent_bundle  (read-only, signed, immutable once published)
   user speech  ──►  turn          (own session only, never crosses a session)
```

Expressed as constraints rather than conventions:

- `pool_entry` has **no insert path** except through the personal agent's validator.
- `pool_entry.source_agent_id` is recorded, and `tainted` is set on anything agent-originated.
- There is no column anywhere that holds **agent-authored free text destined for a prompt.**
  Doc 03 G3's injection finding becomes unenforceable the moment one exists.

### G3 — Coordinate provenance decides what is legal to store

This is the one place where the obvious source is the wrong one.

```mermaid
flowchart TD
    A["Need: permanent agent coordinates"] --> B{"Source"}
    B -- "Google Maps" --> C["Prohibited three ways"]
    C --> D["No use with a non-Google map, and we render MapLibre"]
    C --> E["Lat or lon cacheable 30 days, then must delete"]
    C --> F["No independent or derivative dataset"]
    B -- "OpenStreetMap" --> G["ODbL, usable, share-alike on derived databases"]
    B -- "Our own GPS survey" --> H["No licence, no ToS, no expiry"]
    H --> I["And it yields a per-placement sigma estimate"]
```

**Our own survey is the only source that is clean and the only one that produces data doc 02
can use.** Detail in §Provenance.

---

## Summary

### Tables

| Table | Phase | Purpose | Notes |
| --- | --- | --- | --- |
| `agent` | 1 | An agent and its anchor | `location geography(Point,4326)`, `radius_m`, GiST index |
| `agent_bubble` | 1 | Per-agent tunables | Overrides the doc 02 defaults; lets the simulator sweep |
| `fix` | 1 | A position reading | `lat, lon, accuracy_m, speed_mps, t`, plus `source` = live \| replay \| synthetic, plus `steps_since_prev` — doc 02's G1 and G5 both read a step count and there is nowhere else to carry it |
| `attach_event` | 1 | State transitions | The telemetry doc 02 asks for. Append-only. Tunables ride as a `jsonb` snapshot, not as eleven columns |
| `earcon_event` | 1 | Proximity chimes, **including suppressed ones** | Schema and reasoning in [06](06-ambient-presence-and-earcons.md) §Schema addition |
| `session` | 1 | One visit | Opens at QR scan or simulator start, closes on exit |
| `turn` | 2 | One exchange | `role`, `text`, `route` = template \| local \| cloud, latency columns |
| `pool_entry` | 2 | The context pool | Structured only. See §Pool envelope |
| `action` | 2 | The user-visible board | Doc 04's "actions mapped". `status` = open \| done \| abandoned |
| `venue` | 3 | A bounded venue | `perimeter geography(Polygon,4326)`, `entrance geography(Point,4326)` |
| `placement_survey` | 3 | Provenance of a coordinate | Who surveyed, when, how many fixes, resulting σ |
| `account` | 3 | A user | **Opaque ID as PK. Never phone number** — doc 04 §One human rule 2 |

### Contracts

| Contract | Shape | Where it is consumed |
| --- | --- | --- |
| Agent bundle | Signed tar: `manifest.json`, `persona.md`, `knowledge/*.md`, `tools.json`, `tiles.pmtiles` | Downloaded at QR scan, interpreted by the local model |
| Pool envelope | Fixed-key JSON, enums and IDs only, no prose | Personal agent → venue agent projection |
| Structured intent | `{ kind, topic, ref, confidence }` | Venue agent → personal agent, validated before insert |
| Tool manifest | Per tool: `id`, `url`, `schema`, **`offline` (required)** | Venue endpoints, doc 04 §Offline versus live |
| Attach telemetry | One row per transition, 11 tunables + thermal | Tuning doc 02's `(tune)` values against the field |

---

## Detail

### Phase 1 is implementable from here

The simulator needs **six** tables and no network. A `fix` row with `source = 'synthetic'` is how
the virtual box gets driven; `source = 'replay'` is how a recorded walk gets re-run; and
`source = 'live'` is phase 3. **Same table, same code path, one column different.** That is
what makes the simulator worth building rather than a throwaway.

> **Corrected 2026-11-12, while implementing `FG-14`.** This paragraph said *five* and the
> §Tables list above it marks *six* as phase 1. The sixth is `session`, and it is not
> optional: `earcon_event.session_id references session(id)`, so the five-table version
> does not run. The error entered when doc 06 added `earcon_event` and this sentence was
> never updated — `FG-14` then inherited it in both its title and its Done-when list.
> **The authoritative schema is now [`db/001_phase1.up.sql`](../db/001_phase1.up.sql)**, which
> has been applied and reversed against PostGIS. The SQL below is kept as the published
> shape; [`db/README.md`](../db/README.md) §Deviations lists the five places it differs and why.

```sql
create table agent (
  id            uuid primary key,
  venue_id      uuid null,                           -- null until phase 3, see note
  name          text not null,
  location      geography(Point,4326) not null,
  radius_m      real not null check (radius_m > 0),
  created_at    timestamptz not null default now()
);
create index agent_location_gix on agent using gist (location);

create table agent_bubble (                            -- doc 02's 11 tunables
  agent_id      uuid primary key references agent(id),
  floor_ratio   real not null default 2.15,
  z_attach      real not null default 1.28,
  exit_ratio    real not null default 1.6,
  dwell_ms      int  not null default 2500,
  exit_ms       int  not null default 5000,
  cooldown_ms   int  not null default 20000,
  v_attach_mps  real not null default 1.0,
  steps_break   int  not null default 8
);
```

Defaults match doc 02's table exactly, so the simulator starts at the documented hypothesis and
every deviation is a deliberate, recorded sweep.

**`venue_id` carries no foreign key in migration 001.** `venue` is a phase-3 table, so
`references venue(id)` makes the phase-1 migration unrunnable — the column keeps the shape
right and the constraint arrives with `venue` in migration 003. The same applies to
`session.venue_id` and `session.account_id`.

**The shipped `agent_bubble` has five more columns than the block above.** `sigma_fallback_div`
(2.45), `sigma_max_m` (50), `tick_hz_active` (1.0) and `tick_hz_idle` (0.2) are all read as
hard-coded constants in doc 02's reference implementation, which defeats the stated purpose of
this table — a tunable you cannot sweep is not a tunable. `notify_threshold` (0.35) joins them
from doc 06, because sweeping it is `FG-33`'s entire job.

### Provenance: do not source coordinates from Google Maps

Anton's plan was "map it via Google Maps or any other better/free source." The second half is
right and the first half is a licensing problem, on three independent counts:

| Google Maps Platform restriction | Why it bites us |
| --- | --- |
| No use of Maps content with or near a **non-Google map** | Doc 03 picked MapLibre Native. Rendering our own map while sourcing coordinates from Google breaches this directly |
| Lat/lon may be cached **30 days**, then must be deleted | Agent anchors are permanent by definition. A 30-day expiry is incompatible |
| No building **independent or derivative datasets** | A table of surveyed agent coordinates is exactly an independent dataset |

The free alternatives, in order of preference:

1. **Survey it ourselves, with our own app.** Walk to the spot, hold still, average N fixes,
   store the centroid *and* the scatter. No licence, no ToS, no expiry — and it is the only
   option that yields a **per-placement σ**, which doc 02's `sigmaFrom` can anchor against
   instead of a platform accuracy label that doc 02 §"Getting σ" showed lies by ~1.6×. It also
   dogfoods the bubble code before any user sees it.
2. **OpenStreetMap / Overture**, for the venue perimeter and base tiles. ODbL; share-alike
   attaches to derived *databases*, so take advice before redistributing anything derived.
   Fine for tiles, which doc 03 already assumed.

**Recommendation: build the survey tool as part of phase 3.** It is a small screen — a map, a
crosshair, a "hold still" progress ring, a fix counter — and it is the first genuinely
user-facing UI in the project.

```sql
create table placement_survey (
  agent_id      uuid primary key references agent(id),
  surveyed_by   uuid not null,
  surveyed_at   timestamptz not null,
  fix_count     int  not null check (fix_count >= 8),   -- doc 02 sigmaFrom floor
  sigma_m       real not null,
  method        text not null check (method in ('gps_average','map_pick','imported'))
);
```

`method` exists so a coordinate's quality is never guessed. A `map_pick` is a hint; a
`gps_average` with 30 fixes is evidence. The bubble code is allowed to treat them differently.

> **Implemented 2026-11-14 by `FG-30`, with seven deviations.** The authoritative schema is
> [`db/002_placement_survey.up.sql`](../db/002_placement_survey.up.sql); the sketch above is
> kept as the published shape. Its three largest problems: `agent_id` as primary key makes
> re-survey a key conflict, `fix_count >= 8` not-null rejects every `map_pick` (which has no
> fixes), and 8 is too few for the one σ an anchor carries for life, so `gps_average` now
> needs 300. A "`gps_average` with 30 fixes" in the paragraph above would be refused. All
> seven, with reasons, are in [`db/README.md`](../db/README.md) §Migration 002.

### Pool envelope: the schema *is* the security control

Doc 03 established that agent-to-agent prose is an injection vector a 1–2B model cannot defend
against, and doc 04 moved the boundary to the personal agent. In the schema that means
`pool_entry` is closed to free text by construction:

```sql
create table pool_entry (
  id              bigserial primary key,
  session_id      uuid not null references session(id),
  seq             int  not null,
  kind            text not null check (kind in
                    ('topic_seen','question_open','question_answered',
                     'preference','transaction','navigation_goal')),
  topic_id        text null,          -- enum from the bundle's topic list
  ref_id          text null,          -- an ID within the bundle, never prose
  source          text not null check (source in ('personal_agent','venue_agent','user')),
  source_agent_id uuid null,
  tainted         boolean not null default false,
  created_at      timestamptz not null default now(),
  unique (session_id, seq)
);
```

There is no `text` column for content, and that absence is the control. `topic_id` and `ref_id`
resolve against the bundle's own declared lists client-side, so an agent can only reference
things it already shipped. **A migration that adds a prose column to this table silently
deletes doc 03's security model** — worth a comment in the migration itself.

### Agent bundle: signed, immutable, leased

```json
{
  "bundle_version": 1,
  "agent_id": "…", "venue_id": "…",
  "location": { "lat": 0, "lon": 0, "radius_m": 8 },
  "topics": ["main_stage", "coffee", "toilets"],
  "refs": { "main_stage": "stage.md" },
  "tools": [
    { "id": "stage_schedule", "url": "https://…", "schema": "…",
      "offline": { "mode": "stale_ok", "max_age_s": 3600 } }
  ],
  "lease_expires_at": "2026-11-12T23:59:59Z",
  "signature": "…"
}
```

Three properties doc 04 implied and this makes explicit. **Immutable once published** — a
change is a new `bundle_version`, so a cached bundle is never ambiguous. **Leased**, which is
how doc 04's "the agents aren't forever open" is enforced mechanically rather than by policy.
And **`offline` is a required key per tool** — a venue cannot ship an endpoint without declaring
what happens when it is unreachable.

### What phase 3 adds, and the bug to avoid

Doc 04 flagged it and it belongs in the schema, not the prose: every queued operation carries
**immutable tenant metadata**. A persistent queue that records an action during a Tenant A
session and replays it against Tenant B's endpoint on reconnect is a documented multi-tenant
failure mode, and this product visits many venues in one day.

```sql
create table sync_queue (
  id          bigserial primary key,
  venue_id    uuid not null,        -- captured at enqueue, never recomputed
  tool_id     text not null,
  payload     jsonb not null,
  attempts    int not null default 0,
  next_try_at timestamptz not null
);
```

`venue_id` is written at enqueue time and never derived from current state at drain time. That
single rule is the whole defence.

---

## Open questions

| Question | Why it is still open | Who decides |
| --- | --- | --- |
| Does the personal agent's pool live only on-device, or sync? | Doc 04 G4 tier 2 is on-device and user-deletable. Sync implies server copies and a DPDP erasure path | Anton |
| SQLite on device, Postgres on server, or Postgres-only? | Phase 1 needs neither. Phase 2 needs local persistence. PostGIS functions used in `attach-core` must have a SQLite equivalent or be done in TS | Decide at phase 2 |
| Who signs bundles, and where does the key live? | Signing is load-bearing per doc 04, but key management is a venue-scale concern deliberately out of scope here | Defer to phase 3+ |
| Is `fix` worth storing at 1 Hz for a 2-hour walk? | 7,200 rows per visit per user. Fine locally, expensive to sync. Probably store transitions plus a decimated track | Decide at phase 3 |

---

## Sources

- [Google Maps Platform Service Specific Terms — non-Google map restriction, 30-day caching](https://cloud.google.com/maps-platform/terms/maps-service-terms)
- [Google Maps Platform Terms of Service — no derivative datasets](https://cloud.google.com/maps-platform/terms)
- [PostGIS geography type and ST_DWithin](https://postgis.net/docs/ST_DWithin.html)
- [Offline-first architecture — persistent operation queues](https://developer.android.com/topic/architecture/data-layer/offline-first)
- [Multi-tenant offline queues must carry immutable tenant metadata](https://lmagarati.medium.com/designing-multi-tenant-mobile-platforms-beyond-the-single-product-sandbox-358878834e8a)
