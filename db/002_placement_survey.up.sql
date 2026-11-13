-- 002_placement_survey.up.sql — where an agent's coordinate came from, and how well we know it
--
-- Spec: docs/05-data-model-and-contracts.md §Provenance (the placement_survey sketch)
--       docs/02-bubble-attachment-spec.md §Getting σ                (what sigma_m is)
-- Ticket: FG-30. Requires 001_phase1.up.sql (agent, session, fix).
--
-- A placement survey is the FG-39 gesture plus "press save": stand at a point, hold
-- still, log fixes, store the centroid AND the scatter. The scatter is the prize —
-- a coordinate sourced from a map would have arrived with no uncertainty attached,
-- and doc 02's whole design needs one. Never from Google Maps: doc 05 §Provenance.
--
-- Seven deviations from doc 05's published sketch, each deliberate (db/README.md
-- §Migration 002):
--   1. agent_id is NOT the primary key. FG-30 requires re-survey of a point to be
--      supported and comparable; with agent_id as PK the second survey of an agent
--      is a key conflict. Each survey has its own id, many per agent.
--   2. The fix floor is 300 for gps_average, not 8. 8 is sigmaFrom's floor for a
--      live running estimate, where the n vs n-1 divisor moves sigma by 7%. At 300
--      it moves it by 0.17%, so the stored number stops depending on that choice.
--   3. fix_count and sigma_m are NULLABLE, required only for gps_average. Doc 05
--      publishes them not-null with fix_count >= 8 beside a method enum containing
--      map_pick — which has no fixes, so the sketch rejects every map_pick row.
--   4. The centroid is stored per survey. Without it two surveys of one point can
--      be compared only by sigma, never by where each put the point.
--   5. Conditions: ended_at, tz, environment, sky, operator, device. FG-30 asks
--      for operator, time of day and sky; time of day needs the zone it was in.
--   6. session_id links the raw fixes, which live in `fix` with source = 'live'.
--      As with FG-39: the fixes are the measurement and the summary is a cache.
--   7. axis_ratio, d90_over_sigma, accuracy_median_m: doc 02 falsification tests 2
--      and 7, per placement. An anchor whose scatter is an ellipse has a sigma that
--      is not one number, and that is worth knowing about the anchor specifically.
--
-- Deliberately NOT stored: the n-1 form of sigma. It is exactly
-- sigma_m * sqrt(fix_count / (fix_count - 1)), so a column would be a second copy of
-- a value already here.

begin;

create table placement_survey (
  id                 uuid primary key,              -- minted on the phone at Start
  agent_id           uuid not null references agent(id) on delete cascade,
  method             text not null check (method in ('gps_average', 'map_pick', 'imported')),

  -- who. No FK: `account` arrives with phase 3's migration 003, as for session.account_id.
  surveyed_by        uuid not null,
  operator           text null,                     -- a human-readable name for surveyed_by

  -- when. surveyed_at is when the hold BEGAN; doc 05's name, kept.
  surveyed_at        timestamptz not null,
  ended_at           timestamptz null,
  tz                 text null,                     -- IANA zone, so local time of day survives

  -- under what sky
  environment        text null check (environment in
                       ('open_sky', 'tree_cover', 'urban_canyon', 'indoor')),
  sky                text null check (sky in
                       ('clear', 'partly_cloudy', 'overcast', 'rain')),
  device             text null,                     -- user agent; the receiver is part of sigma

  -- what it found
  centroid           geography(Point, 4326) not null,
  session_id         uuid null references session(id),
  fix_count          int  null check (fix_count is null or fix_count >= 8),  -- doc 05's floor
  sigma_m            real null check (sigma_m is null or sigma_m >= 0),     -- doc 02 sigmaFrom, n divisor
  axis_ratio         real null check (axis_ratio is null or axis_ratio >= 1),
  d90_over_sigma     real null check (d90_over_sigma is null or d90_over_sigma >= 0),
  accuracy_median_m  real null check (accuracy_median_m is null or accuracy_median_m >= 0),

  created_at         timestamptz not null default now(),

  check (ended_at is null or ended_at >= surveyed_at),

  -- A gps_average is evidence, so it must carry all of its evidence. The other two
  -- methods are hints and may carry none of it. Deviations 2, 3 and 5.
  constraint placement_survey_gps_average_complete check (
    method <> 'gps_average' or (
          session_id is not null
      and fix_count >= 300
      and sigma_m is not null
      and axis_ratio is not null
      and d90_over_sigma is not null
      and ended_at is not null
      and tz is not null
      and environment is not null
      and sky is not null
    )
  )
);
create index placement_survey_agent_idx on placement_survey (agent_id, surveyed_at);

-- ---------------------------------------------------------------------------
-- Every survey beside the anchor it is a survey of. The comparison FG-30 requires,
-- as a query rather than as something re-derived in each consumer.
--
-- Deliberately carries no "consistent" verdict. The rule for whether a displacement
-- is noise lives once, in apps/survey/survey-math.js compareSurveys(), and a second
-- copy here would be a second definition of the same judgement.
-- ---------------------------------------------------------------------------
create view placement_survey_drift as
select
  s.id,
  s.agent_id,
  s.method,
  s.surveyed_by,
  s.operator,
  s.surveyed_at,
  s.tz,
  extract(hour from s.surveyed_at at time zone s.tz) as local_hour,
  s.environment,
  s.sky,
  s.fix_count,
  s.sigma_m,
  s.axis_ratio,
  ST_Distance(s.centroid, a.location)                as from_anchor_m,
  a.radius_m
from placement_survey s
join agent a on a.id = s.agent_id;

commit;
