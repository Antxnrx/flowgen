import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ENVIRONMENTS,
  PLACEMENT_MIN_FIXES,
  PLACEMENT_SCHEMA,
  RAYLEIGH_D90,
  SIDEREAL_DAY_S,
  SKIES,
  compareSurveys,
  metresPerRadian,
  summarise,
} from '../survey-math.js';
import { IngestError, PLACEMENT_COLUMNS, lit, toSql } from '../ingest.ts';
import { LAT0, LON0, cloud, placementDoc } from './fixture.ts';

/**
 * FG-30: the placement survey. Three groups, each guarding a different way this
 * goes quietly wrong.
 *
 *   - **Invariant C.** The floor, the enums and the column list each exist in the
 *     migration and in code. The migration is read as text, exactly as
 *     attach-core's constants-match-db.test.ts reads 001 — no database needed.
 *   - **Ingest.** The phone's file is untrusted input on its way into SQL. It must
 *     be refused when thin, recomputed rather than believed, and quoted safely.
 *   - **Comparability.** FG-30's Done-when asks for re-survey that is comparable,
 *     not merely possible; compareSurveys is that judgement, tested against clouds
 *     whose answer is known.
 */

const ROOT = join(import.meta.dirname, '..');
const UP = readFileSync(join(ROOT, '..', '..', 'db', '002_placement_survey.up.sql'), 'utf8');
const DOWN = readFileSync(join(ROOT, '..', '..', 'db', '002_placement_survey.down.sql'), 'utf8');
const DB_README = readFileSync(join(ROOT, '..', '..', 'db', 'README.md'), 'utf8');
const HTML = readFileSync(join(ROOT, 'index.html'), 'utf8');
const SERVE = readFileSync(join(ROOT, 'serve.ts'), 'utf8');

/** The `create table placement_survey ( ... );` block. */
function tableBlock(): string {
  const open = UP.indexOf('create table placement_survey (');
  assert.ok(open >= 0, 'create table placement_survey not found in migration 002');
  const close = UP.indexOf('\n);', open);
  assert.ok(close > open, 'unterminated placement_survey block');
  return UP.slice(open, close);
}

function checkList(column: string): string[] {
  const m = new RegExp(`check \\(${column} in\\s*\\(([^)]*)\\)`).exec(tableBlock());
  assert.ok(m?.[1], `no check (${column} in (...)) in migration 002`);
  return [...m[1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1]!);
}

// --- Invariant C: migration 002 against the code ------------------------------

test('the column parse still sees the table', () => {
  // if the regex stops matching, the two-way assertions below pass vacuously
  const cols = columns();
  assert.ok(cols.length >= 18, `only parsed ${cols.length} columns from placement_survey`);
});

function columns(): string[] {
  return [...tableBlock().matchAll(/^\s{2}(\w+)\s+(?:uuid|text|timestamptz|real|int|geography)\b/gm)].map((m) => m[1]!);
}

test('ingest writes exactly the columns placement_survey has', () => {
  const table = columns().filter((c) => c !== 'created_at'); // the one column with a default
  assert.deepEqual([...PLACEMENT_COLUMNS].sort(), [...table].sort());
});

test('the gps_average floor in SQL is PLACEMENT_MIN_FIXES', () => {
  const m = /placement_survey_gps_average_complete check \(([\s\S]*?)\n  \)/.exec(UP);
  assert.ok(m?.[1], 'the gps_average completeness constraint is gone or renamed');
  const floor = /fix_count >= (\d+)/.exec(m[1]);
  assert.equal(Number(floor?.[1]), PLACEMENT_MIN_FIXES);
  // doc 05's own floor stays as the general one, for imported surveys
  assert.match(tableBlock(), /fix_count is null or fix_count >= 8\)/);
});

