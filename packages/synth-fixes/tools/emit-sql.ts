/**
 * Print one synthetic run as SQL, for piping into the phase-1 database.
 *
 *   npm run sql --workspace @flowgen/synth-fixes -- <pattern> [--seed N] [--sigma M] [--radius R]
 *
 * `<pattern>` is a protocol id: standing_still, straight_approach, tangential_pass,
 * boundary_loiter, walk_away_return. Every pattern runs at its defaults; `--radius` only
 * matters to boundary_loiter, which needs it to find the edge. The anchor is fixed (the
 * Greenwich meridian marker) — the `fix` table has no agent column, so the anchor only
 * decides which lat/lon the rows land on.
 *
 * Dev-only. Nothing imports this file.
 */
import { generate, toSql, PATTERNS, PATTERN_IDS, type Path } from '../src/index.ts';

const args = process.argv.slice(2);
const pattern = args[0];
const flag = (name: string, dflt: number): number => {
  const i = args.indexOf(`--${name}`);
  if (i < 0) return dflt;
  const v = Number(args[i + 1]);
  if (!Number.isFinite(v)) throw new Error(`--${name} needs a number`);
  return v;
};

if (!pattern || !(PATTERN_IDS as readonly string[]).includes(pattern)) {
  process.stderr.write(`usage: emit-sql.ts <${PATTERN_IDS.join('|')}> [--seed N] [--sigma M] [--radius R]\n`);
  process.exit(2);
}

const seed = flag('seed', 1);
const sigma = flag('sigma', 2);
const radiusM = flag('radius', 8);
const path: Path =
  pattern === 'boundary_loiter'
    ? PATTERNS.boundary_loiter({ radiusM, sigmaM: sigma })
    : PATTERNS[pattern as Exclude<keyof typeof PATTERNS, 'boundary_loiter'>]();

process.stdout.write(toSql(generate({ path, anchor: { lat: 51.4779, lon: -0.0015 }, seed, sigma })));
