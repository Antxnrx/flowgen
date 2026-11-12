/**
 * The smallest thing that can put `index.html` in front of a phone.
 *
 * Plain HTTP on purpose. Browsers gate `navigator.geolocation` behind a secure
 * context, and `http://<lan-ip>` is not one — so this server is never reached
 * directly from the phone. It is reached through an HTTPS tunnel that terminates
 * TLS for us:
 *
 *     npm run serve --workspace @flowgen/survey
 *     cloudflared tunnel --url http://localhost:8080
 *
 * Doing TLS here instead would mean a self-signed certificate, and iOS will not
 * grant geolocation to one without the trust-store dance — more steps than the
 * tunnel, for a page that only needs to be delivered once.
 *
 * Once loaded, the page is self-contained: it makes no further request, so the
 * laptop can sleep, the tunnel can drop, and the survey keeps running.
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, normalize } from 'node:path';

const ROOT = import.meta.dirname;
const PORT = Number(process.env.PORT ?? 8080);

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

server.listen(PORT, () => {
  console.log(`survey page on http://localhost:${PORT}`);
  console.log('phones need https — run:  cloudflared tunnel --url http://localhost:' + PORT);
});
