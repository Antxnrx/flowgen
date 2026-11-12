/**
 * Generates `containment-table.md` — FG-15 §Done when asks for the primitive to be
 * "reviewable without reading the code".
 *
 * The point is that Anton, or anyone else, can check whether the numbers are *sensible*
 * without reading a Bessel function. A table of probabilities against distances in metres
 * is auditable by intuition; `i0e` is not.
 *
 * Run `npm run table` in this package. Committed output, so a change to the maths shows
 * up as a reviewable diff rather than a silent shift in behaviour.
 */

import {
  containment,
  containmentTwoRegime,
  mode,
  minRadiusFor,
  radiusToHold,
} from '../src/containment.ts';
import { N_TICK } from '../src/rice.ts';
import { reachOf as reachOfM } from '../src/margin.ts';
import { P_ATTACH, P_DETACH, P_NOTIFY, FLOOR, R_TARGET, EXIT_RATIO } from '../src/constants.ts';
import { sweep, GRID } from './sweep.ts';

const out: string[] = [];
const w = (s = '') => out.push(s);

const p3 = (x: number) => x.toFixed(3);
/** Signed, with `-0.0000` collapsed to `0.0000` — a tiny negative is not a finding. */
const p4 = (x: number) => (Math.abs(x) < 5e-5 ? (0).toFixed(4) : x.toFixed(4));
const signed = (x: number) => (Math.abs(x) < 5e-5 ? ' 0.0000' : (x >= 0 ? '+' : '') + x.toFixed(4));
/** A growth ratio as a percentage, one decimal. `0.4646` -> `46.5%`. */
const pct = (x: number) => (100 * x).toFixed(1) + '%';

/** Worst height of the `d = sigma` seam in the two-regime form, over `R/sigma` in [1, 4]. */
const worstSeam = (() => {
  let jump = 0;
  let kR = 0;
  for (let k = 1; k <= 4; k += 0.001) {
    const j = Math.abs(
      containmentTwoRegime(1 + Number.EPSILON, k, 1) - containmentTwoRegime(1, k, 1),
    );
    if (j > jump) {
      jump = j;
      kR = k;
    }
  }
  return { jump, kR };
})();

/**
 * Largest `d/sigma` at which containment is still at least `p`, for a given `R/sigma`.
 * The normalised face of `src/margin.ts`'s `reachOf` — this file worked in `sigma = 1`
 * units and had grown a fourth private bisection before that function existed.
 */
const reachOf = (p: number, kR: number): number => reachOfM(p, kR, 1);

/** attach / notify / nothing, at the current uncertainty. */
function decision(d: number, R: number, sigma: number): string {
  const p = containment(d, R, sigma);
  if (p >= P_ATTACH) return mode(R, sigma) === 'auto' ? '**attach**' : 'picker only';
  if (p >= P_NOTIFY) return 'earcon';
  return '—';
}

w('# `containment(d, R, sigma)` — reference table');
w();
w('**Generated file — do not edit.** Regenerate with `npm run table` in');
w('`packages/attach-core`. Committed so that a change to the positioning maths arrives as');
w('a reviewable diff instead of a silent shift in behaviour.');
w();

// ---------------------------------------------------------------------------
w('## Motive');
w();
w('One function decides both whether an agent attaches and whether its earcon fires, at');
w('two thresholds — `P_ATTACH = ' + P_ATTACH + '` and `P_NOTIFY = ' + P_NOTIFY + '`. That');
w('makes it the single thing in phase 1 worth checking by eye. These tables exist so the');
w('check does not require reading a Bessel function.');
w();
w('`containment(d, R, sigma)` is the probability that the user\'s **true** position lies');
w('inside an agent of radius `R`, given a position estimate `d` metres from the agent');
w('centre and a per-axis uncertainty of `sigma` metres. It is the exact Rice integral,');
w('evaluated with ' + N_TICK + ' Simpson intervals; worst-case quadrature error 3.3e-10.');
w();

