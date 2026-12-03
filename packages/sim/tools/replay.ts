/**
 * Replay a walk with tunable overrides, and print what it did.
 *
 *   npm run replay --workspace @flowgen/sim -- <walk.json>           [options]
 *   npm run replay --workspace @flowgen/sim -- --synth <pattern>     [--seed N] [--sigma M] [options]
 *
 * options
 *   --session ID             which session of a multi-session walk
 *   --set KEY=VALUE          override, repeatable. KEY is a tunable (`dwellMs` or `dwell_ms`),
 *                            `pipeline.<key>`, `earcon.<key>`, `agent.<id>.<tunable>`,
 *                            `radius.<id>`, or `exitedCountsAsIgnored`
 *   --sweep KEY=V1,V2,...    replay once per value and print one summary row each
 *   --write FILE             also write the (synthetic) walk to FILE, as flowgen.walk.v1
 *
 * "One walk tests every threshold" (FG-20 §The payoff) is `--sweep`:
 *
 *   npm run replay --workspace @flowgen/sim -- --synth tangential_pass \
 *     --sweep notifyThreshold=0.2,0.35,0.5,0.7
 *
 * Dev-only. Nothing imports this file.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { generate, PATTERNS, PATTERN_IDS, type Path } from '@flowgen/synth-fixes';
import {
  checkV1,
  DEFAULT_TUNABLES,
  fromSyntheticRun,
  parseWalk,
  replay,
  serializeWalk,
  setup,
  TUNABLE_COLUMNS,
  type Overrides,
  type SimResult,
  type Walk,
} from '../src/index.ts';

const args = process.argv.slice(2);
const usage = (msg: string): never => {
  process.stderr.write(`${msg}\n\nusage: replay.ts <walk.json | --synth <${PATTERN_IDS.join('|')}>> ` +
    '[--seed N] [--sigma M] [--session ID] [--set K=V]... [--sweep K=V1,V2,...] [--write FILE]\n');
  process.exit(2);
};
const all = (name: string): string[] => args.flatMap((a, i) => (a === `--${name}` ? [args[i + 1] ?? usage(`--${name} needs a value`)] : []));
const one = (name: string): string | undefined => all(name).at(-1);

// --- the walk ---------------------------------------------------------------------------
let walk: Walk;
const pattern = one('synth');
if (pattern !== undefined) {
  if (!(PATTERN_IDS as readonly string[]).includes(pattern)) usage(`unknown pattern ${pattern}`);
  const sigma = Number(one('sigma') ?? 2);
  const anchor = { lat: 51.4779, lon: -0.0015 };
  const p: Path =
    pattern === 'boundary_loiter'
      ? PATTERNS.boundary_loiter({ radiusM: 8, sigmaM: sigma })
      : PATTERNS[pattern as Exclude<keyof typeof PATTERNS, 'boundary_loiter'>]();
  const run = generate({ path: p, anchor, seed: Number(one('seed') ?? 1), sigma });
  walk = fromSyntheticRun(run, setup([{ id: 'a1', ...anchor, radiusM: 8, tunables: { ...DEFAULT_TUNABLES } }]));
} else {
  const file = args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
  if (!file) usage('no walk file');
  walk = parseWalk(readFileSync(file!, 'utf8'));
}
const out = one('write');
if (out) writeFileSync(out, serializeWalk(walk));
const sessionId = one('session') ?? (walk.sessions.length === 1 ? walk.sessions[0]!.id : usage(`walk has ${walk.sessions.length} sessions; pass --session`));
const session = walk.sessions.find((s) => s.id === sessionId) ?? usage(`no session ${sessionId}`);

// --- overrides --------------------------------------------------------------------------
const TUNABLE = new Map<string, keyof typeof TUNABLE_COLUMNS>(
  Object.entries(TUNABLE_COLUMNS).flatMap(([k, col]) => [[k, k], [col, k]] as Array<[string, keyof typeof TUNABLE_COLUMNS]>),
);

function apply(o: Overrides, key: string, raw: string): Overrides {
  const v = Number(raw);
  const n = (): number => (Number.isFinite(v) ? v : usage(`${key}: ${raw} is not a number`));
  const [head, mid, tail] = key.split('.');
  if (key === 'exitedCountsAsIgnored') return { ...o, exitedCountsAsIgnored: raw === 'true' };
  if (head === 'pipeline' && mid) return { ...o, pipeline: { ...o.pipeline, [mid]: n() } };
  if (head === 'earcon' && mid) return { ...o, earcon: { ...o.earcon, [mid]: n() } };
  if (head === 'radius' && mid) return { ...o, agents: { ...o.agents, [mid]: { ...o.agents?.[mid], radiusM: n() } } };
  if (head === 'agent' && mid && tail) {
    const t = TUNABLE.get(tail) ?? usage(`unknown tunable ${tail}`);
    return { ...o, agents: { ...o.agents, [mid]: { ...o.agents?.[mid], [t]: n() } } };
  }
  const t = TUNABLE.get(key) ?? usage(`unknown key ${key}`);
  return { ...o, tunables: { ...o.tunables, [t]: n() } };
}

const kv = (s: string): [string, string] => {
  const i = s.indexOf('=');
  return i > 0 ? [s.slice(0, i), s.slice(i + 1)] : usage(`expected KEY=VALUE, got ${s}`);
};
const base = all('set').map(kv).reduce<Overrides>((o, [k, v]) => apply(o, k, v), {});

// --- print ------------------------------------------------------------------------------
const t0 = session.started_at;
const sec = (t: number): string => ((t - t0) / 1000).toFixed(1).padStart(7);
const f2 = (x: number | null): string => (x === null ? '   -' : x.toFixed(2).padStart(6));
const w = (s: string): void => void process.stdout.write(s + '\n');

const v1 = checkV1(walk).find((v) => v.session === sessionId)!;
w(`walk     ${walk.recorder.kind}${walk.recorder.sha ? ` @ ${walk.recorder.sha}` : ''} · session ${sessionId}` +
  `${session.label ? ` (${session.label})` : ''} · recorded as ${session.source}`);
w(`fixes    ${session.fixes.length} · accuracy ${session.accuracy_convention} · steps ${session.steps} · ` +
  `agents ${walk.agents.map((a) => `${a.id} R=${a.radius_m}`).join(', ')}`);
w(`V1       ${v1.ok === null ? 'no live record to compare' : v1.ok ? `ok — replay reproduces all ${v1.recorded} live transitions` : `FAIL at #${v1.firstMismatch!.index}: ${JSON.stringify(v1.firstMismatch)}`}`);
w(`override ${Object.keys(base).length ? JSON.stringify(base) : 'none — the recorded setup'}`);

const sweep = one('sweep');
if (sweep) {
  const [key, list] = kv(sweep);
  w('');
  w(`${key.padEnd(18)} trans  attach  detach  chime  suppr  first-attach  rejected`);
  for (const raw of list.split(',')) {
    const r = replay(walk, { session: sessionId, overrides: apply(base, key, raw) });
    const first = r.transitions.find((e) => e.toState === 'attached');
    w(`${raw.padEnd(18)} ${String(r.transitions.length).padStart(5)}  ${count(r, 'attached').padStart(6)}  ` +
      `${count(r, 'cooldown').padStart(6)}  ${String(r.earconEvents.filter((e) => !e.suppressedBy).length).padStart(5)}  ` +
      `${String(r.earconEvents.filter((e) => e.suppressedBy).length).padStart(5)}  ` +
      `${first ? sec(first.t) + ' s' : '           -'}  ${String(r.frames.filter((f) => f.rejected).length).padStart(8)}`);
  }
} else {
  const r = replay(walk, { session: sessionId, overrides: base });
  w('');
  w('transitions');
  w('      t s     i  agent   from        →  to          gate      d      σ      p  mode');
  for (const e of r.transitions) {
    w(`${sec(e.t)}  ${String(e.i).padStart(4)}  ${e.agentId.padEnd(6)}  ${e.fromState.padEnd(10)}  →  ${e.toState.padEnd(10)}  ` +
      `${e.gate.padEnd(4)}  ${f2(e.dM)} ${f2(e.sigmaM)} ${f2(e.pContainment)}  ${e.mode}`);
  }
  if (r.transitions.length === 0) w('  (none)');
  w('');
  w('earcon');
  w('      t s     i  agent        p      σ  decision            outcome');
  for (const e of r.earconEvents) {
    w(`${sec(e.firedAt)}  ${String(e.i).padStart(4)}  ${e.agentId.padEnd(6)}  ${f2(e.pContainment)} ${f2(e.sigmaM)}  ` +
      `${(e.suppressedBy === null ? 'CHIME' : `suppressed:${e.suppressedBy}`).padEnd(18)}  ${e.outcome ?? '-'}`);
  }
  if (r.earconEvents.length === 0) w('  (no candidates)');
  const rejected = r.frames.filter((f) => f.rejected);
  w('');
  w(`rejected ${rejected.length}${rejected.length ? ': ' + rejected.map((f) => `#${f.i} ${f.rejected!.reason}`).join(', ') : ''}`);
  for (const m of r.warnings) w(`warning  ${m}`);
}

function count(r: SimResult, to: string): string {
  return String(r.transitions.filter((e) => e.toState === to).length);
}
