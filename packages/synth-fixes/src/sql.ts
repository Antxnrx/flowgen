import { FIX_COLUMNS, SESSION_COLUMNS, violation, type FixRow, type SessionRow } from './rows.ts';

/**
 * A run as SQL text: one `session` insert and one multi-row `fix` insert, in a transaction.
 *
 * Text rather than a driver, for the reason `attach-core` gives: this package must not
 * import a database client, so the simulator, the harness and a phone can share it.
 * Piping the output into `psql` is how a synthetic walk becomes real rows in the real
 * tables — FG-14's rule, and M1's demo ("run a synthetic walk and show me the rows it
 * wrote"):
 *
 * ```bash
 * npm run sql --workspace @flowgen/synth-fixes -- approach --seed 7 \
 *   | docker compose -f db/docker-compose.yml exec -T db psql -U flowgen -d flowgen
 * ```
 *
 * Column lists come from `FIX_COLUMNS` / `SESSION_COLUMNS`, the same mapping the schema
 * test pins against the migration, so the text cannot name a column the table lacks.
 * Every row is checked against the table's CHECK constraints first and a violation throws
 * here, with a reason, rather than at the end of a long insert.
 */
export function toSql(run: { session: SessionRow; fixes: readonly FixRow[] }): string {
  const sCols = Object.keys(SESSION_COLUMNS) as (keyof SessionRow)[];
  const fCols = Object.keys(FIX_COLUMNS) as (keyof FixRow)[];

  const s = run.session;
  const sessionSql =
    `insert into session (${sCols.map((c) => SESSION_COLUMNS[c]).join(', ')})\n` +
    `values (${sCols.map((c) => (c === 'startedAt' ? ts(s.startedAt) : lit(s[c]))).join(', ')});`;

  const rows = run.fixes.map((f, i) => {
    const bad = violation(f);
    if (bad) throw new RangeError(`fix ${i} would violate the fix table: ${bad}`);
    if (f.sessionId !== s.id) throw new RangeError(`fix ${i} belongs to session ${f.sessionId}, not ${s.id}`);
    return `  (${fCols.map((c) => (c === 't' ? ts(f.t) : lit(f[c]))).join(', ')})`;
  });

  const parts = ['begin;', sessionSql];
  if (rows.length) {
    parts.push(`insert into fix (${fCols.map((c) => FIX_COLUMNS[c]).join(', ')})\nvalues\n${rows.join(',\n')};`);
  }
  parts.push('commit;', '');
  return parts.join('\n');
}

function ts(ms: number): string {
  return `'${new Date(ms).toISOString()}'::timestamptz`;
}

function lit(v: string | number | null): string {
  if (v === null) return 'null';
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) throw new RangeError(`cannot write ${v} to SQL`);
    return String(v); // shortest round-trip form; a double survives exactly
  }
  return `'${v.replaceAll("'", "''")}'`;
}