// ---------------------------------------------------------------------------
w('## 1. In metres — a 15 m agent at three plausible uncertainties');
w();
w('The table to read first. `sigma = 2 m` is a good open-sky fix, `5 m` is ordinary');
w('street-level, `10 m` is a bad urban fix. **M0 has not yet measured which of these is');
w('typical**, and that measurement decides whether auto-attach exists at all.');
w();

const R15 = 15;
const sigmas = [2, 5, 10];
w('| distance `d` | ' + sigmas.map((s) => `σ = ${s} m`).join(' | ') + ' |');
w('| --- | ' + sigmas.map(() => '---').join(' | ') + ' |');
for (const d of [0, 2, 5, 8, 10, 12, 15, 18, 22, 30]) {
  const cells = sigmas.map((s) => `${p3(containment(d, R15, s))} ${decision(d, R15, s)}`);
  w(`| ${d} m | ${cells.join(' | ')} |`);
}
w();
w('| | ' + sigmas.map((s) => `σ = ${s} m`).join(' | ') + ' |');
w('| --- | ' + sigmas.map(() => '---').join(' | ') + ' |');
w('| mode at R = 15 m | ' + sigmas.map((s) => `\`${mode(R15, s)}\``).join(' | ') + ' |');
w(
  '| R needed for `auto` | ' +
    sigmas.map((s) => `${p3(FLOOR * s)} m`).join(' | ') +
    ' |',
);
w();
w('At `σ = 10 m` a 15 m agent is below the feasibility floor — `15 < 2.15 × 10` — so');
w('auto-attach does not exist for it and doc 02 §Three modes falls back to the picker.');
w('The probability is still reported honestly; it is the *mode* that withdraws the');
w('automatic decision.');
w();

// ---------------------------------------------------------------------------
w('## 2. Normalised — the only two numbers that matter are `d/σ` and `R/σ`');
w();
w('Containment is scale-invariant: multiply `d`, `R` and `σ` by the same factor and the');
w('probability does not move. So the whole function is this one table, and section 1 is a');
w('special case of it. Useful when choosing a radius for a surveyed anchor (M5).');
w();

const ratiosR = [1.0, 1.635193, FLOOR, R_TARGET, 3, 4, 6];
w('| `d/σ` ↓ `R/σ` → | ' + ratiosR.map((r) => `**${r}**`).join(' | ') + ' |');
w('| --- | ' + ratiosR.map(() => '---').join(' | ') + ' |');
for (const kd of [0, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 6]) {
  w(`| ${kd} | ` + ratiosR.map((kR) => p4(containment(kd, kR, 1))).join(' | ') + ' |');
}
w();
w('The three named columns:');
w();
w('- **1.635193** — below this the two-regime approximation doc 02 specifies becomes');
w('  non-monotonic. Irrelevant to the shipped function; kept as a landmark.');
w('- **' + FLOOR + '** — the feasibility **gate**, `FLOOR`. 90% at `d = 0` and, as the');
w('  column shows, nowhere much else. It decides whether `mode` is `auto`; it is not a');
w('  size to build at.');
const held90 = radiusToHold(P_ATTACH, 1, 1);
w('- **' + R_TARGET + '** — the authoring **target**, `R_TARGET`: 90% held all the way out');
w(`  to \`d = σ\`. Costs ${pct(held90 / FLOOR - 1)} more radius and`);
w(`  ${pct((held90 / FLOOR) ** 2 - 1)} more area than the \`${FLOOR}\` column beside it.`);
w(`  Rounded up from ${p4(held90)}; \`2.60\` would fall 3.7e-4 short of 90%.`);
w();
w('Scale invariance, checked rather than asserted:');
w();
w('| scale | `d` | `R` | `σ` | P |');
w('| --- | --- | --- | --- | --- |');
for (const k of [0.1, 1, 10, 100]) {
  w(`| ×${k} | ${k * 1} | ${k * FLOOR} | ${k} | ${containment(k, k * FLOOR, k).toFixed(12)} |`);
}
w();

