-- 001_phase1.up.sql — the phase-1 tables
--
-- Spec: docs/05-data-model-and-contracts.md §Tables, §Phase 1 is implementable from here
--       docs/06-ambient-presence-and-earcons.md §Schema addition  (earcon_event)
--       docs/02-bubble-attachment-spec.md §Parameters             (agent_bubble defaults)
--
-- The rule this migration enforces, from FG-14: phase 1 writes REAL rows into the REAL
-- tables. Later phases' columns are nullable rather than absent. `fix.source` carries
-- synthetic | replay | live from day one — same table, same code path, one column
-- different. A simulator with its own toy types teaches nothing about phase 3.
--
-- Four deviations from doc 05's published SQL, each deliberate and each needing to be
-- written back into the doc (see db/README.md §Deviations):
--   1. SIX tables, not five. Doc 05's prose says five; its own §Tables lists six as
--      phase 1, and earcon_event FKs to session, so session is not optional.
--   2. agent.venue_id drops its foreign key. `venue` is a phase-3 table, so doc 05's
--      `references venue(id)` makes this migration unrunnable as published.
--   3. agent_bubble gains five columns. Doc 05 ships eight; FG-14 asks for doc 02's
--      eleven tunables. Four of the five are read as hard-coded constants in doc 02's
--      reference implementation, which defeats the table's stated purpose; the fifth,
--      notify_threshold, comes from doc 06 because sweeping it is FG-33's whole job.
--   4. agent_bubble DROPS z_attach, which doc 05 publishes. FG-16 replaced doc 02's
--      far-field distance gates with containment thresholds, and Z90 is not a parameter
--      of either — it now survives only in attach-core/src/margin.ts, which exists to
--      measure the superseded forms. A per-agent column nothing reads is worse than no
--      column: someone tunes it, nothing happens, and the schema has told a lie. Net
--      with deviation 3, agent_bubble carries TWELVE tunables.

begin;

create extension if not exists postgis;

-- ---------------------------------------------------------------------------
-- session — one visit. Opens at QR scan (phase 3) or simulator start (phase 1).
-- ---------------------------------------------------------------------------
create table session (
  id            uuid primary key,
  source        text not null check (source in ('synthetic', 'replay', 'live')),
  label         text null,                   -- human name for a simulator run
  started_at    timestamptz not null default now(),
  ended_at      timestamptz null,

  -- phase 3. No FK: venue and account do not exist until migration 003.
  venue_id      uuid null,
  account_id    uuid null,

  check (ended_at is null or ended_at >= started_at)
);

-- ---------------------------------------------------------------------------
-- agent — an agent and its anchor.
-- ---------------------------------------------------------------------------
create table agent (
  id            uuid primary key,
  name          text not null,
  location      geography(Point, 4326) not null,
  radius_m      real not null check (radius_m > 0),
  created_at    timestamptz not null default now(),

  -- phase 3. No FK, per deviation 2 above.
  venue_id      uuid null
);
create index agent_location_gix on agent using gist (location);

-- ---------------------------------------------------------------------------
-- agent_bubble — doc 02's tunables, per agent, so the simulator can sweep them.
-- Defaults match 02 §Parameters exactly: the simulator starts at the documented
-- hypothesis and every deviation is a deliberate, recorded sweep.
-- ---------------------------------------------------------------------------
create table agent_bubble (
  agent_id           uuid primary key references agent(id) on delete cascade,

  -- published in doc 05, less z_attach — see deviation 4 in the header
  floor_ratio        real not null default 2.15,    -- R >= 2.15 sigma, 90% at centre
  exit_ratio         real not null default 1.6,     -- handover hysteresis, and now the
                                                    -- ONLY hysteresis: a dead band made
                                                    -- of confidence alone collapses to
                                                    -- nothing as sigma shrinks (02 G3)
  dwell_ms           int  not null default 2500,    -- attach dwell        (tune)
  exit_ms            int  not null default 5000,    -- break dwell         (tune)
  cooldown_ms        int  not null default 20000,   -- re-attach suppression (tune)
  v_attach_mps       real not null default 1.0,     -- attach speed gate   (tune)
  steps_break        int  not null default 8,       -- break step floor    (tune)

  -- deviation 3: constants hard-coded in doc 02's reference implementation
  sigma_fallback_div real not null default 2.45,    -- accuracy / 2.45, W3C 95% 2-D
  sigma_max_m        real not null default 50.0,    -- above this, mode = unavailable
  tick_hz_active     real not null default 1.0,
  tick_hz_idle       real not null default 0.2,

  -- 06 §Trigger and delivery. Here rather than in its own table because it is a
  -- per-agent bubble property and sweeping it is FG-33's whole job.
  notify_threshold   real not null default 0.35 check (notify_threshold between 0 and 1)
);

