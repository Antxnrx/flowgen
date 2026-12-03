import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_TUNABLES, fromSyntheticRun, TUNABLE_COLUMNS, tunablesToColumns } from '../src/index.ts';
import { SETUP, synth, WALKS } from './support.ts';

/**
 * The walk format claims its row keys *are* the migration's column names (`walk.ts`
 * §Naming rule). That is a second statement of each column name, so doc 08 Invariant C
 * wants it pinned: the migration is read as text — no driver, no Docker — and every
 * mapping is checked in both directions, so a column added on either side fails here.
 */

const SQL = readFileSync(join(import.meta.dirname, '..', '..', '..', 'db', '001_phase1.up.sql'), 'utf8');

function columns(table: string): string[] {
  const open = SQL.indexOf(`create table ${table} (`);
  assert.ok(open >= 0, `create table ${table} not found`);
  const block = SQL.slice(open, SQL.indexOf('\n);', open));
  const out: string[] = [];
  for (const line of block.split('\n').slice(1)) {
    const m = /^\s{2}(\w+)\s+(?:uuid|text|timestamptz|double precision|real|int|bigserial|jsonb|geography)\b/.exec(line);
    if (m?.[1]) out.push(m[1]);
  }
  return out;
}

/** `agent_bubble` column -> its default, as written in the migration. */
function defaults(): Record<string, number> {
  const open = SQL.indexOf('create table agent_bubble (');
  const block = SQL.slice(open, SQL.indexOf('\n);', open));
  const out: Record<string, number> = {};
  for (const m of block.matchAll(/^\s{2}(\w+)\s+\w+\s+not null default ([\d.]+)/gm)) out[m[1]!] = Number(m[2]);
  return out;
}

test('the parser still reads the migration the way this test assumes', () => {
  assert.ok(columns('agent_bubble').length >= 13);
  assert.ok(columns('attach_event').length >= 15);
  assert.ok(columns('earcon_event').length >= 8);
});

test('TUNABLE_COLUMNS is every agent_bubble column but the key, in both directions', () => {
  const table = columns('agent_bubble').filter((c) => c !== 'agent_id');
  assert.deepEqual([...Object.values(TUNABLE_COLUMNS)].sort(), [...table].sort());
});

test('DEFAULT_TUNABLES, written as columns, are the migration\'s defaults', () => {
  assert.deepEqual(tunablesToColumns(DEFAULT_TUNABLES), defaults());
});

test('a walk\'s attach_events and earcon_events use the table\'s column names', () => {
  const s = fromSyntheticRun(synth(WALKS.straight_approach), SETUP).sessions[0]!;
  const a = s.attach_events![0]!;
  const e = s.earcon_events![0]!;
  // the database fills id and session_id; `at` defaults to now() and the file carries `t`
  assert.deepEqual(
    Object.keys(a).filter((k) => k !== 't').sort(),
    columns('attach_event').filter((c) => !['id', 'session_id', 'at'].includes(c)).sort(),
  );
  assert.deepEqual(Object.keys(e).sort(), columns('earcon_event').filter((c) => !['id', 'session_id'].includes(c)).sort());
  // and fixes use `fix`'s, less what the session carries (session_id, source)
  assert.deepEqual(
    Object.keys(s.fixes[0]!).sort(),
    columns('fix').filter((c) => !['id', 'session_id', 'source'].includes(c)).sort(),
  );
});