// ---------------------------------------------------------------------------
w('## 3. What doc 02\'s approximation would have done instead');
w();
w('Doc 02 §Containment probability specifies a two-regime closed form, on the grounds');
w('that the exact integral is "too expensive per tick". Measured, the exact integral costs');
w('7.8 µs per call, so a tick scoring ten candidate agents spends 78 µs once per second —');
w('a 0.008% duty cycle. The premise was wrong by about four orders of magnitude, and the');
w('approximation bought in exchange is wrong where it matters most: at the feasibility');
w('floor, at the attach threshold.');
w();
w('At `R = ' + FLOOR + ' σ`, the radius the floor says is just sufficient:');
w();
w('| `d/σ` | exact | doc 02 | error | doc 02 decides | truth decides |');
w('| --- | --- | --- | --- | --- | --- |');
for (const kd of [0, 0.25, 0.5, 0.75, 1, 1.0001, 1.5, 2, 2.15, 3]) {
  const ex = containment(kd, FLOOR, 1);
  const ap = containmentTwoRegime(kd, FLOOR, 1);
  const flag = (ap >= P_ATTACH) !== (ex >= P_ATTACH) ? ' ⚠' : '';
  w(
    `| ${kd} | ${p4(ex)} | ${p4(ap)} | ${signed(ap - ex)} | ` +
      `${ap >= P_ATTACH ? 'attach' : ap >= P_NOTIFY ? 'earcon' : '—'}${flag} | ` +
      `${ex >= P_ATTACH ? 'attach' : ex >= P_NOTIFY ? 'earcon' : '—'} |`,
  );
}
w();
w('The rows marked ⚠ are the failure: the approximation reports 0.90 and attaches,');
w('believing it has 90% confidence, while actually holding 78%. It does this because its');
w('near-centre branch is **independent of `d`** — it extends the value at the exact centre');
w('across the whole disc `d ≤ σ`, while the truth is already falling.');
w();

w('The `1.0001` row is the other defect visible in one line: crossing `d = σ` the');
w('approximation *drops* by 0.026, because the two branches do not meet. The exact');
w('function moves by 0.0001 across the same step.');
w();

// The sweep lives in tools/sweep.ts so that this table and containment.test.ts cannot
// publish and assert two different numbers for the same claim. They did, briefly.
const s = sweep();
const at = (x: { d: number; R: number }) => `d = ${p3(x.d)} σ, R = ${p3(x.R)} σ`;

w(
  'Swept over `σ` ' +
    `${GRID.sigmas[0]}–${GRID.sigmas[GRID.sigmas.length - 1]} m, \`R/σ\` ` +
    `${GRID.ratiosR[0]}–${GRID.ratiosR[GRID.ratiosR.length - 1]} and \`d\` out to ` +
    `\`${GRID.reach} R\` — ${s.positions.toLocaleString()} positions:`,
);
w();
w('| | value | where |');
w('| --- | --- | --- |');
w(`| worst error, anywhere | ${p4(s.worstError)} | ${at(s.worstErrorAt)} |`);
w(
  `| worst error where auto-attach is possible | ${p4(s.worstErrorAuto)} | ` +
    `${at(s.worstErrorAutoAt)} |`,
);
w(`| attach decision differs | ${(100 * s.attachDisagreement).toFixed(2)}% | — |`);
w(`| earcon decision differs | ${(100 * s.notifyDisagreement).toFixed(2)}% | — |`);
w(`| worst discontinuity at \`d = σ\` | ${p4(worstSeam.jump)} | \`R = ${p3(worstSeam.kR)} σ\` |`);
w('| non-monotonic below | `R = 1.635193 σ` | rises as the user walks away |');
w();
w('The error is **always in the same direction** in auto mode: the approximation reads');
w('high, never low. So the failure mode is attaching while less confident than it claims,');
w('not refusing to attach when it could.');
w();
w('`containmentTwoRegime` is still exported and still tested, so the deviation stays');
w('measurable and the fallback is ready if a real device ever disagrees about the cost.');
w('**Do not use it on the tick path.**');
w();

