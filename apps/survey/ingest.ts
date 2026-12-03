/**
 * A placement file in, the SQL that stores it out.
 *
 *     node apps/survey/ingest.ts apps/survey/data/placement-*.json | npm run -s db:sql
 *
 * FG-30's "press save" is two steps on purpose. The phone saves a file — the same
 * AirDrop route FG-39 uses — and this turns the file into rows on the laptop. The
 * alternative was the page posting to `serve.ts`, which would break the property
 * that makes the instrument safe outdoors: once loaded, the page makes no request,
 * so the laptop can sleep and the tunnel can die mid-hold without costing a fix.
 * A survey that needs the laptop awake to be saved is a survey that gets lost.
 *
 * It emits SQL rather than connecting, so `apps/survey` keeps zero dependencies
 * and this file can be tested with no database running. One transaction per file:
 * a session, its fixes, the agent if it is new, and the `placement_survey` row.
 *
 * **Nothing from the page's `derived` block is trusted.** Sigma, the centroid and
 * every ratio are recomputed here from `fixes`, with the same `summarise` the page
 * ran. If the two disagree, `fixes` is the measurement.
 *
 * **Re-survey never moves an agent.** The first survey of an agent id creates the
 * agent at its centroid. Every later one is stored beside it and compared against
 * it (`placement_survey_drift`); moving an anchor is a decision, not a side effect
 * of standing somewhere again.
 *
 * **Re-ingesting a file fails, loudly, and changes nothing.** The survey id is the
 * primary key of both its session and its placement row, so a second run of the
 * same file collides inside the transaction and rolls back.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  ENVIRONMENTS,
  FLOOR,
  PLACEMENT_MIN_FIXES,
  PLACEMENT_SCHEMA,
  SKIES,
  summarise,
} from './survey-math.js';

/**
 * `placement_survey`'s columns, in insert order. `test/placement.test.ts` reads the
 * migration as text and asserts this list is the table minus `created_at`, both
 * ways — doc 08 Invariant C. A column added to one and not the other fails there.
 */
export const PLACEMENT_COLUMNS = [
  'id',
  'agent_id',
  'method',
  'surveyed_by',
  'operator',
  'surveyed_at',
  'ended_at',
  'tz',
  'environment',
  'sky',
  'device',
  'centroid',
  'session_id',
  'fix_count',
  'sigma_m',
  'axis_ratio',
  'd90_over_sigma',
  'accuracy_median_m',
] as const;

export class IngestError extends Error {
  override name = 'IngestError';
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Rec = Record<string, unknown>;

function obj(v: unknown, what: string): Rec {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new IngestError(`${what} is not an object`);
  return v as Rec;
}
function uuid(v: unknown, what: string): string {
  if (typeof v !== 'string' || !UUID.test(v)) throw new IngestError(`${what} is not a uuid: ${String(v)}`);
  return v.toLowerCase();
}
function str(v: unknown, what: string, max = 500): string {
  if (typeof v !== 'string' || v.trim() === '') throw new IngestError(`${what} is missing`);
  if (v.length > max) throw new IngestError(`${what} is longer than ${max} characters`);
  return v;
}
function optStr(v: unknown, what: string, max = 500): string | null {
  return v === null || v === undefined || v === '' ? null : str(v, what, max);
}
function num(v: unknown, what: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new IngestError(`${what} is not a finite number`);
  return v;
}
function iso(v: unknown, what: string): string {
  const s = str(v, what, 64);
  if (Number.isNaN(Date.parse(s))) throw new IngestError(`${what} is not a timestamp: ${s}`);
  return new Date(s).toISOString();
}
function oneOf(v: unknown, allowed: readonly string[], what: string): string {
  if (typeof v !== 'string' || !allowed.includes(v)) {
    throw new IngestError(`${what} must be one of ${allowed.join(' | ')}, got ${String(v)}`);
  }
  return v;
}
function zone(v: unknown): string {
  const tz = str(v, 'tz', 64);
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
  } catch {
    throw new IngestError(`tz is not an IANA time zone: ${tz}`);
  }
  return tz;
}

/**
 * A SQL string literal. `standard_conforming_strings` has been on by default since
 * Postgres 9.1, so a backslash is literal and doubling the quote is the whole job.
 * NUL is refused rather than escaped: Postgres cannot store it in text at all.
 */
