#!/usr/bin/env bash
# Verifies FG-14's "Done when" against a real database.
#
# Not a test of our code — a test of the migration. It runs up, asserts the six tables
# and their constraints actually exist and actually reject bad rows, runs down, and
# asserts nothing is left behind. Then runs up again, because a down-migration that
# cannot be followed by an up is not reversible, only destructive.
#
# Usage: db/verify.sh

set -euo pipefail

DC="docker compose -f db/docker-compose.yml"
PSQL="$DC exec -T db psql -U flowgen -d flowgen -v ON_ERROR_STOP=1 -q"

pass() { printf '  \033[32mPASS\033[0m  %s\n' "$1"; }
fail() { printf '  \033[31mFAIL\033[0m  %s\n' "$1"; exit 1; }

# Asserts a statement is REJECTED by the database.
rejects() {
  local label="$1" sql="$2"
  if echo "$sql" | $PSQL >/dev/null 2>&1; then
    fail "$label — statement was accepted, expected rejection"
  else
    pass "$label"
  fi
}

echo "==> starting postgis"
$DC up -d --wait

echo
echo "==> up"
$PSQL < db/001_phase1.up.sql
pass "001_phase1.up.sql applied"

echo
echo "==> schema assertions"

count=$($PSQL -t -A -c "select count(*) from information_schema.tables
  where table_schema='public' and table_name in
  ('session','agent','agent_bubble','fix','attach_event','earcon_event');")
[ "$count" = "6" ] && pass "all six phase-1 tables exist" \
                   || fail "expected 6 tables, found $count"

gix=$($PSQL -t -A -c "select count(*) from pg_indexes
  where tablename='agent' and indexdef ilike '%gist%';")
[ "$gix" = "1" ] && pass "agent.location has a GiST index" \
                 || fail "expected a GiST index on agent, found $gix"

geo=$($PSQL -t -A -c "select udt_name from information_schema.columns
  where table_name='agent' and column_name='location';")
[ "$geo" = "geography" ] && pass "agent.location is geography(Point,4326)" \
                         || fail "expected geography, found '$geo'"

echo
echo "==> doc 02 §Parameters defaults"
$PSQL -c "insert into agent (id, name, location, radius_m) values
  ('11111111-1111-1111-1111-111111111111', 'probe',
   ST_SetSRID(ST_MakePoint(72.8777, 19.0760), 4326)::geography, 8.0);"
$PSQL -c "insert into agent_bubble (agent_id) values
  ('11111111-1111-1111-1111-111111111111');"

defaults=$($PSQL -t -A -c "select floor_ratio, exit_ratio, dwell_ms, exit_ms,
  cooldown_ms, v_attach_mps, steps_break, sigma_fallback_div, sigma_max_m,
  tick_hz_active, tick_hz_idle, notify_threshold from agent_bubble;")
expected="2.15|1.6|2500|5000|20000|1|8|2.45|50|1|0.2|0.35"
[ "$defaults" = "$expected" ] && pass "all 12 tunables default to the documented values" \
  || fail "defaults drifted from doc 02 §Parameters
          expected $expected
          got      $defaults"

# z_attach was dropped by FG-16 — see db/README.md §Deviations 4. Assert it is really
# gone, because a leftover column with a default is exactly the kind of thing that keeps
# working and keeps meaning nothing.
gone=$($PSQL -t -A -c "select count(*) from information_schema.columns
  where table_name = 'agent_bubble' and column_name = 'z_attach';")
[ "$gone" = "0" ] && pass "z_attach is gone, as FG-16 requires" \
  || fail "agent_bubble still has z_attach, which nothing reads"

echo
echo "==> constraints actually bite"
$PSQL -c "insert into session (id, source) values
  ('22222222-2222-2222-2222-222222222222', 'synthetic');"

for src in synthetic replay live; do
  $PSQL -c "insert into fix (session_id, t, lat, lon, accuracy_m, source)
    values ('22222222-2222-2222-2222-222222222222', now(), 19.076, 72.8777, 4.0, '$src');"
done
pass "fix.source accepts all three of synthetic | replay | live"

rejects "fix.source rejects an unknown source" \
  "insert into fix (session_id, t, lat, lon, accuracy_m, source) values
   ('22222222-2222-2222-2222-222222222222', now(), 19.076, 72.8777, 4.0, 'guessed');"

rejects "agent.radius_m rejects a non-positive radius" \
  "insert into agent (id, name, location, radius_m) values
   ('33333333-3333-3333-3333-333333333333', 'bad',
    ST_SetSRID(ST_MakePoint(72.8777,19.0760),4326)::geography, 0);"

rejects "attach_event rejects a self-transition" \
  "insert into attach_event (session_id, agent_id, from_state, to_state, d_m, r_m,
     sigma_m, p_containment, mode, tunables) values
   ('22222222-2222-2222-2222-222222222222','11111111-1111-1111-1111-111111111111',
    'attached','attached', 3, 8, 2, 0.9, 'auto', '{}'::jsonb);"

rejects "attach_event rejects an unknown state" \
  "insert into attach_event (session_id, agent_id, from_state, to_state, d_m, r_m,
     sigma_m, p_containment, mode, tunables) values
   ('22222222-2222-2222-2222-222222222222','11111111-1111-1111-1111-111111111111',
    'idle','hovering', 3, 8, 2, 0.9, 'auto', '{}'::jsonb);"

rejects "earcon_event rejects an unknown suppression reason" \
  "insert into earcon_event (session_id, agent_id, p_containment, sigma_m, suppressed_by)
   values ('22222222-2222-2222-2222-222222222222',
           '11111111-1111-1111-1111-111111111111', 0.4, 2.0, 'because_i_said_so');"

for reason in cooldown rearm greeted ignored budget quiet_mode; do
  $PSQL -c "insert into earcon_event (session_id, agent_id, p_containment, sigma_m,
    suppressed_by) values ('22222222-2222-2222-2222-222222222222',
    '11111111-1111-1111-1111-111111111111', 0.4, 2.0, '$reason');"
done
pass "earcon_event accepts all six suppression reasons"

suppressed=$($PSQL -t -A -c "select count(*) from earcon_event where suppressed_by is not null;")
[ "$suppressed" = "6" ] && pass "suppressed candidates are stored, not discarded" \
                        || fail "expected 6 suppressed rows, found $suppressed"

echo
echo "==> down"
$PSQL < db/001_phase1.down.sql
left=$($PSQL -t -A -c "select count(*) from information_schema.tables
  where table_schema='public' and table_name in
  ('session','agent','agent_bubble','fix','attach_event','earcon_event');")
[ "$left" = "0" ] && pass "down removed all six tables" \
                  || fail "down left $left tables behind"

postgis_alive=$($PSQL -t -A -c "select count(*) from pg_extension where extname='postgis';")
[ "$postgis_alive" = "1" ] && pass "down left the postgis extension in place" \
                           || fail "down dropped postgis — it must not"

echo
echo "==> up again (reversible, not merely destructive)"
$PSQL < db/001_phase1.up.sql
again=$($PSQL -t -A -c "select count(*) from information_schema.tables
  where table_schema='public' and table_name in
  ('session','agent','agent_bubble','fix','attach_event','earcon_event');")
[ "$again" = "6" ] && pass "up applies cleanly after down" \
                   || fail "re-applying up produced $again tables"

$PSQL < db/001_phase1.down.sql
echo
printf '\033[32mALL PASS\033[0m — FG-14 Done-when verified against postgis:16-3.4\n'