// ---------------------------------------------------------------------------
w('## 4. Choosing a radius');
w();
w('What M5 needs once a real anchor has a surveyed `σ`. `minRadiusFor(p, σ)` inverts the');
w('centre probability; `radiusToHold(p, reach, σ)` is the honest version of the same');
w('question, and the third column is it at `reach = 1`. The `0.9` row of that column is');
w('where `R_TARGET` comes from.');
w();
w('| target P at centre | `R/σ` | `R/σ` to hold it out to `d = σ` | cost in area |');
w('| --- | --- | --- | --- |');
for (const p of [P_NOTIFY, 0.5, 0.75, P_ATTACH, 0.95, 0.99]) {
  const centre = minRadiusFor(p, 1);
  const held = radiusToHold(p, 1, 1);
  const areaCost = (held * held) / (centre * centre) - 1;
  w(`| ${p} | ${p4(centre)} | ${p4(held)} | +${(100 * areaCost).toFixed(0)}% |`);
}
w();
w('`' + P_NOTIFY + '` is the earcon threshold and `' + P_ATTACH + '` the attach threshold,');
w('so those two rows are the ones phase 1 actually reads. The last column is the price of');
w('the stronger promise: a bubble that is 90% confident anywhere within one σ of the anchor');
const vsExact = (radiusToHold(P_ATTACH, 1, 1) / minRadiusFor(P_ATTACH, 1)) ** 2 - 1;
w(`needs ${pct(vsExact)} more ground than one that is 90% confident only at the anchor itself.`);
w();
w(`Note the baseline. This column divides by the unrounded \`${p4(minRadiusFor(P_ATTACH, 1))}\` of the`);
w(`same row, not by the published floor of \`${FLOOR}\` — against 2.15 the same cost reads`);
w(`${pct((held90 / FLOOR) ** 2 - 1)}, which is what doc 02 G2b quotes. Same fact, two baselines,`);
w('two numbers; `floor.test.ts` pins both so neither drifts into the other\'s place.');
w();

// ---------------------------------------------------------------------------
w('## 5. The three decision edges');
w();
w('What the state machine actually reads. Every edge is this one function at a threshold;');
w('doc 02 used to specify the outer two as distances instead, and `src/margin.ts` records');
w('what that cost. `detach` is deliberately evaluated against the **exit ring** `'
  + EXIT_RATIO + ' R`,');
w('not against `R` — that geometric step is the hysteresis, and it is the only part of the');
w('dead band that survives `σ → 0`.');
w();
w('| `R/σ` | attach `P ≥ ' + P_ATTACH + '` | earcon `P ≥ ' + P_NOTIFY + '` | detach `P(' + EXIT_RATIO + 'R) ≤ ' + P_DETACH + '` | dead band |');
w('| --- | --- | --- | --- | --- |');
for (const kR of [FLOOR, R_TARGET, 3, 4, 6, 10, 20]) {
  const a = reachOf(P_ATTACH, kR);
  const n = reachOf(P_NOTIFY, kR);
  const x = reachOfM(P_DETACH, EXIT_RATIO * kR, 1);
  const named = kR === FLOOR ? ' *(gate)*' : kR === R_TARGET ? ' *(target)*' : '';
  w(`| ${kR}${named} | ${p3(a)} σ | ${p3(n)} σ | ${p3(x)} σ | ${p3(x - a)} σ = ${p3((x - a) / kR)} R |`);
}
w();
w('The ordering `attach < earcon < detach` holds at every radius, which is what makes a');
w('machine with hysteresis coherent: no ring is ever both attachable and detachable, so no');
w('tick can flip the state twice. The dead band is widest at the gate and narrows towards');
w('`(' + EXIT_RATIO + ' − 1) R` as `σ` shrinks — it never closes. `margin.test.ts` pins both.');
w();
w('Read the gate row carefully. An agent sized at `' + FLOOR + ' σ` has an attach edge at');
w(`\`${p3(reachOf(P_ATTACH, FLOOR))} σ\` and an earcon edge at \`${p3(reachOf(P_NOTIFY, FLOOR))} σ\`: the chime fires`);
w(`**${(reachOf(P_NOTIFY, FLOOR) / reachOf(P_ATTACH, FLOOR)).toFixed(0)}× further out** than anything can attach. That is G2b's finding in the`);
w('state machine\'s own units, and the reason the gate is not a size. At the target the');
w(`same ratio is ${(reachOf(P_NOTIFY, R_TARGET) / reachOf(P_ATTACH, R_TARGET)).toFixed(1)}×, which is still a long walk and still M4's problem.`);
w();