export function lit(s: string | null): string {
  if (s === null) return 'null';
  if (s.includes('\0')) throw new IngestError('text contains a NUL byte');
  return `'${s.replaceAll("'", "''")}'`;
}

/** A number as SQL, refusing anything a column would silently mangle. */
function n(x: number | null): string {
  if (x === null) return 'null';
  if (!Number.isFinite(x)) throw new IngestError(`refusing to write non-finite number ${x}`);
  return String(x); // shortest round-trip form: no precision lost on lat/lon
}

function point(lat: number, lon: number): string {
  return `ST_SetSRID(ST_MakePoint(${n(lon)}, ${n(lat)}), 4326)::geography`;
}

export type Ingested = {
  sql: string;
  surveyId: string;
  agentId: string;
  n: number;
  sigma: number;
  /** Things a human should see before piping this into psql. Never fatal. */
  warnings: string[];
};

/** Validate one parsed placement file and render its transaction. Throws {@link IngestError}. */
export function toSql(doc: unknown): Ingested {
  const d = obj(doc, 'the file');
  if (d.schema !== PLACEMENT_SCHEMA) {
    throw new IngestError(
      `schema is ${String(d.schema)}, expected ${PLACEMENT_SCHEMA}` +
        (d.schema === 'flowgen.survey.v1' ? ' — that is an FG-39 gate file, not a placement' : ''),
    );
  }

  const surveyId = uuid(d.survey_id, 'survey_id');
  const agent = obj(d.agent, 'agent');
  const agentId = uuid(agent.id, 'agent.id');
  const agentName = str(agent.name, 'agent.name', 200);
  const radius = num(agent.radius_m, 'agent.radius_m');
  if (!(radius > 0)) throw new IngestError('agent.radius_m must be positive');

  const operator = obj(d.operator, 'operator');
  const surveyedBy = uuid(operator.id, 'operator.id');
  const operatorName = optStr(operator.name, 'operator.name', 200);

  const environment = oneOf(d.environment, ENVIRONMENTS, 'environment');
  const sky = oneOf(d.sky, SKIES, 'sky');
  const tz = zone(d.tz);
  const startedAt = iso(d.started_at, 'started_at');
  const endedAt = iso(d.ended_at, 'ended_at');
  if (Date.parse(endedAt) < Date.parse(startedAt)) throw new IngestError('ended_at is before started_at');
  const device = d.device && typeof d.device === 'object' ? optStr((d.device as Rec).user_agent, 'device.user_agent', 1000) : null;

  if (!Array.isArray(d.fixes)) throw new IngestError('fixes is not an array');
  const fixes = d.fixes.map((raw, i) => {
    const f = obj(raw, `fixes[${i}]`);
    const lat = num(f.lat, `fixes[${i}].lat`);
    const lon = num(f.lon, `fixes[${i}].lon`);
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) throw new IngestError(`fixes[${i}] is off the globe`);
    const accuracy = num(f.accuracy_m, `fixes[${i}].accuracy_m`);
    if (accuracy < 0) throw new IngestError(`fixes[${i}].accuracy_m is negative`);
    const speed = f.speed_mps === null || f.speed_mps === undefined ? null : num(f.speed_mps, `fixes[${i}].speed_mps`);
    return { t: iso(f.t, `fixes[${i}].t`), lat, lon, accuracy_m: accuracy, speed_mps: speed !== null && speed >= 0 ? speed : null };
  });

  if (fixes.length < PLACEMENT_MIN_FIXES) {
    throw new IngestError(
      `${fixes.length} fixes; a placement needs at least ${PLACEMENT_MIN_FIXES} ` +
        `(about five minutes standing still). The file is kept — re-survey the point.`,
    );
  }

  const s = summarise(fixes);
  if (!s || !Number.isFinite(s.sigma)) throw new IngestError('could not compute sigma from these fixes');

  const warnings: string[] = [];
  const pageSigma = d.derived && typeof d.derived === 'object' ? (d.derived as Rec).sigma_m : undefined;
  if (typeof pageSigma === 'number' && Math.abs(pageSigma - s.sigma) > 1e-6 * Math.max(1, s.sigma)) {
    warnings.push(`the page reported sigma ${pageSigma}, the fixes give ${s.sigma} — storing the fixes' value`);
  }
  if (radius < FLOOR * s.sigma) {
    warnings.push(
      `R = ${radius} m is below FLOOR x sigma = ${(FLOOR * s.sigma).toFixed(2)} m: this agent is picker-only at the sigma measured here`,
    );
  }
  if (Number.isFinite(s.axisRatio) && s.axisRatio > 1.5) {
    warnings.push(`axis ratio ${s.axisRatio.toFixed(2)} > 1.50: the scatter is an ellipse and sigma is not one number here`);
  }

  const values: Record<(typeof PLACEMENT_COLUMNS)[number], string> = {
    id: lit(surveyId),
    agent_id: lit(agentId),
    method: lit('gps_average'),
    surveyed_by: lit(surveyedBy),
    operator: lit(operatorName),
    surveyed_at: lit(startedAt),
    ended_at: lit(endedAt),
    tz: lit(tz),
    environment: lit(environment),
    sky: lit(sky),
    device: lit(device),
    centroid: point(s.centroidLat, s.centroidLon),
    session_id: lit(surveyId),
    fix_count: n(s.n),
    sigma_m: n(s.sigma),
    axis_ratio: n(Number.isFinite(s.axisRatio) ? s.axisRatio : null),
    d90_over_sigma: n(Number.isFinite(s.d90OverSigma) ? s.d90OverSigma : null),
    accuracy_median_m: n(Number.isFinite(s.accMedian) ? s.accMedian : null),
  };

  const fixRows = fixes
    .map(
      (f) =>
        `  (${lit(surveyId)}, ${lit(f.t)}, ${n(f.lat)}, ${n(f.lon)}, ${n(f.accuracy_m)}, ${n(f.speed_mps)}, 'live')`,
    )
    .join(',\n');

  const sql = [
    `-- placement survey ${surveyId} · agent ${agentId} · generated by apps/survey/ingest.ts`,
    'begin;',
    '',
    `insert into session (id, source, label, started_at, ended_at) values`,
    `  (${lit(surveyId)}, 'live', ${lit(`placement survey: ${agentName}`)}, ${lit(startedAt)}, ${lit(endedAt)});`,
    '',
    `insert into fix (session_id, t, lat, lon, accuracy_m, speed_mps, source) values`,
    `${fixRows};`,
    '',
    '-- first survey of this id creates the agent at its centroid; a re-survey never moves it',
    `insert into agent (id, name, location, radius_m) values`,
    `  (${lit(agentId)}, ${lit(agentName)}, ${point(s.centroidLat, s.centroidLon)}, ${n(radius)})`,
    `  on conflict (id) do nothing;`,
    `insert into agent_bubble (agent_id) values (${lit(agentId)}) on conflict (agent_id) do nothing;`,
    '',
    `insert into placement_survey (${PLACEMENT_COLUMNS.join(', ')}) values`,
    `  (${PLACEMENT_COLUMNS.map((c) => values[c]).join(', ')});`,
    '',
    'commit;',
    '',
  ].join('\n');

  return { sql, surveyId, agentId, n: s.n, sigma: s.sigma, warnings };
}

