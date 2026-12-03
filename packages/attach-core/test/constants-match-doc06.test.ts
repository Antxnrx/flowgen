import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as constants from '../src/constants.ts';

/**
 * Doc 06 states its earcon numbers twice — once in §Suppression policy as prose, once in
 * §Reference implementation as code — and `src/constants.ts` is a third copy. Doc 08
 * Invariant C: a value stated in two places is pinned by a test, or it is stated in one
 * place. The doc cannot import the constant, so this test is the pin.
 *
 * Read as **text**, the same way `constants-match-db.test.ts` reads the migration. If doc
 * 06 is retuned (its §Open questions says the budget and threshold are both modelled, not
 * measured), this fails until the constant moves with it — or the constant moves and this
 * fails until the doc does.
 */

const DOC06 = join(
  import.meta.dirname, '..', '..', '..', 'docs', '06-ambient-presence-and-earcons.md',
);

/** Doc 06 reference-implementation name -> the constant that is its single definition. */
const REFERENCE: Record<string, keyof typeof constants> = {
  P_NOTIFY: 'P_NOTIFY',
  P_ATTACH: 'P_ATTACH',
  // doc 06 names it COOLDOWN_MS and annotates it "doc 02 T_COOL, global across agents"; the
  // number has one home, which is T_COOL, and FG-18 deliberately does not mint a second one
  COOLDOWN_MS: 'T_COOL',
  REARM_MS: 'REARM_MS',
  SESSION_BUDGET: 'SESSION_BUDGET',
  IGNORE_LIMIT: 'IGNORE_LIMIT',
};

/** The `const NAME = <numeric expression>;` lines of doc 06's reference implementation. */
function parseReference(): Map<string, number> {
  const doc = readFileSync(DOC06, 'utf8');
  const open = doc.indexOf('### Reference implementation');
  assert.ok(open >= 0, 'doc 06 §Reference implementation not found');
  const fence = doc.indexOf('```ts', open);
  const end = doc.indexOf('```', fence + 5);
  assert.ok(fence > open && end > fence, 'doc 06 reference implementation is not a ts block');
  const out = new Map<string, number>();
  for (const line of doc.slice(fence, end).split('\n')) {
    const m = /^const (\w+)\s*=\s*([0-9_.]+(?:\s*\*\s*[0-9_.]+)*)\s*;/.exec(line);
    if (!m || m[1] === undefined || m[2] === undefined) continue;
    // numeric separators and one multiplication are all the doc uses; no eval
    const value = m[2]
      .split('*')
      .map((f) => Number(f.trim().replaceAll('_', '')))
      .reduce((a, b) => a * b, 1);
    out.set(m[1], value);
  }
  return out;
}

test('doc 06 reference implementation still parses the way this test assumes', () => {
  const parsed = parseReference();
  assert.ok(parsed.size >= 6, `only parsed ${parsed.size} constants from doc 06`);
});

test('every doc 06 reference constant equals its attach-core constant', () => {
  const parsed = parseReference();
  for (const [docName, name] of Object.entries(REFERENCE)) {
    assert.ok(parsed.has(docName), `doc 06 no longer declares ${docName}`);
    assert.equal(
      constants[name],
      parsed.get(docName),
      `drift: doc 06 ${docName} = ${parsed.get(docName)}, constants.${name} = ${constants[name]}`,
    );
  }
});

test('doc 06 declares no reference constant this package does not hold', () => {
  // the direction that catches a sixth suppression rule added to the doc and never built
  const unmapped = [...parseReference().keys()].filter((k) => !(k in REFERENCE));
  assert.deepEqual(unmapped, [], `doc 06 declares ${unmapped.join(', ')} with no constant`);
});

test('doc 06 §Suppression policy prose agrees with the constants', () => {
  // prose that describes a number is a copy of it — doc 08 Invariant C, case 4
  const doc = readFileSync(DOC06, 'utf8');
  const row = (rule: string): string => {
    const m = new RegExp(`^\\| ${rule} \\| ([^|]+) \\|`, 'm').exec(doc);
    assert.ok(m && m[1] !== undefined, `doc 06 §Suppression policy has no "${rule}" row`);
    return m[1].trim();
  };
  assert.equal(row('Global cooldown'), `${constants.T_COOL / 1000} s (doc 02 \`T_COOL\`)`);
  assert.equal(row('Per-agent re-arm'), `${constants.REARM_MS / 60_000} min`);
  assert.equal(row('Per-visit budget'), `${constants.SESSION_BUDGET} chimes`);
  assert.equal(row('Ignore-decay'), `Silent after ${constants.IGNORE_LIMIT} unanswered chimes`);
});