test('the enums agree across SQL, code and the page', () => {
  assert.deepEqual(checkList('environment'), ENVIRONMENTS);
  assert.deepEqual(checkList('sky'), SKIES);
  assert.deepEqual(checkList('method'), ['gps_average', 'map_pick', 'imported']);

  // the page's <select>s are a third copy, and the one a person actually taps
  const options = (id: string) => {
    const m = new RegExp(`<select id="${id}">([\\s\\S]*?)</select>`).exec(HTML);
    assert.ok(m?.[1], `no <select id="${id}"> in index.html`);
    return [...m[1].matchAll(/value="([a-z_]+)"/g)].map((x) => x[1]!);
  };
  assert.deepEqual(options('env'), ENVIRONMENTS);
  assert.deepEqual(options('sky'), SKIES);
});

test('the deviation count is seven, and both files say so', () => {
  // a sentence that describes a number is a copy of it (doc 08 Invariant C)
  const header = UP.slice(0, UP.indexOf('begin;'));
  const numbered = [...header.matchAll(/^--\s+(\d)\. /gm)].map((m) => Number(m[1]));
  assert.deepEqual(numbered, [1, 2, 3, 4, 5, 6, 7]);
  assert.match(header, /Seven deviations/);
  assert.match(DB_README, /seven deviations from doc 05's `placement_survey` sketch/i);
});

test('down drops everything up creates, and nothing of 001', () => {
  for (const name of ['placement_survey_drift', 'placement_survey_agent_idx', 'placement_survey']) {
    assert.ok(UP.includes(name), `${name} is not in up`);
    assert.ok(DOWN.includes(`drop ${name === 'placement_survey_drift' ? 'view' : name.endsWith('idx') ? 'index' : 'table'} if exists ${name};`), `down does not drop ${name}`);
  }
  assert.doesNotMatch(DOWN, /drop table if exists (agent|session|fix)\b/);
});

// --- the n vs n-1 decision -----------------------------------------------------

test('at the floor, the divisor no longer matters', () => {
  // the reason the floor is 300 and not doc 05's 8: the claim in survey-math.js
  // and db/README.md is 0.17% here and 7% there
  const gap = (n: number) => Math.sqrt(n / (n - 1)) - 1;
  assert.ok(gap(PLACEMENT_MIN_FIXES) < 0.0017, `gap at the floor is ${gap(PLACEMENT_MIN_FIXES)}`);
  assert.ok(gap(8) > 0.068, 'the 7% at n = 8 that motivates the floor');
});

test('what is stored is the doc 02 n form, and the n-1 form is recoverable from the row', () => {
  const doc = placementDoc(400, 3, 4);
  const r = toSql(doc);
  const s = summarise(doc.fixes)!;
  assert.equal(r.sigma, s.sigma, 'ingest stores sigmaFrom, not sigmaUnbiased');
  // fix_count is stored beside it, so nothing is lost by the choice
  assert.ok(Math.abs(r.sigma * Math.sqrt(r.n / (r.n - 1)) - s.sigmaUnbiased) < 1e-12);
});

// --- ingest --------------------------------------------------------------------

test('a good file becomes one transaction with every piece in it', () => {
  const r = toSql(placementDoc());
  assert.match(r.sql, /^begin;$/m);
  assert.match(r.sql, /^commit;$/m);
  assert.match(r.sql, /insert into session .*\n.*'live'/);
  assert.equal((r.sql.match(/, 'live'\)/g) ?? []).length, 360, 'one fix row per fix');
  assert.match(r.sql, /insert into agent .*\n.*\n\s+on conflict \(id\) do nothing;/, 're-survey must not move the agent');
  assert.match(r.sql, /insert into placement_survey \(id, agent_id, method,/);
  assert.match(r.sql, /'gps_average'/);
  assert.equal(r.warnings.length, 0, r.warnings.join('; '));
});

test('ingest refuses a thin survey, and says what to do about it', () => {
  assert.throws(() => toSql(placementDoc(PLACEMENT_MIN_FIXES - 1)), (e: unknown) => {
    assert.ok(e instanceof IngestError);
    assert.match(e.message, /needs at least 300/);
    assert.match(e.message, /re-survey/);
    return true;
  });
  assert.doesNotThrow(() => toSql(placementDoc(PLACEMENT_MIN_FIXES)));
});

test('ingest refuses a gate file by name rather than by shape', () => {
  const gate = { ...placementDoc(), schema: 'flowgen.survey.v1' };
  assert.throws(() => toSql(gate), /that is an FG-39 gate file, not a placement/);
});

test('ingest refuses malformed fields before they reach SQL', () => {
  const bad: Array<[string, (d: ReturnType<typeof placementDoc>) => unknown]> = [
    ['survey_id', (d) => ({ ...d, survey_id: 'nope' })],
    ['agent.id', (d) => ({ ...d, agent: { ...d.agent, id: "x'; drop table agent; --" } })],
    ['radius', (d) => ({ ...d, agent: { ...d.agent, radius_m: 0 } })],
    ['sky', (d) => ({ ...d, sky: 'foggy' })],
    ['environment', (d) => ({ ...d, environment: 'space' })],
    ['tz', (d) => ({ ...d, tz: 'Mars/Olympus_Mons' })],
    ['order', (d) => ({ ...d, ended_at: '2020-01-01T00:00:00Z' })],
    ['lat', (d) => ({ ...d, fixes: d.fixes.map((f, i) => (i === 3 ? { ...f, lat: 91 } : f)) })],
    ['accuracy', (d) => ({ ...d, fixes: d.fixes.map((f, i) => (i === 3 ? { ...f, accuracy_m: NaN } : f)) })],
  ];
  for (const [what, mutate] of bad) {
    assert.throws(() => toSql(mutate(placementDoc())), IngestError, `${what} was accepted`);
  }
});

test('free text is quoted, never spliced', () => {
  assert.equal(lit("o'brien"), "'o''brien'");
  assert.equal(lit('a\\b'), "'a\\b'", 'standard_conforming_strings: a backslash is literal');
  assert.equal(lit(null), 'null');
  assert.throws(() => lit('a\0b'), IngestError);

  const evil = "gate'); drop table agent; --";
  const r = toSql({ ...placementDoc(), agent: { ...placementDoc().agent, name: evil } });
  assert.ok(r.sql.includes("'gate''); drop table agent; --'"), 'the name did not stay inside its literal');
});

test('the page derived block is a convenience: the fixes win', () => {
  const doc = { ...placementDoc(), derived: { sigma_m: 0.5 } };
  const r = toSql(doc);
  assert.ok(Math.abs(r.sigma - 3) < 0.4, `stored ${r.sigma}, which is the page's number, not the fixes'`);
  assert.ok(r.warnings.some((w) => /storing the fixes' value/.test(w)));
});

test('ingest warns, but does not refuse, an agent too small for its sigma', () => {
  const doc = { ...placementDoc(360, 5), agent: { ...placementDoc().agent, radius_m: 8 } };
  const r = toSql(doc);
  assert.ok(r.warnings.some((w) => /picker-only/.test(w)), r.warnings.join('; '));
});

// --- comparability --------------------------------------------------------------

test('summarise puts the centroid where the cloud is', () => {
  const s = summarise(cloud(4, 4000, 21))!;
  const { north, east } = metresPerRadian(LAT0);
  const dy = ((s.centroidLat - LAT0) * Math.PI) / 180 * north;
  const dx = ((s.centroidLon - LON0) * Math.PI) / 180 * east;
  // sigma / sqrt(n) = 6 cm per axis; 30 cm is five of those
  assert.ok(Math.hypot(dx, dy) < 0.3, `centroid ${Math.hypot(dx, dy).toFixed(3)} m from truth`);
});

test('two surveys of one point are consistent; a moved point is not', () => {
  const at = (s: ReturnType<typeof summarise>, t: number) => ({ lat: s!.centroidLat, lon: s!.centroidLon, sigma: s!.sigma, startedAtMs: t });
  const a = summarise(cloud(3, 600, 31))!;
  const b = summarise(cloud(3, 600, 32))!;
  const same = compareSurveys(at(a, 0), at(b, 3600e3));
  assert.ok(same.consistent, `same point read as moved by ${same.displacementM.toFixed(2)} m`);
  assert.ok(Math.abs(same.bound90M - RAYLEIGH_D90 * Math.hypot(a.sigma, b.sigma)) < 1e-12);

  const { north } = metresPerRadian(LAT0);
  const moved = summarise(cloud(3, 600, 33, LAT0 + (20 / north) * (180 / Math.PI)))!;
  const k = compareSurveys(at(a, 0), at(moved, 0));
  assert.ok(Math.abs(k.displacementM - 20) < 0.5, `20 m read as ${k.displacementM.toFixed(2)}`);
  assert.ok(!k.consistent, 'a 20 m move at sigma 3 m passed as noise');
});

test('the sidereal offset finds the same GPS sky a solar day later, four minutes early', () => {
  const p = { lat: LAT0, lon: LON0, sigma: 3 };
  const off = (dtS: number) => compareSurveys({ ...p, startedAtMs: 0 }, { ...p, startedAtMs: dtS * 1000 }).siderealOffsetMin;
  assert.ok(Math.abs(off(SIDEREAL_DAY_S)) < 1e-9, 'one sidereal day later is the same sky');
  assert.ok(Math.abs(off(3 * SIDEREAL_DAY_S)) < 1e-6);
  // a solar day is 3 min 56 s longer than a sidereal one
  assert.ok(Math.abs(off(86400) - 3.932) < 0.01, `a solar day read as ${off(86400)} min`);
  assert.ok(Math.abs(off(-86400) + 3.932) < 0.01, 'and earlier surveys fold the other way');
  assert.ok(Math.abs(Math.abs(off(SIDEREAL_DAY_S / 2)) - SIDEREAL_DAY_S / 120) < 1e-6, 'half a day is the far end');
});

// --- what the page may and may not do -----------------------------------------

test('serve.ts publishes an allowlist, and data/ is never on it', () => {
  const m = /const PUBLIC = new Set\(\[([^\]]*)\]\)/.exec(SERVE);
  assert.ok(m?.[1], 'serve.ts no longer declares its PUBLIC allowlist');
  const published = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]!);
  assert.ok(published.includes('index.html'));
  for (const f of published) {
    assert.ok(!f.startsWith('data'), `${f} is published — survey files are coordinates of a person`);
    assert.ok(!/\.ts$/.test(f), `${f} is published — nothing in TypeScript runs on the phone`);
  }
  // every module the page imports must be on the list, or the page loads in the
  // field with no behaviour at all
  for (const [, mod] of HTML.matchAll(/from '\.\/([^']+)'/g)) {
    assert.ok(published.includes(mod!), `index.html imports ${mod}, which serve.ts will 404`);
  }
});