-- ---------------------------------------------------------------------------
-- fix — one position reading. The simulator's input and phase 3's input, same shape.
-- ---------------------------------------------------------------------------
create table fix (
  id                bigserial primary key,
  session_id        uuid not null references session(id) on delete cascade,
  t                 timestamptz not null,
  lat               double precision not null check (lat between -90 and 90),
  lon               double precision not null check (lon between -180 and 180),
  accuracy_m        real not null check (accuracy_m >= 0),
  speed_mps         real null check (speed_mps is null or speed_mps >= 0),
  source            text not null check (source in ('synthetic', 'replay', 'live')),

  -- Required by 02 G1 (stationary freeze) and G5 (break gate needs >= 8 steps).
  -- There is nowhere else to carry it, and without it a stored track cannot be
  -- replayed through the same gates — which breaks FG-20 by construction.
  steps_since_prev  int not null default 0 check (steps_since_prev >= 0)
);
create index fix_session_t_idx on fix (session_id, t);

-- ---------------------------------------------------------------------------
-- attach_event — state transitions. Append-only. The telemetry 02 asks for.
-- ---------------------------------------------------------------------------
create table attach_event (
  id             bigserial primary key,
  session_id     uuid not null references session(id) on delete cascade,
  agent_id       uuid not null references agent(id),
  at             timestamptz not null default now(),

  from_state     text not null check (from_state in
                   ('idle', 'pulling', 'attached', 'stretching', 'cooldown')),
  to_state       text not null check (to_state in
                   ('idle', 'pulling', 'attached', 'stretching', 'cooldown')),
  gate           text null check (gate in
                   ('G0', 'G1', 'G2', 'G3', 'G4', 'G5', 'G6')),

  -- the conditions in force at the transition. sigma is not reconstructible later:
  -- 02 derives it from a rolling window of stationary fixes that no longer exists.
  d_m            real not null,
  r_m            real not null,
  sigma_m        real not null,
  p_containment  real not null check (p_containment between 0 and 1),
  speed_mps      real null,
  mode           text not null check (mode in ('auto', 'picker', 'unavailable')),

  -- Doc 05 §Contracts says "11 tunables + thermal"; it is TWELVE tunables + thermal as of
  -- deviation 3/4 above, and doc 05 has not caught up. A jsonb snapshot rather than twelve
  -- more columns because the tunable SET is itself under test during phase 1 — doc 02
  -- marks seven of them (tune) — and a schema migration per tuning change is friction
  -- exactly where we want none. Numbers only, never prose: 03 §Security.
  tunables       jsonb not null,
  thermal_state  text null check (thermal_state in
                   ('nominal', 'fair', 'serious', 'critical')),

  check (from_state <> to_state)
);
create index attach_event_session_at_idx on attach_event (session_id, at);

-- ---------------------------------------------------------------------------
-- earcon_event — proximity chimes, INCLUDING suppressed ones.
-- Verbatim from 06 §Schema addition. Suppressed candidates are written too: the
-- interesting question about a suppression policy is always what it swallowed.
-- ---------------------------------------------------------------------------
create table earcon_event (
  id            bigserial primary key,
  session_id    uuid not null references session(id) on delete cascade,
  agent_id      uuid not null references agent(id),
  fired_at      timestamptz not null default now(),
  p_containment real not null,                  -- the value that cleared the threshold
  sigma_m       real not null,                  -- so a miss can be explained later
  suppressed_by text null check (suppressed_by in
                  ('cooldown', 'rearm', 'greeted', 'ignored', 'budget', 'quiet_mode')),
  outcome       text null check (outcome in ('attached', 'approached', 'ignored', 'exited'))
);
create index earcon_event_session_idx on earcon_event (session_id, fired_at);

commit;
