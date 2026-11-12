/**
 * The smallest thing that can put `index.html` in front of a phone.
 *
 *     npm run serve --workspace @flowgen/survey
 *
 * That is the whole command. It serves the page and raises the HTTPS tunnel in
 * one process, because the two-terminal version has two failure modes that both
 * look like the tunnel being broken:
 *
 *   - start the server, stop it, then start the tunnel. The tunnel comes up
 *     perfectly and every request 502s against a dead origin.
 *   - point the tunnel at `localhost`. cloudflared resolves that to `::1` first
 *     and reports `connection refused on [::1]:8080`, which reads like a tunnel
 *     fault and is not one. This spawns it against `127.0.0.1` explicitly.
 *
 * Plain HTTP on purpose. Browsers gate `navigator.geolocation` behind a secure
 * context, and `http://<lan-ip>` is not one, so the phone never reaches this
 * server directly — it reaches the tunnel, which terminates TLS. Doing TLS here
 * instead would mean a self-signed certificate, and iOS will not grant
 * geolocation to one without the trust-store dance: more steps than the tunnel,
 * for a page that only needs to be delivered once.
 *
 * Once loaded, the page is self-contained: it makes no further request, so the
 * laptop can sleep, the tunnel can drop, and the survey keeps running.
 *
 * `--no-tunnel` serves locally only, for working on the page itself.
 */
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join, normalize } from 'node:path';

const ROOT = import.meta.dirname;
const PORT = Number(process.env.PORT ?? 8080);
const WANT_TUNNEL = !process.argv.includes('--no-tunnel');

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  // Module scripts are MIME-checked strictly: served as octet-stream the browser
  // refuses the file outright and the page renders with no behaviour at all.
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

const server = createServer((req, res) => {
  // `normalize` collapses `..` before the prefix check, so a crafted path cannot
  // climb out of this directory. There is nothing secret here, but the tunnel
  // makes it briefly world-reachable and the repo root is one level up.
  const rel = normalize(decodeURIComponent((req.url ?? '/').split('?')[0]!));
  const path = join(ROOT, rel === '/' ? 'index.html' : rel);
  if (!path.startsWith(ROOT)) {
    res.writeHead(403).end('forbidden');
    return;
  }
  readFile(path).then(
    (body) => {
      const ext = path.slice(path.lastIndexOf('.'));
      res.writeHead(200, {
        'content-type': TYPES[ext] ?? 'application/octet-stream',
        // the page changes between runs and is loaded once per run; a stale
        // cached copy on the phone is the one failure that wastes a trip outside
        'cache-control': 'no-store',
      }).end(body);
    },
    () => res.writeHead(404).end('not found'),
  );
});

/** The one line that has to be impossible to miss in cloudflared's log wall. */
function announce(url: string): void {
  const rule = '─'.repeat(url.length + 4);
  console.log(`\n  ┌${rule}┐\n  │  ${url}  │\n  └${rule}┘`);

  // Universal Clipboard: copying on the Mac makes it pasteable in Safari on the
  // phone. Four random words typed into an address bar, outdoors, in sunlight,
  // is the step most likely to go wrong in the whole protocol.
  const pb = spawn('pbcopy');
  pb.on('error', () => {});
  pb.stdin.end(url);

  console.log('\n  copied — on the phone, tap the Safari address bar and paste.');
  console.log('  (needs the same Apple ID, with Bluetooth and Wi-Fi on.)');
  console.log('\n  then: label the site, pick the environment, Start, stand still 10 min.\n');
}

function startTunnel(): void {
  const child = spawn('cloudflared', ['tunnel', '--url', `http://127.0.0.1:${PORT}`], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  child.on('error', (e: NodeJS.ErrnoException) => {
    if (e.code !== 'ENOENT') throw e;
    console.log('\n  cloudflared is not installed, so there is no https URL yet.');
    console.log('  brew install cloudflared   — then run this again.');
    console.log('  the page is still served locally in the meantime.\n');
  });

  let announced = false;
  const scan = (chunk: Buffer): void => {
    if (announced) return;
    const m = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(chunk.toString());
    if (!m) return;
    announced = true;
    announce(m[0]);
  };
  // cloudflared logs to stderr, but watch both rather than depend on that
  child.stdout?.on('data', scan);
  child.stderr?.on('data', scan);

  child.on('exit', (code) => {
    if (code === 0 || code === null) return;
    console.log(`\n  the tunnel exited (${code}). A page already open on the phone keeps`);
    console.log('  working — it makes no further requests. Restart this only if you');
    console.log('  need to load it again.\n');
  });

  const bye = (): void => {
    child.kill('SIGINT');
    process.exit(0);
  };
  process.on('SIGINT', bye);
  process.on('SIGTERM', bye);
}

server.listen(PORT, () => {
  console.log(`\n  local   http://localhost:${PORT}`);
  if (WANT_TUNNEL) {
    console.log('  tunnel  starting…  (ctrl-c stops both)');
    startTunnel();
  } else {
    console.log('  tunnel  skipped (--no-tunnel) — geolocation will not work on a phone\n');
  }
});
