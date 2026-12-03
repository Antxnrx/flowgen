import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { stripTypeScriptTypes } from 'node:module';
import { importMap, servable } from '../serve.ts';

const ROOT = join(import.meta.dirname, '..', '..', '..');

/**
 * The server is the build step, so these are the build's tests: the import map is the
 * packages' own entry points, the harness can only fetch source, and every file the
 * browser will load survives type stripping.
 */

test('the import map is every workspace package’s exports["."], read from its package.json', async () => {
  const map = await importMap(ROOT);
  const dirs = readdirSync(join(ROOT, 'packages')).sort();
  assert.equal(Object.keys(map).length, dirs.length);
  for (const d of dirs) {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'packages', d, 'package.json'), 'utf8'));
    assert.equal(map[pkg.name], `/packages/${d}/${pkg.exports['.'].replace(/^\.\//, '')}`);
  }
});

test('only the harness and package sources are servable', () => {
  assert.ok(servable('apps/harness/index.html'));
  assert.ok(servable('apps/harness/ui/main.ts'));
  assert.ok(servable('packages/sim/src/sim.ts'));
  assert.ok(!servable('packages/sim/test/sim.test.ts'));
  assert.ok(!servable('packages/sim/package.json'));
  assert.ok(!servable('apps/harness/test/model.test.ts'));
  assert.ok(!servable('apps/survey/index.html'));
  assert.ok(!servable('package.json'));
  assert.ok(!servable('apps/harness/../../db/001_phase1.up.sql'));
  assert.ok(!servable('db/001_phase1.up.sql'));
});

test('every module the page loads strips to JavaScript the browser can run', () => {
  // erasableSyntaxOnly is what makes "no bundler" possible; this is the check that it holds
  // for the exact files served, harness included, rather than trusting the tsconfig flag
  const files = [
    ...readdirSync(join(ROOT, 'packages')).flatMap((d) =>
      readdirSync(join(ROOT, 'packages', d, 'src')).map((f) => join('packages', d, 'src', f)),
    ),
    'apps/harness/model.ts',
    'apps/harness/ui/main.ts',
  ].filter((f) => f.endsWith('.ts'));
  assert.ok(files.length > 20);
  for (const f of files) {
    // strip mode throws on anything that would need emitting — an enum, a namespace
    const js = stripTypeScriptTypes(readFileSync(join(ROOT, f), 'utf8'), { mode: 'strip' });
    assert.doesNotMatch(js, /from ['"]node:/, `${f} imports a node builtin; the browser has none`);
  }
});