test('nothing in the placement path touches Google, or the network', () => {
  // FG-30 Done-when, made checkable. doc 05 §Provenance: Google Maps terms forbid
  // this three ways, and a surveyed agent set is exactly a derivative dataset.
  const path = {
    'index.html': HTML,
    'survey-math.js': readFileSync(join(ROOT, 'survey-math.js'), 'utf8'),
    'ingest.ts': readFileSync(join(ROOT, 'ingest.ts'), 'utf8'),
    'serve.ts': SERVE,
    '002_placement_survey.up.sql': UP,
  };
  // Endpoints and SDKs, not the word: the files are allowed — encouraged — to say
  // "never from Google Maps" in prose.
  const google = /googleapis|gstatic|maps\.google|google\.[a-z.]+\/maps|goo\.gl|maps\.app\.goo|@googlemaps|google\.maps\./i;
  for (const [name, src] of Object.entries(path)) {
    assert.doesNotMatch(src, google, `${name} references a Google endpoint or SDK`);
  }
  assert.match('https://maps.googleapis.com/maps/api/geocode/json', google, 'the pattern catches the obvious one');
  // and the page loads nothing from anywhere once it is up
  assert.doesNotMatch(HTML, /\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource/);
  assert.doesNotMatch(HTML, /(?:src|href)="https?:/);
});

test('the page builds placement files with the schema ingest expects', () => {
  assert.match(HTML, /PLACEMENT_SCHEMA/);
  assert.equal(PLACEMENT_SCHEMA, 'flowgen.placement.v1');
  assert.doesNotMatch(HTML, /^\s*(const|let|var)\s+PLACEMENT_MIN_FIXES\s*=/m, 'index.html redeclares the floor');
});
