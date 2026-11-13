/**
 * Serves the harness, and the workspace packages it imports, to a browser on this machine.
 *
 *     npm run harness            # from the repo root
 *
 * ## Why there is no bundler
 *
 * Every package in this repo is TypeScript that node runs directly: `erasableSyntaxOnly`
 * is on in the root tsconfig, so removing the types is the *whole* compilation — no enums,
 * no namespaces, no parameter properties, nothing that emits code. Node ships that removal
 * as `module.stripTypeScriptTypes`, the same transform `node --test` applies to the tests.
 *
 * So this server strips each `.ts` file as it is requested and hands it to the browser as a
 * module, and the page's import map points `@flowgen/<pkg>` at `packages/<pkg>/src/index.ts`.
 * The harness therefore runs **the same source files the tests run**, file for file, and
 * `mode: 'strip'` replaces types with whitespace so line and column numbers in the browser's
 * devtools are the source's own.
 *
 * What esbuild or Vite would have bought instead: a node_modules dependency, a build output
 * to keep fresh or ignore, and a bundle whose code is a transformation of the packages
 * rather than the packages. What it costs not to: one request per module (about forty, on
 * localhost), and an API node still marks experimental — hence `--no-warnings` in the script.
 * If `stripTypeScriptTypes` ever moves, this file is the only thing that changes.
 *
 * The import map is generated from each package's own `exports["."]`, not written into
 * `index.html` by hand, so a renamed entry point cannot leave a stale second copy (doc 08
 * Invariant C).
 *
 * Bound to 127.0.0.1 and limited to `apps/harness/` and `packages/<pkg>/src/`: there is
 * nothing secret in the repo, but there is no reason to serve it either.
 */
import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = import.meta.dirname;
const ROOT = normalize(join(HERE, '..', '..'));
const PORT = Number(process.env.PORT ?? 8090);
const HOST = '127.0.0.1';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  // module scripts are MIME-checked strictly; anything else and the browser refuses them
  '.ts': 'text/javascript; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

/** `@flowgen/<name>` -> URL of its `exports["."]`, for every workspace package. */
export async function importMap(root = ROOT): Promise<Record<string, string>> {
  const imports: Record<string, string> = {};
  for (const dir of (await readdir(join(root, 'packages'))).sort()) {
    let pkg: { name?: string; exports?: Record<string, string> };
    try {
      pkg = JSON.parse(await readFile(join(root, 'packages', dir, 'package.json'), 'utf8'));
    } catch {
      continue;
    }
    const entry = pkg.exports?.['.'];
    if (pkg.name && entry) imports[pkg.name] = `/packages/${dir}/${entry.replace(/^\.\//, '')}`;
  }
  return imports;
}

/** Is this repo-relative path one the harness may serve? */
export function servable(rel: string): boolean {
  const parts = rel.split(/[\\/]/).filter(Boolean);
  if (parts.includes('..')) return false;
  if (parts[0] === 'apps' && parts[1] === 'harness') return parts[2] !== 'test' && parts[2] !== 'node_modules';
  return parts[0] === 'packages' && parts.length >= 4 && parts[2] === 'src';
}

async function respond(url: string): Promise<{ status: number; type: string; body: string | Buffer }> {
  const pathname = decodeURIComponent(url.split('?')[0] ?? '/');
  if (pathname === '/' || pathname === '/index.html') {
    const html = await readFile(join(HERE, 'index.html'), 'utf8');
    const map = JSON.stringify({ imports: await importMap() }, null, 2);
    return { status: 200, type: TYPES['.html']!, body: html.replace('<!--importmap-->', `<script type="importmap">\n${map}\n</script>`) };
  }
  const rel = normalize(pathname).replace(/^[/\\]+/, '');
  const file = join(ROOT, rel);
  if (!servable(rel) || !file.startsWith(ROOT + sep)) return { status: 403, type: 'text/plain', body: 'forbidden' };
  const ext = file.slice(file.lastIndexOf('.'));
  const type = TYPES[ext];
  if (!type) return { status: 403, type: 'text/plain', body: 'forbidden' };
  const raw = await readFile(file);
  if (ext !== '.ts') return { status: 200, type, body: raw };
  return { status: 200, type, body: stripTypeScriptTypes(raw.toString('utf8'), { mode: 'strip' }) + `\n//# sourceURL=${rel}` };
}

// run as a script, not when a test imports importMap / servable
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  createServer((req, res) => {
    respond(req.url ?? '/').then(
      ({ status, type, body }) => res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' }).end(body),
      (e: NodeJS.ErrnoException) => {
        const status = e.code === 'ENOENT' ? 404 : 500;
        if (status === 500) console.error(e);
        res.writeHead(status, { 'content-type': 'text/plain' }).end(status === 404 ? 'not found' : String(e.message));
      },
    );
  }).listen(PORT, HOST, () => {
    console.log(`\n  FlowGen harness   http://${HOST}:${PORT}\n`);
    console.log('  every .ts is the repo source with its types stripped — edit, reload.');
    console.log('  ctrl-c stops it.\n');
  });
}