// --- CLI ----------------------------------------------------------------------

// `import.meta.main` would say this in one word, but it needs Node 24 and the repo
// allows 22.18.
if (process.argv[1] !== undefined && resolve(process.argv[1]) === import.meta.filename) {
  const files = process.argv.slice(2);
  if (files.length === 0) {
    console.error('usage: node apps/survey/ingest.ts <placement.json>... | npm run -s db:sql');
    process.exit(2);
  }
  // Buffered, not streamed. Output is meant to be piped into psql, and anything
  // written before a later file fails would already be applied — so one bad file
  // refuses the whole batch, and a half-ingested afternoon never exists.
  const out: string[] = [];
  let failed = false;
  for (const file of files) {
    try {
      const r = toSql(JSON.parse(readFileSync(file, 'utf8')));
      out.push(r.sql);
      console.error(`  ok    ${file}  n=${r.n}  sigma=${r.sigma.toFixed(2)} m  agent=${r.agentId}`);
      for (const w of r.warnings) console.error(`  warn  ${w}`);
    } catch (e) {
      failed = true;
      console.error(`  FAIL  ${file}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  if (failed) {
    console.error('\n  nothing written: fix or remove the failing file and run again.');
    process.exit(1);
  }
  process.stdout.write(out.join('\n'));
}