// ---------------------------------------------------------------------------
w('## Open questions');
w();
w('- **What is `σ` in ordinary places?** Unmeasured. M0\'s scatter gate. If it exceeds');
w('  `R / ' + FLOOR + '` where agents will really sit, v1 becomes picker-first.');
w('- ~~**Which `R/σ` does v1 target?**~~ **Resolved** — both, doing different jobs.');
w('  `FLOOR = ' + FLOOR + '` stays the gate deciding whether `mode` is `auto`;');
w('  `R_TARGET = ' + R_TARGET + '` is what agents are sized at. Collapsing the two into one');
w('  number was the original error: read as a size, the floor builds agents whose attach');
w('  trigger zone is centimetres wide.');
const gapAt = (kR: number) => reachOf(P_NOTIFY, kR) - reachOf(P_ATTACH, kR);
w('- **Does `' + P_NOTIFY + '` put the earcon far enough ahead of attachment?** FG-33');
w('  sweeps it, and the gap survives `R_TARGET` largely intact:');
w();
w('  | sized at | earcon at | attach at | gap |');
w('  | --- | --- | --- | --- |');
for (const [label, kR] of [[`gate \`${FLOOR}\``, FLOOR], [`target \`${R_TARGET}\``, R_TARGET]] as const) {
  w(`  | ${label} | \`${p3(reachOf(P_NOTIFY, kR))} σ\` | \`${p3(reachOf(P_ATTACH, kR))} σ\` | \`${p3(gapAt(kR))} σ\` |`);
}
w();
w('  `R_TARGET` is not the fix here. It grows the **attach zone** by');
w(`  ${(reachOf(P_ATTACH, R_TARGET) / reachOf(P_ATTACH, FLOOR)).toFixed(1)}×, which is its`);
w(`  whole purpose, but it closes the earcon gap by only ${pct(1 - gapAt(R_TARGET) / gapAt(FLOOR))}`);
w('  — the earcon boundary moves outward almost as fast as the attach boundary does. At');
w(`  σ = 5 m the user still hears the chime ${p3(gapAt(R_TARGET) * 5)} m before anything can`);
w('  speak. Whether that reads as anticipation or as a broken promise is M4\'s question,');
w('  and lowering `' + P_NOTIFY + '` is the lever, not the radius.');
w();
w('## Sources');
w();
w('- `docs/02-bubble-attachment-spec.md` §Containment probability (corrected by FG-15 —');
w('  §3 above is what it used to say), §Three modes, §Parameters, G2b.');
w('- `docs/06-ambient-presence-and-earcons.md` §Trigger and delivery — `' + P_NOTIFY + '`.');
w('- `db/001_phase1.up.sql` — `agent_bubble` column defaults, pinned to');
w('  `src/constants.ts` by `test/constants-match-db.test.ts`.');
w('- Rice distribution / Marcum Q-function, for the integral itself.');

process.stdout.write(out.join('\n') + '\n');
