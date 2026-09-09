import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, sep, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

// Local static preview (the deploy target is GPT Sites, not GitHub Pages; the
// subpath form is kept for base-path QA): serves the static dist/ build from BOTH
// the domain root and the /roomofprey/ project subpath on localhost
// only, so Codex real-browser QA can compare base-path behavior.
// Usage: npm run build && node scripts/preview-pages.mjs
// Then open http://127.0.0.1:4181/roomofprey/ (and http://127.0.0.1:4181/ for root).
const root = fileURLToPath(new URL('../', import.meta.url));
const dist = resolve(root, 'dist');
const port = Number(process.env.PAGES_PORT || process.env.PORT || 4181);
const subpath = '/roomofprey/';
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.ttf': 'font/ttf',
  '.svg': 'image/svg+xml',
};

// A browser needs byte ranges to play media and to seek: Chromium's
// <audio>/<video> issue `Range:` requests (suffix/last ranges included when
// seeking) and a plain 200 full-body answer aborts the element. Same contract
// as scripts/dev-server.mjs (P5-DD): honour a single "bytes" range with
// 206 + Content-Range, answer unsatisfiable with 416 + `bytes */size`, ignore
// unparseable/multi-range headers (full 200). GitHub Pages serves ranges
// natively; this preview must match it or pack 6 audio QA would test the
// preview, not the host.
function parseRange(value, size) {
  if (typeof value !== 'string') return null;
  const spec = value.trim();
  if (!spec.startsWith('bytes=')) return null;
  const list = spec.slice('bytes='.length).split(',');
  if (list.length !== 1) return null;
  const dash = list[0].indexOf('-');
  if (dash < 0) return null;
  const first = list[0].slice(0, dash).trim();
  const last = list[0].slice(dash + 1).trim();
  if (first === '' && last === '') return null;
  if (size === 0) return { unsat: true };
  if (first === '') {
    const n = Number(last);
    if (!Number.isInteger(n) || n <= 0) return null;
    return { from: Math.max(0, size - n), to: size - 1 };
  }
  if (!/^\d+$/.test(first)) return null;
  const from = Number(first);
  if (from >= size) return { unsat: true };
  let to = size - 1;
  if (last !== '') {
    if (!/^\d+$/.test(last)) return null;
    const end = Number(last);
    if (end < from) return { unsat: true };
    to = Math.min(end, size - 1);
  }
  return { from, to };
}

try {
  const info = await stat(dist);
  if (!info.isDirectory()) throw new Error('not a directory');
} catch {
  console.error('preview-pages: dist/ is missing; run the static build first (node scripts/build.mjs).');
  process.exit(1);
}

createServer(async (req, res) => {
  try {
    if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405); res.end(); return; }
    const urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    let local;
    if (urlPath === '/' || urlPath === '/index.html') local = 'index.html';
    else if (urlPath === '/roomofprey' || urlPath === '/roomofprey/') local = 'index.html';
    else if (urlPath.startsWith(subpath)) local = urlPath.slice(subpath.length) || 'index.html';
    else if (urlPath.startsWith('/')) local = urlPath.slice(1);
    else { res.writeHead(404); res.end('Not found'); return; }
    if (!local || local.includes('..') || local.includes('\\') || local.includes('\0')) throw new Error('Invalid path');
    const path = resolve(dist, local);
    if (!path.startsWith(dist + sep)) throw new Error('Invalid path');
    const info = await stat(path);
    if (!info.isFile()) throw new Error('Not a file');
    const data = await readFile(path);
    const headers = { 'Content-Type': mime[extname(path)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Accept-Ranges': 'bytes' };
    const range = parseRange(req.headers.range, data.length);
    if (range && range.unsat) {
      res.writeHead(416, { ...headers, 'Content-Length': 0, 'Content-Range': `bytes */${data.length}` });
      res.end();
      return;
    }
    if (range) {
      const slice = data.subarray(range.from, range.to + 1);
      res.writeHead(206, { ...headers, 'Content-Length': slice.length, 'Content-Range': `bytes ${range.from}-${range.to}/${data.length}` });
      res.end(req.method === 'HEAD' ? undefined : slice);
      return;
    }
    res.writeHead(200, { ...headers, 'Content-Length': data.length });
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch (error) {
    res.writeHead(error.code === 'ENOENT' ? 404 : 400);
    res.end('Resource unavailable');
  }
}).listen(port, '127.0.0.1', () => console.log(`Pages preview (dist): http://127.0.0.1:${port}/roomofprey/`));
